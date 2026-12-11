import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

jest.mock("jose", () => ({
  SignJWT: class MockSignJWT {
    setProtectedHeader() {
      return this;
    }
    setSubject(sub) {
      this.sub = sub;
      return this;
    }
    setIssuedAt() {
      return this;
    }
    setExpirationTime() {
      return this;
    }
    async sign() {
      return `mock-jwt:${this.sub ?? ""}`;
    }
  },
  jwtVerify: async (token) => {
    const [, sub] = String(token).split(":");
    return { payload: { purpose: "access", sub, sid: "session-1" } };
  },
}));

const {
  ROLES,
  ROLE_LIST,
  ASSIGNABLE_ROLE_LIST,
  rankOf,
  isAtLeast,
  isDeveloper,
  isAdmin,
} = require("../../../shared/auth/roles.js");
const policy = require("../../credentials/credentials.policy.js");
const { generateCredentialNumber } = require("../../credentials/credential-number.js");
const { createCredentialsService } = require("../../credentials/credentials.service.js");
const { createSystemService, systemService } = require("../system.service.js");
const { generateCheckInQrCode, hashCheckInQrCode } = require("../check-in-qr.js");
const { createAuthService } = require("../../auth/auth.service.js");
const { hashToken } = require("../../../shared/auth/tokens.js");
const { authenticate } = require("../../../shared/middlewares/authenticate.js");
const { credentialsRepository } = require("../../credentials/credentials.repository.js");
const { sessionsRepository } = require("../../sessions/sessions.repository.js");

const makeActor = (role, id = `user-${role.toLowerCase()}`, departmentIds = []) => ({
  id,
  role,
  status: "ACTIVE",
  departmentIds,
});

describe("DEVELOPER role and hierarchy", () => {
  test("ranks DEVELOPER strictly above ADMINISTRATOR and keeps it non-assignable", () => {
    expect(ROLES.DEVELOPER).toBe("DEVELOPER");
    expect(ROLE_LIST).toContain(ROLES.DEVELOPER);
    expect(ASSIGNABLE_ROLE_LIST).not.toContain(ROLES.DEVELOPER);
    expect(rankOf(ROLES.DEVELOPER)).toBeGreaterThan(rankOf(ROLES.ADMINISTRATOR));
    expect(isAtLeast(ROLES.DEVELOPER, ROLES.ADMINISTRATOR)).toBe(true);
    expect(isAtLeast(ROLES.ADMINISTRATOR, ROLES.DEVELOPER)).toBe(false);

    const dev = makeActor(ROLES.DEVELOPER);
    const admin = makeActor(ROLES.ADMINISTRATOR);
    const volunteer = makeActor(ROLES.VOLUNTEER, "vol-1", ["dept-1"]);

    expect(isDeveloper(dev)).toBe(true);
    expect(isDeveloper(admin)).toBe(false);
    expect(isAdmin(dev)).toBe(true);
    expect(isAdmin(admin)).toBe(true);
    expect(isAdmin(volunteer)).toBe(false);
  });

  test("credentials policy enforces DEVELOPER superiority and total invisibility", () => {
    const dev = makeActor(ROLES.DEVELOPER, "dev-1");
    const admin = makeActor(ROLES.ADMINISTRATOR, "admin-1");
    const volunteer = makeActor(ROLES.VOLUNTEER, "vol-1", ["dept-1"]);

    expect(policy.canManage(dev, admin)).toBe(true);
    expect(policy.canManage(admin, dev)).toBe(false);
    expect(() => policy.assertCanCreate(dev, { role: ROLES.ADMINISTRATOR, departmentIds: [] })).not.toThrow();
    expect(() => policy.assertCanCreate(dev, { role: ROLES.DEVELOPER, departmentIds: [] })).toThrow(
      /não pode atribuir/i,
    );
    expect(() => policy.assertDepartmentCount(ROLES.DEVELOPER, ["dept-1"])).toThrow(/não pertencem a ministérios/i);
    expect(() => policy.assertDepartmentCount(ROLES.DEVELOPER, [])).not.toThrow();

    expect(() => policy.assertCanView(dev, dev)).not.toThrow();
    expect(() => policy.assertCanViewMember(dev, dev)).not.toThrow();

    try {
      policy.assertCanView(admin, dev);
      throw new Error("Expected assertCanView to throw");
    } catch (err) {
      expect(err.statusCode).toBe(404);
    }

    try {
      policy.assertCanViewMember(admin, dev);
      throw new Error("Expected assertCanViewMember to throw");
    } catch (err) {
      expect(err.statusCode).toBe(404);
    }

    try {
      policy.assertCanViewMember(volunteer, dev);
      throw new Error("Expected assertCanViewMember to throw for volunteer");
    } catch (err) {
      expect(err.statusCode).toBe(404);
    }

    expect(() => policy.assertCanDelete(admin, dev)).toThrow(/não pode ser excluída/i);
    expect(() => policy.assertCanDelete(dev, dev)).toThrow(/não pode ser excluída/i);
    expect(() => policy.assertCanChangeStatus(admin, dev, "INACTIVE")).toThrow(/não pode ser alterado/i);
    expect(() => policy.assertCanChangeStatus(dev, dev, "INACTIVE")).toThrow(/não pode ser alterado/i);
    expect(() => policy.assertCanSetDepartments(admin, dev, [])).toThrow(/não pertence a ministérios/i);
  });
});

