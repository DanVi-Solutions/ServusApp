import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

jest.mock("jose", () => ({
  SignJWT: class {
    setProtectedHeader() {
      return this;
    }
    setSubject() {
      return this;
    }
    setIssuedAt() {
      return this;
    }
    setExpirationTime() {
      return this;
    }
    async sign() {
      return "access-token";
    }
  },
  jwtVerify: async () => ({ payload: {} }),
}));

const { MAX_DEVICES } = require("../../../shared/auth/deviceLimit.js");
const { hashToken } = require("../../../shared/auth/tokens.js");
const { createSessionsService } = require("../../sessions/sessions.service.js");
const { createAuthService } = require("../auth.service.js");
const { QR_LOGIN_PREFIX, QR_LOGIN_TTL_MS, createQrLoginService } = require("../qr-login.service.js");

const ana = { id: "cred-ana", name: "Ana", username: "ana", status: "ACTIVE", role: "VOLUNTEER" };
const silentAudit = { record: jest.fn() };
const noMaintenance = { isMaintenanceMode: async () => false };

const PHONE_USER_AGENT = "Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile Safari/537.36";
const IPHONE_USER_AGENT = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 Safari/604.1";
const DESKTOP_USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Firefox/132.0";

const sessionOn = (id, userAgent, startedAt) => ({ id, userAgent, startedAt: new Date(startedAt), rotatedAt: null });
const primaryPhone = sessionOn("sess-phone", PHONE_USER_AGENT, "2026-12-01T10:00:00Z");
const desktops = (count) =>
  Array.from({ length: count }, (_, index) =>
    sessionOn(`sess-desktop-${index}`, DESKTOP_USER_AGENT, `2026-12-0${index + 2}T10:00:00Z`),
  );
const as = (session) => ({ ...ana, sessionId: session.id });

function inMemorySessions(existing = []) {
  const sessions = [...existing];
  const opened = [];
  return {
    opened,
    listOpen: jest.fn(async () => [...sessions]),
    open: jest.fn(async (credentialId, session, { maxDevices }) => {
      if (maxDevices !== null && sessions.length >= maxDevices) return null;
      const created = { id: `sess-${opened.length + 1}`, credentialId, startedAt: new Date(), ...session };
      opened.push(created);
      sessions.push(created);
      return created.id;
    }),
    end: jest.fn(async (sessionId) => {
      const index = sessions.findIndex((session) => session.id === sessionId);
      if (index < 0) return false;
      sessions.splice(index, 1);
      return true;
    }),
    endAll: jest.fn(async () => 0),
    rename: jest.fn(async (sessionId, credentialId, deviceName) => {
      const index = sessions.findIndex((session) => session.id === sessionId);
      if (index < 0) return false;
      sessions[index] = { ...sessions[index], deviceName };
      return true;
    }),
    makePrimary: jest.fn(async (sessionId, credentialId, now) => {
      const target = sessions.find((session) => session.id === sessionId);
      if (!target) return false;
      sessions.forEach((session, index) => {
        sessions[index] = { ...session, primaryAt: session.id === sessionId ? now : null };
      });
      return true;
    }),
  };
}

function inMemoryQrLogins(credential = ana) {
  const rows = new Map();
  return {
    rows,
    async create(data) {
      rows.set(data.codeHash, { id: `req-${rows.size + 1}`, credentialId: null, credential: null, ...data });
    },
    async findByCodeHash(codeHash) {
      return rows.get(codeHash) ?? null;
    },
    async findByPollTokenHash(pollTokenHash) {
      return [...rows.values()].find((row) => row.pollTokenHash === pollTokenHash) ?? null;
    },
    async approve(id, credentialId) {
      const row = [...rows.values()].find((item) => item.id === id && !item.credentialId);
      if (!row) return false;
      Object.assign(row, { credentialId, credential });
      return true;
    },
    async consume(id) {
      const entry = [...rows.entries()].find(([, row]) => row.id === id && row.credentialId);
      if (!entry) return false;
      rows.delete(entry[0]);
      return true;
    },
  };
}

function qrSetup({
  existing = [primaryPhone],
  credential = ana,
  clock = { now: new Date("2026-12-11T12:00:00Z") },
} = {}) {
  const sessions = inMemorySessions(existing);
  const repository = inMemoryQrLogins(credential);
  const service = createQrLoginService({
    repository,
    sessions,
    system: noMaintenance,
    now: () => clock.now,
    audit: silentAudit,
  });
  return { service, sessions, repository, clock };
}