describe("SystemService and Maintenance Mode", () => {
  function createMockSystem(initial = false, { openSessions = 0 } = {}) {
    let state = { maintenanceMode: initial, updatedAt: null };
    const repository = {
      async getConfig() {
        return state;
      },
      async setMaintenanceMode(maintenanceMode) {
        state = { maintenanceMode, updatedAt: new Date("2026-11-24T00:00:00.000Z") };
        return state;
      },
    };
    const sessions = {
      endAllExceptDevelopers: jest.fn(async () => openSessions),
    };
    const service = createSystemService({ repository, sessions, audit: { record() {} } });
    return Object.assign(service, { sessions });
  }

  test("only DEVELOPER can read or update system config while status is public", async () => {
    const service = createMockSystem(false);
    const dev = makeActor(ROLES.DEVELOPER);
    const admin = makeActor(ROLES.ADMINISTRATOR);
    const volunteer = makeActor(ROLES.VOLUNTEER, "vol-1", ["dept-1"]);

    await expect(service.getStatus()).resolves.toEqual({ maintenanceMode: false });

    await expect(service.getConfig(admin)).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.getConfig(volunteer)).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.updateConfig(admin, { maintenanceMode: true })).rejects.toMatchObject({ statusCode: 403 });

    await expect(service.getConfig(dev)).resolves.toEqual({ maintenanceMode: false, updatedAt: null });
    const updated = await service.updateConfig(dev, { maintenanceMode: true });
    expect(updated.maintenanceMode).toBe(true);
    expect(updated.updatedAt).toBeInstanceOf(Date);
    await expect(service.getStatus()).resolves.toEqual({ maintenanceMode: true });
  });

  test("turning maintenance on ends every non-developer session, turning it off ends none", async () => {
    const service = createMockSystem(false, { openSessions: 7 });
    const dev = makeActor(ROLES.DEVELOPER);

    const enabled = await service.updateConfig(dev, { maintenanceMode: true });
    expect(enabled).toMatchObject({ maintenanceMode: true, closedSessions: 7 });
    expect(service.sessions.endAllExceptDevelopers).toHaveBeenCalledTimes(1);

    const disabled = await service.updateConfig(dev, { maintenanceMode: false });
    expect(disabled).toMatchObject({ maintenanceMode: false, closedSessions: 0 });
    expect(service.sessions.endAllExceptDevelopers).toHaveBeenCalledTimes(1);
  });

  test("sessions are ended only after maintenance is on, so nobody can sign in again in between", async () => {
    const calls = [];
    const service = createSystemService({
      repository: {
        async setMaintenanceMode(maintenanceMode) {
          calls.push("maintenance");
          return { maintenanceMode, updatedAt: new Date() };
        },
      },
      sessions: {
        async endAllExceptDevelopers() {
          calls.push("end-sessions");
          return 0;
        },
      },
      audit: { record() {} },
    });

    await service.updateConfig(makeActor(ROLES.DEVELOPER), { maintenanceMode: true });
    expect(calls).toEqual(["maintenance", "end-sessions"]);
  });

  test("authService blocks login and refresh for non-developers during maintenance mode", async () => {
    const dev = makeActor(ROLES.DEVELOPER, "11111111-1111-4111-8111-111111111111");
    const admin = makeActor(ROLES.ADMINISTRATOR, "22222222-2222-4222-8222-222222222222");
    const volunteer = makeActor(ROLES.VOLUNTEER, "33333333-3333-4333-8333-333333333333");

    const byCode = {
      "DEV-2222222222": { ...dev, name: "Dev", username: "dev" },
      "SVS-ADMIN": { ...admin, name: "Admin", username: "admin" },
      "SVS-VOL": { ...volunteer, name: "Vol", username: "vol" },
    };

    const byTokenCredential = {
      "rt-dev": byCode["DEV-2222222222"],
      "rt-admin": byCode["SVS-ADMIN"],
      "rt-vol": byCode["SVS-VOL"],
    };

    let maintenance = true;
    const system = {
      async isMaintenanceMode() {
        return maintenance;
      },
    };

    const repository = {
      async findCredentialByNumber(credentialNumber) {
        return byCode[credentialNumber] ?? null;
      },
      async openSession() {
        return "session-1";
      },
      async findRefreshToken(tokenHash) {
        const entry = Object.entries(byTokenCredential).find(([key]) => tokenHash === key);
        if (!entry) return null;
        return {
          id: "session-1",
          tokenHash: entry[0],
          expiresAt: new Date(Date.now() + 60_000),
          credential: entry[1],
        };
      },
      async rotateRefreshToken() {
        return true;
      },
      async deleteRefreshToken() {},
    };

    const auth = createAuthService({ repository, system });

    await expect(auth.login({ credentialNumber: "SVS-VOL" }, { userAgent: "jest" })).rejects.toMatchObject({
      statusCode: 503,
      details: { code: "MAINTENANCE_MODE" },
    });
    await expect(auth.login({ credentialNumber: "SVS-ADMIN" }, { userAgent: "jest" })).rejects.toMatchObject({
      statusCode: 503,
      details: { code: "MAINTENANCE_MODE" },
    });

    const devSession = await auth.login({ credentialNumber: "DEV-2222222222" }, { userAgent: "jest" });
    expect(devSession.credential.role).toBe(ROLES.DEVELOPER);
    expect(devSession.accessToken).toEqual(expect.any(String));

    maintenance = false;
    const volSession = await auth.login({ credentialNumber: "SVS-VOL" }, { userAgent: "jest" });
    expect(volSession.credential.role).toBe(ROLES.VOLUNTEER);
    const adminSession = await auth.login({ credentialNumber: "SVS-ADMIN" }, { userAgent: "jest" });
    expect(adminSession.credential.role).toBe(ROLES.ADMINISTRATOR);
  });

  test("authService blocks refresh tokens for non-developers during maintenance mode", async () => {
    const dev = { ...makeActor(ROLES.DEVELOPER, "11111111-1111-4111-8111-111111111111"), name: "Dev", username: "dev" };
    const admin = {
      ...makeActor(ROLES.ADMINISTRATOR, "22222222-2222-4222-8222-222222222222"),
      name: "Admin",
      username: "admin",
    };
    const volunteer = {
      ...makeActor(ROLES.VOLUNTEER, "33333333-3333-4333-8333-333333333333"),
      name: "Vol",
      username: "vol",
    };

    const byHash = new Map([
      [hashToken("dev-token"), dev],
      [hashToken("admin-token"), admin],
      [hashToken("vol-token"), volunteer],
    ]);

    const auth = createAuthService({
      repository: {
        async findRefreshToken(tokenHash) {
          const credential = byHash.get(tokenHash);
          if (!credential) return null;
          return {
            id: "session-1",
            tokenHash,
            expiresAt: new Date(Date.now() + 60_000),
            credential,
          };
        },
        async rotateRefreshToken() {
          return true;
        },
        async deleteRefreshToken() {},
      },
      system: {
        async isMaintenanceMode() {
          return true;
        },
      },
    });

    await expect(auth.refresh({ refreshToken: "vol-token" })).rejects.toMatchObject({
      statusCode: 503,
      details: { code: "MAINTENANCE_MODE" },
    });
    await expect(auth.refresh({ refreshToken: "admin-token" })).rejects.toMatchObject({
      statusCode: 503,
      details: { code: "MAINTENANCE_MODE" },
    });

    const refreshedDev = await auth.refresh({ refreshToken: "dev-token" });
    expect(refreshedDev.credential.role).toBe(ROLES.DEVELOPER);
    expect(refreshedDev.accessToken).toEqual(expect.any(String));
  });

  test("refresh with a session ended by maintenance reports maintenance instead of an invalid session", async () => {
    let maintenance = true;
    const auth = createAuthService({
      repository: {
        async findRefreshToken() {
          return null;
        },
        async findSessionByPreviousRefreshToken() {
          return null;
        },
      },
      system: {
        async isMaintenanceMode() {
          return maintenance;
        },
      },
    });

    await expect(auth.refresh({ refreshToken: "ended-by-maintenance" })).rejects.toMatchObject({
      statusCode: 503,
      details: { code: "MAINTENANCE_MODE" },
    });

    maintenance = false;
    await expect(auth.refresh({ refreshToken: "ended-by-maintenance" })).rejects.toMatchObject({ statusCode: 401 });
  });

  test("authenticate middleware blocks active non-developer sessions during maintenance mode", async () => {
    const dev = makeActor(ROLES.DEVELOPER, "dev-auth-id");
    const admin = makeActor(ROLES.ADMINISTRATOR, "admin-auth-id");

    const findAuthSpy = jest.spyOn(credentialsRepository, "findAuthById").mockImplementation(async (id) => {
      if (id === dev.id) return dev;
      if (id === admin.id) return admin;
      return null;
    });
    const sessionSpy = jest.spyOn(sessionsRepository, "isOpen").mockResolvedValue(true);
    const maintSpy = jest.spyOn(systemService, "isMaintenanceMode").mockResolvedValue(true);

    try {
      const adminReq = { headers: { authorization: `Bearer mock-jwt:${admin.id}` } };
      await expect(authenticate(adminReq, {}, () => {})).rejects.toMatchObject({
        statusCode: 503,
        details: { code: "MAINTENANCE_MODE" },
      });

      const devReq = { headers: { authorization: `Bearer mock-jwt:${dev.id}` } };
      const next = jest.fn();
      await expect(authenticate(devReq, {}, next)).resolves.toBeUndefined();
      expect(next).toHaveBeenCalledTimes(1);
      expect(devReq.auth).toMatchObject({ id: dev.id, role: ROLES.DEVELOPER, sessionId: "session-1" });
    } finally {
      findAuthSpy.mockRestore();
      sessionSpy.mockRestore();
      maintSpy.mockRestore();
    }
  });

  test("authenticate middleware reports maintenance to a non-developer whose session was ended by it", async () => {
    const admin = makeActor(ROLES.ADMINISTRATOR, "admin-ended-id");
    const findAuthSpy = jest.spyOn(credentialsRepository, "findAuthById").mockResolvedValue(admin);
    const sessionSpy = jest.spyOn(sessionsRepository, "isOpen").mockResolvedValue(false);
    const maintSpy = jest.spyOn(systemService, "isMaintenanceMode").mockResolvedValue(true);

    try {
      const req = { headers: { authorization: `Bearer mock-jwt:${admin.id}` } };
      await expect(authenticate(req, {}, () => {})).rejects.toMatchObject({
        statusCode: 503,
        details: { code: "MAINTENANCE_MODE" },
      });

      maintSpy.mockResolvedValue(false);
      await expect(authenticate(req, {}, () => {})).rejects.toMatchObject({ statusCode: 401 });
    } finally {
      findAuthSpy.mockRestore();
      sessionSpy.mockRestore();
      maintSpy.mockRestore();
    }
  });
});