describe("device limit on login", () => {
  test(`refuses the login once the person is connected on ${MAX_DEVICES} devices`, async () => {
    const sessions = inMemorySessions(desktops(MAX_DEVICES));
    const service = createAuthService({
      system: noMaintenance,
      audit: silentAudit,
      repository: {
        findCredentialByNumber: async () => ana,
        openSession: (...args) => sessions.open(...args),
      },
    });

    await expect(service.login({ credentialNumber: "SVS-ANA" }, { userAgent: "Firefox" })).rejects.toMatchObject({
      statusCode: 409,
      details: { code: "DEVICE_LIMIT", maxDevices: MAX_DEVICES },
    });
    expect(sessions.opened).toHaveLength(0);
  });

  test.each(["ADMINISTRATOR", "DEVELOPER"])("%s has no device limit", async (role) => {
    const sessions = inMemorySessions(desktops(MAX_DEVICES + 2));
    const service = createAuthService({
      system: noMaintenance,
      audit: silentAudit,
      repository: {
        findCredentialByNumber: async () => ({ ...ana, role }),
        openSession: (...args) => sessions.open(...args),
      },
    });

    await service.login({ credentialNumber: "SVS-ANA" }, { userAgent: "Firefox" });

    expect(sessions.opened).toHaveLength(1);
  });

  test("opens the session while there is room", async () => {
    const sessions = inMemorySessions(desktops(MAX_DEVICES - 1));
    const service = createAuthService({
      system: noMaintenance,
      audit: silentAudit,
      repository: { findCredentialByNumber: async () => ana, openSession: (...args) => sessions.open(...args) },
    });

    const session = await service.login({ credentialNumber: "SVS-ANA" }, { userAgent: "Firefox" });

    expect(session.credential.id).toBe(ana.id);
    expect(sessions.opened).toEqual([expect.objectContaining({ credentialId: ana.id, userAgent: "Firefox" })]);
  });
});

describe("login by QR Code", () => {
  test("the browser gets a session only after the phone approves, and only once", async () => {
    const { service, sessions } = qrSetup();
    const { qrCode, pollToken, expiresAt } = await service.start({ userAgent: "Chrome on Windows" });

    expect(qrCode.startsWith(QR_LOGIN_PREFIX)).toBe(true);
    expect(expiresAt.getTime() - new Date("2026-12-11T12:00:00Z").getTime()).toBe(QR_LOGIN_TTL_MS);
    await expect(service.status({ pollToken })).resolves.toMatchObject({ status: "PENDING" });

    await expect(service.preview(as(primaryPhone), { qrCode })).resolves.toMatchObject({ userAgent: "Chrome on Windows" });
    await service.approve(as(primaryPhone), { qrCode });

    const approved = await service.status({ pollToken });
    expect(approved).toMatchObject({ status: "APPROVED", session: { credential: { id: ana.id } } });
    expect(sessions.opened).toEqual([expect.objectContaining({ credentialId: ana.id, userAgent: "Chrome on Windows" })]);

    await expect(service.status({ pollToken })).resolves.toEqual({ status: "EXPIRED" });
  });

  test("a QR Code cannot be approved twice, nor after it expires", async () => {
    const clock = { now: new Date("2026-12-11T12:00:00Z") };
    const { service } = qrSetup({ clock });
    const first = await service.start({ userAgent: "Chrome" });
    await service.approve(as(primaryPhone), { qrCode: first.qrCode });
    await expect(service.approve(as(primaryPhone), { qrCode: first.qrCode })).rejects.toMatchObject({ statusCode: 404 });

    const second = await service.start({ userAgent: "Chrome" });
    clock.now = new Date(clock.now.getTime() + QR_LOGIN_TTL_MS);
    await expect(service.approve(as(primaryPhone), { qrCode: second.qrCode })).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.status({ pollToken: second.pollToken })).resolves.toEqual({ status: "EXPIRED" });
  });

  test("rejects codes that are not Servus login QR Codes", async () => {
    const { service } = qrSetup();
    await expect(service.preview(as(primaryPhone), { qrCode: "SERVUS:CI:abc" })).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.approve(as(primaryPhone), { qrCode: `${QR_LOGIN_PREFIX}unknown` })).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  test(`the phone cannot connect another device when already on ${MAX_DEVICES}`, async () => {
    const { service, repository } = qrSetup({ existing: [primaryPhone, ...desktops(MAX_DEVICES - 1)] });
    const { qrCode } = await service.start({ userAgent: "Chrome" });

    await expect(service.approve(as(primaryPhone), { qrCode })).rejects.toMatchObject({
      statusCode: 409,
      details: { code: "DEVICE_LIMIT" },
    });
    expect(repository.rows.get(hashToken(qrCode.slice(QR_LOGIN_PREFIX.length))).credentialId).toBeNull();
  });

  test("an administrator's phone connects devices beyond the limit", async () => {
    const admin = { ...ana, role: "ADMINISTRATOR" };
    const { service, sessions } = qrSetup({
      existing: [primaryPhone, ...desktops(MAX_DEVICES + 1)],
      credential: admin,
    });
    const { qrCode, pollToken } = await service.start({ userAgent: "Chrome" });

    await service.approve({ ...admin, sessionId: primaryPhone.id }, { qrCode });

    await expect(service.status({ pollToken })).resolves.toMatchObject({ status: "APPROVED" });
    expect(sessions.opened).toHaveLength(1);
  });
});