describe("DEVELOPER credential code prefix", () => {
  test("generateCredentialNumber uses DEV- only for DEVELOPER and SVS- otherwise", () => {
    expect(generateCredentialNumber(ROLES.DEVELOPER)).toMatch(/^DEV-[A-HJKMNP-Z2-9]{10}$/);
    expect(generateCredentialNumber(ROLES.ADMINISTRATOR)).toMatch(/^SVS-[A-HJKMNP-Z2-9]{10}$/);
    expect(generateCredentialNumber()).toMatch(/^SVS-[A-HJKMNP-Z2-9]{10}$/);
  });

  test("credentialsService issues DEV- codes for DEVELOPER and SVS- codes for other roles", async () => {
    const dev = { ...makeActor(ROLES.DEVELOPER, "dev-1"), sessionId: "session-dev", name: "Dev", username: "dev" };
    const admin = {
      ...makeActor(ROLES.ADMINISTRATOR, "admin-1"),
      sessionId: "session-admin",
      name: "Admin",
      username: "admin",
    };

    const repository = {
      async findById(id) {
        if (id === dev.id) return dev;
        if (id === admin.id) return admin;
        return null;
      },
      async isCredentialNumberTaken() {
        return false;
      },
      async rotateHashedNumber() {
        return "session-rotated";
      },
      async create({ name, role, credentialNumber, departmentIds }) {
        return {
          id: "created-1",
          name,
          role,
          status: "PENDING",
          credentialNumber,
          departmentIds,
          departments: [],
        };
      },
    };

    const service = createCredentialsService({ repository });

    const devActivation = await service.prepareActivationCode(dev);
    expect(devActivation.credentialNumber).toMatch(/^DEV-[A-HJKMNP-Z2-9]{10}$/);

    const adminActivation = await service.prepareActivationCode(admin);
    expect(adminActivation.credentialNumber).toMatch(/^SVS-[A-HJKMNP-Z2-9]{10}$/);

    const devRotated = await service.regenerateCredentialNumber(dev, dev.id, { userAgent: "jest" });
    expect(devRotated.credentialNumber).toMatch(/^DEV-[A-HJKMNP-Z2-9]{10}$/);

    const createdAdmin = await service.create(dev, {
      name: "Novo Admin",
      role: ROLES.ADMINISTRATOR,
      departmentIds: [],
    });
    expect(createdAdmin.credentialNumber).toMatch(/^SVS-[A-HJKMNP-Z2-9]{10}$/);
  });
});

describe("SystemService Check-in QR Code management", () => {
  function createMockQrSystem() {
    let current = null;
    const repository = {
      async ensureCheckInQrCode() {
        if (!current) {
          const code = generateCheckInQrCode();
          current = {
            code,
            hash: hashCheckInQrCode(code),
            updatedAt: new Date("2026-12-10T00:00:00.000Z"),
            created: true,
          };
        }
        return { ...current, created: false };
      },
      async rotateCheckInQrCode() {
        const code = generateCheckInQrCode();
        current = {
          code,
          hash: hashCheckInQrCode(code),
          updatedAt: new Date("2026-12-10T01:00:00.000Z"),
        };
        return { code: current.code, updatedAt: current.updatedAt };
      },
    };
    const audit = { record: jest.fn() };
    return { service: createSystemService({ repository, audit }), audit };
  }

  test("GENERAL_MANAGER and above can read check-in QR code while only ADMINISTRATOR and DEVELOPER can rotate it", async () => {
    const { service, audit } = createMockQrSystem();
    const dev = makeActor(ROLES.DEVELOPER);
    const admin = makeActor(ROLES.ADMINISTRATOR);
    const generalManager = makeActor(ROLES.GENERAL_MANAGER, "gm-1", ["dept-1"]);
    const deptManager = makeActor(ROLES.DEPARTMENT_MANAGER, "dm-1", ["dept-1"]);
    const schedulerManager = makeActor(ROLES.SCHEDULER_MANAGER, "sm-1", ["dept-1"]);
    const volunteer = makeActor(ROLES.VOLUNTEER, "vol-1", ["dept-1"]);

    for (const actor of [deptManager, schedulerManager, volunteer]) {
      await expect(service.getCheckInQr(actor)).rejects.toMatchObject({ statusCode: 403 });
      await expect(service.rotateCheckInQr(actor)).rejects.toMatchObject({ statusCode: 403 });
    }

    const gmRead = await service.getCheckInQr(generalManager);
    expect(gmRead.code).toMatch(/^SERVUS:CI:[A-Za-z0-9_-]{22}$/);
    await expect(service.rotateCheckInQr(generalManager)).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.getConfig(generalManager)).rejects.toMatchObject({ statusCode: 403 });

    const adminRead = await service.getCheckInQr(admin);
    expect(adminRead.code).toBe(gmRead.code);
    const devRead = await service.getCheckInQr(dev);
    expect(devRead.code).toBe(adminRead.code);

    const rotated = await service.rotateCheckInQr(admin);
    expect(rotated.code).toMatch(/^SERVUS:CI:[A-Za-z0-9_-]{22}$/);
    expect(rotated.code).not.toBe(adminRead.code);
    expect(audit.record).toHaveBeenCalledWith("system.check_in_qr.rotated", { actorId: admin.id });

    const rotatedByDev = await service.rotateCheckInQr(dev);
    expect(rotatedByDev.code).toMatch(/^SERVUS:CI:[A-Za-z0-9_-]{22}$/);
    expect(rotatedByDev.code).not.toBe(rotated.code);
  });

  test("verifyCheckInQr accepts current code, rejects invalid codes, and invalidates old code after rotation", async () => {
    const { service } = createMockQrSystem();
    const admin = makeActor(ROLES.ADMINISTRATOR);

    const initial = await service.getCheckInQr(admin);
    await expect(service.verifyCheckInQr(initial.code)).resolves.toBe(true);
    await expect(service.verifyCheckInQr(`  ${initial.code}  `)).resolves.toBe(true);
    await expect(service.verifyCheckInQr("SERVUS:CI:invalido")).resolves.toBe(false);
    await expect(service.verifyCheckInQr("")).resolves.toBe(false);

    const rotated = await service.rotateCheckInQr(admin);
    await expect(service.verifyCheckInQr(initial.code)).resolves.toBe(false);
    await expect(service.verifyCheckInQr(rotated.code)).resolves.toBe(true);
  });
});