describe("primary device", () => {
  const secondPhone = sessionOn("sess-iphone", IPHONE_USER_AGENT, "2026-12-05T10:00:00Z");
  const olderDesktop = sessionOn("sess-old-desktop", DESKTOP_USER_AGENT, "2026-11-20T10:00:00Z");
  const notPrimary = (primaryUserAgent) => ({
    statusCode: 403,
    details: { code: "NOT_PRIMARY_DEVICE", primaryUserAgent },
  });

  test("the first phone the person signed in with is the primary device, even after older computers", async () => {
    const sessions = inMemorySessions([olderDesktop, secondPhone, primaryPhone]);
    const service = createSessionsService({ repository: sessions, audit: silentAudit });

    const devices = await service.listMine(as(primaryPhone));

    expect(devices.find((device) => device.id === primaryPhone.id)).toMatchObject({ current: true, primary: true });
    expect(devices.filter((device) => device.primary)).toHaveLength(1);
  });

  test("computers and other phones cannot manage devices", async () => {
    const sessions = inMemorySessions([olderDesktop, primaryPhone, secondPhone]);
    const service = createSessionsService({ repository: sessions, audit: silentAudit });
    const { service: qrLogin } = qrSetup({ existing: [olderDesktop, primaryPhone, secondPhone] });
    const { qrCode } = await qrLogin.start({ userAgent: DESKTOP_USER_AGENT });

    for (const session of [olderDesktop, secondPhone]) {
      await expect(service.listMine(as(session))).rejects.toMatchObject(notPrimary(PHONE_USER_AGENT));
      await expect(service.endMine(as(session), primaryPhone.id)).rejects.toMatchObject(notPrimary(PHONE_USER_AGENT));
      await expect(service.endMyOthers(as(session))).rejects.toMatchObject(notPrimary(PHONE_USER_AGENT));
      await expect(qrLogin.preview(as(session), { qrCode })).rejects.toMatchObject(notPrimary(PHONE_USER_AGENT));
      await expect(qrLogin.approve(as(session), { qrCode })).rejects.toMatchObject(notPrimary(PHONE_USER_AGENT));
    }
    expect(sessions.end).not.toHaveBeenCalled();
  });

  test("any device can still sign itself out", async () => {
    const sessions = inMemorySessions([primaryPhone, olderDesktop]);
    const service = createSessionsService({ repository: sessions, audit: silentAudit });

    await service.endMine(as(olderDesktop), olderDesktop.id);

    expect(sessions.end).toHaveBeenCalledWith(olderDesktop.id, ana.id);
  });

  test("when the primary phone leaves, the next phone signed in takes over", async () => {
    const sessions = inMemorySessions([olderDesktop, primaryPhone, secondPhone]);
    const service = createSessionsService({ repository: sessions, audit: silentAudit });

    await service.endMine(as(primaryPhone), primaryPhone.id);

    await expect(service.listMine(as(secondPhone))).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: secondPhone.id, primary: true })]),
    );
  });

  test("with no phone connected, no device can manage the others", async () => {
    const service = createSessionsService({ repository: inMemorySessions([olderDesktop]), audit: silentAudit });

    await expect(service.listMine(as(olderDesktop))).rejects.toMatchObject(notPrimary(null));
  });

  test("a phone chosen as primary wins over the oldest phone, and a computer is never primary", async () => {
    const chosen = { ...secondPhone, primaryAt: new Date("2026-12-06T10:00:00Z") };
    const markedDesktop = { ...olderDesktop, primaryAt: new Date("2026-12-07T10:00:00Z") };
    const service = createSessionsService({
      repository: inMemorySessions([markedDesktop, primaryPhone, chosen]),
      audit: silentAudit,
    });

    await expect(service.listMine(as(chosen))).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: chosen.id, primary: true, mobile: true })]),
    );
    await expect(service.listMine(as(primaryPhone))).rejects.toMatchObject(notPrimary(IPHONE_USER_AGENT));
    await expect(service.listMine(as(markedDesktop))).rejects.toMatchObject({ statusCode: 403 });
  });

  test("the primary phone hands the role to another phone, never to a computer", async () => {
    const sessions = inMemorySessions([olderDesktop, primaryPhone, secondPhone]);
    const service = createSessionsService({ repository: sessions, audit: silentAudit });

    await expect(service.transferPrimary(as(primaryPhone), olderDesktop.id)).rejects.toMatchObject({
      statusCode: 422,
      details: { code: "NOT_A_PHONE" },
    });
    await expect(service.transferPrimary(as(secondPhone), secondPhone.id)).rejects.toMatchObject(
      notPrimary(PHONE_USER_AGENT),
    );

    await service.transferPrimary(as(primaryPhone), secondPhone.id);

    await expect(service.listMine(as(secondPhone))).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: secondPhone.id, current: true, primary: true })]),
    );
    await expect(service.listMine(as(primaryPhone))).rejects.toMatchObject(notPrimary(IPHONE_USER_AGENT));
  });

  test("a phone that just signed in is offered the primary role and can take it", async () => {
    const newPhone = sessionOn("sess-new-phone", IPHONE_USER_AGENT, "2026-12-11T12:00:00Z");
    const sessions = inMemorySessions([primaryPhone, olderDesktop, newPhone]);
    const service = createSessionsService({
      repository: sessions,
      audit: silentAudit,
      now: () => new Date("2026-12-11T12:03:00Z"),
    });

    await expect(service.current(as(newPhone))).resolves.toEqual({
      id: newPhone.id,
      mobile: true,
      primary: false,
      primaryUserAgent: PHONE_USER_AGENT,
      primaryDeviceName: null,
      canBecomePrimary: true,
    });
    await expect(service.current(as(olderDesktop))).resolves.toMatchObject({ mobile: false, canBecomePrimary: false });
    await expect(service.claimPrimary(as(olderDesktop))).rejects.toMatchObject({
      statusCode: 422,
      details: { code: "NOT_A_PHONE" },
    });

    await service.claimPrimary(as(newPhone));

    await expect(service.current(as(newPhone))).resolves.toMatchObject({ primary: true, canBecomePrimary: false });
    await expect(service.listMine(as(primaryPhone))).rejects.toMatchObject(notPrimary(IPHONE_USER_AGENT));
  });

  test("the offer to become primary ends 10 minutes after signing in", async () => {
    const newPhone = sessionOn("sess-new-phone", IPHONE_USER_AGENT, "2026-12-11T12:00:00Z");
    const sessions = inMemorySessions([primaryPhone, newPhone]);
    const service = createSessionsService({
      repository: sessions,
      audit: silentAudit,
      now: () => new Date("2026-12-11T12:10:00Z"),
    });

    await expect(service.current(as(newPhone))).resolves.toMatchObject({ canBecomePrimary: false });
    await expect(service.claimPrimary(as(newPhone))).rejects.toMatchObject({
      statusCode: 403,
      details: { code: "PRIMARY_CLAIM_EXPIRED" },
    });
    expect(sessions.makePrimary).not.toHaveBeenCalled();
  });

  test("the primary phone names any device, and an empty name goes back to the automatic one", async () => {
    const sessions = inMemorySessions([primaryPhone, olderDesktop]);
    const service = createSessionsService({ repository: sessions, audit: silentAudit });

    await service.rename(as(primaryPhone), olderDesktop.id, { name: "Notebook do trabalho" });
    await service.rename(as(primaryPhone), primaryPhone.id, { name: "Celular da Ana" });

    const devices = await service.listMine(as(primaryPhone));
    expect(devices.find((device) => device.id === olderDesktop.id).deviceName).toBe("Notebook do trabalho");
    await expect(service.current(as(olderDesktop))).resolves.toMatchObject({ primaryDeviceName: "Celular da Ana" });
    await expect(service.listMine(as(olderDesktop))).rejects.toMatchObject({
      details: { code: "NOT_PRIMARY_DEVICE", primaryDeviceName: "Celular da Ana" },
    });

    await service.rename(as(primaryPhone), olderDesktop.id, { name: "" });
    expect((await service.listMine(as(primaryPhone))).find((device) => device.id === olderDesktop.id).deviceName).toBeNull();
  });

  test("only the primary phone renames devices", async () => {
    const sessions = inMemorySessions([primaryPhone, olderDesktop]);
    const service = createSessionsService({ repository: sessions, audit: silentAudit });

    await expect(service.rename(as(olderDesktop), olderDesktop.id, { name: "Meu PC" })).rejects.toMatchObject(
      notPrimary(PHONE_USER_AGENT),
    );
    await expect(service.rename(as(primaryPhone), "sess-unknown", { name: "X" })).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(sessions.rename).not.toHaveBeenCalledWith(olderDesktop.id, ana.id, "Meu PC");
  });
});

describe("administrators and developers have no primary device", () => {
  const secondPhone = sessionOn("sess-iphone", IPHONE_USER_AGENT, "2026-12-05T10:00:00Z");
  const desktop = sessionOn("sess-desktop", DESKTOP_USER_AGENT, "2026-11-20T10:00:00Z");

  test.each(["ADMINISTRATOR", "DEVELOPER"])("every %s phone manages devices and none is marked primary", async (role) => {
    const leader = { ...ana, id: "cred-leader", role };
    const asLeader = (session) => ({ ...leader, sessionId: session.id });
    const sessions = inMemorySessions([desktop, primaryPhone, secondPhone]);
    const service = createSessionsService({ repository: sessions, audit: silentAudit });
    const { service: qrLogin } = qrSetup({ existing: [desktop, primaryPhone, secondPhone], credential: leader });
    const { qrCode } = await qrLogin.start({ userAgent: DESKTOP_USER_AGENT });

    for (const phone of [primaryPhone, secondPhone]) {
      const devices = await service.listMine(asLeader(phone));
      expect(devices).toHaveLength(3);
      expect(devices.some((device) => device.primary)).toBe(false);
      await expect(qrLogin.preview(asLeader(phone), { qrCode })).resolves.toMatchObject({
        userAgent: DESKTOP_USER_AGENT,
      });
    }

    await service.endMine(asLeader(secondPhone), desktop.id);
    expect(sessions.end).toHaveBeenCalledWith(desktop.id, leader.id);
  });

  test("their computers still cannot manage devices", async () => {
    const admin = { ...ana, id: "cred-admin", role: "ADMINISTRATOR" };
    const sessions = inMemorySessions([desktop, primaryPhone]);
    const service = createSessionsService({ repository: sessions, audit: silentAudit });

    await expect(service.listMine({ ...admin, sessionId: desktop.id })).rejects.toMatchObject({
      statusCode: 422,
      details: { code: "NOT_A_PHONE" },
    });
  });

  test("they are never offered to become primary and claiming or transferring does nothing", async () => {
    const admin = { ...ana, id: "cred-admin", role: "ADMINISTRATOR" };
    const sessions = inMemorySessions([primaryPhone, secondPhone]);
    const service = createSessionsService({
      repository: sessions,
      audit: silentAudit,
      now: () => new Date(secondPhone.startedAt.getTime() + 60_000),
    });

    await expect(service.current({ ...admin, sessionId: secondPhone.id })).resolves.toMatchObject({
      mobile: true,
      primary: false,
      canBecomePrimary: false,
    });
    await service.claimPrimary({ ...admin, sessionId: secondPhone.id });
    await service.transferPrimary({ ...admin, sessionId: primaryPhone.id }, secondPhone.id);
    expect(sessions.makePrimary).not.toHaveBeenCalled();
  });
});
