import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";
process.env.CORS_ORIGIN ??= "http://localhost:3000";

jest.mock("jose", () => ({
  SignJWT: class MockSignJWT {
    constructor(payload = {}) {
      this.payload = { ...payload };
    }
    setProtectedHeader() {
      return this;
    }
    setSubject(sub) {
      this.payload.sub = sub;
      return this;
    }
    setIssuedAt() {
      return this;
    }
    setExpirationTime() {
      return this;
    }
    async sign() {
      return `mock-jwt.${Buffer.from(JSON.stringify(this.payload)).toString("base64url")}`;
    }
  },
  jwtVerify: async (token) => {
    const [, encoded] = String(token).split(".");
    if (!encoded) throw new Error("Invalid token");
    return { payload: JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) };
  },
}));

const { createAuditLogger } = require("../shared/audit/auditLog.js");
const { ROLES } = require("../shared/auth/roles.js");
const { hashToken } = require("../shared/auth/tokens.js");
const { createAuthService } = require("../modules/auth/auth.service.js");
const { createCredentialsService } = require("../modules/credentials/credentials.service.js");
const { createSongsService } = require("../modules/songs/songs.service.js");
const { createSystemService } = require("../modules/system/system.service.js");

describe("Security hardening (low-priority controls)", () => {
  test("createAuditLogger writes structured JSON when enabled and suppresses output when disabled", () => {
    const lines = [];
    const activeLogger = createAuditLogger({
      write: (line) => lines.push(line),
      enabled: () => true,
    });
    activeLogger.record("credential.role.changed", { actorId: "adm-1", targetId: "vol-1" });

    expect(lines).toHaveLength(1);
    const parsed = JSON.parse(lines[0]);
    expect(parsed).toMatchObject({
      audit: true,
      event: "credential.role.changed",
      actorId: "adm-1",
      targetId: "vol-1",
    });
    expect(typeof parsed.ts).toBe("string");

    const disabledLogger = createAuditLogger({
      write: (line) => lines.push(line),
      enabled: () => false,
    });
    disabledLogger.record("credential.role.changed", { actorId: "adm-1" });
    expect(lines).toHaveLength(1);
  });

  test("authService logs audit events for failed logins (without leaking codes) and refresh token reuse", async () => {
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const events = [];
      const audit = { record: (event, details) => events.push({ event, details }) };
      const rotatedAt = new Date("2026-12-07T20:00:00.000Z");
      let currentTime = rotatedAt;
      const oldToken = "old-refresh-token";

      let foundCredential = null;
      const authSvc = createAuthService({
        now: () => currentTime,
        audit,
        system: { isMaintenanceMode: async () => false },
        repository: {
          findCredentialByNumber: jest.fn(async () => foundCredential),
          findRefreshToken: jest.fn(async () => null),
          findSessionByPreviousRefreshToken: jest.fn(async (tokenHash) =>
            tokenHash === hashToken(oldToken)
              ? { id: "sess-1", credentialId: "cred-1", rotatedAt }
              : null,
          ),
          deleteSessionById: jest.fn(async () => {}),
        },
      });

      const secretCode = "SVS-SECRET9999";
      await expect(
        authSvc.login({ credentialNumber: secretCode }, { userAgent: "Mozilla" }),
      ).rejects.toMatchObject({ statusCode: 401 });

      foundCredential = { id: "cred-inactive", status: "INACTIVE", role: ROLES.VOLUNTEER };
      await expect(
        authSvc.login({ credentialNumber: secretCode }, { userAgent: "Mozilla" }),
      ).rejects.toMatchObject({ statusCode: 403 });

      currentTime = new Date(rotatedAt.getTime() + 2_000);
      await expect(authSvc.refresh({ refreshToken: oldToken })).rejects.toMatchObject({ statusCode: 401 });

      currentTime = new Date(rotatedAt.getTime() + 30_000);
      await expect(authSvc.refresh({ refreshToken: oldToken })).rejects.toMatchObject({ statusCode: 401 });

      expect(JSON.stringify(events)).not.toContain(secretCode);
      expect(events).toEqual([
        { event: "auth.login.failed", details: { reason: "invalid_code" } },
        { event: "auth.login.failed", details: { reason: "inactive", credentialId: "cred-inactive" } },
        {
          event: "auth.refresh.reuse_detected",
          details: { sessionId: "sess-1", credentialId: "cred-1", revoked: false },
        },
        {
          event: "auth.refresh.reuse_detected",
          details: { sessionId: "sess-1", credentialId: "cred-1", revoked: true },
        },
      ]);
    } finally {
      warnSpy.mockRestore();
    }
  });

  test("credentialsService and systemService emit audit events for sensitive operations", async () => {
    const events = [];
    const audit = { record: (event, details) => events.push({ event, details }) };
    const admin = { id: "adm-1", role: ROLES.ADMINISTRATOR, status: "ACTIVE", departmentIds: [] };
    const dev = { id: "dev-1", role: ROLES.DEVELOPER, status: "ACTIVE", departmentIds: [] };

    let targetState = {
      id: "vol-1",
      name: "Ana",
      username: "ana",
      role: ROLES.VOLUNTEER,
      status: "ACTIVE",
      departmentIds: ["dept-1"],
      departments: [{ id: "dept-1", name: "Mídia" }],
    };

    const credentialsSvc = createCredentialsService({
      audit,
      generateNumber: () => "SVS-NEWCODE123",
      notifier: { to: jest.fn(async () => {}), safely: jest.fn(async (fn) => fn()) },
      recipients: { scheduleManagersOf: jest.fn(async () => []) },
      repository: {
        findById: jest.fn(async () => targetState),
        countDepartments: jest.fn(async () => 1),
        update: jest.fn(async (_id, patch) => {
          targetState = { ...targetState, ...patch };
          return targetState;
        }),
        issueReadableNumber: jest.fn(async (_id, _num, status) => {
          targetState = { ...targetState, status };
          return targetState;
        }),
        deactivate: jest.fn(async () => {
          targetState = { ...targetState, status: "INACTIVE" };
          return targetState;
        }),
        listOpenUpcomingSchedulesOf: jest.fn(async () => []),
        delete: jest.fn(async () => {}),
      },
    });

    await credentialsSvc.changeRole(admin, "vol-1", { role: ROLES.SCHEDULER_MANAGER });
    await credentialsSvc.regenerateCredentialNumber(admin, "vol-1", { userAgent: "Mozilla" });
    await credentialsSvc.changeStatus(admin, "vol-1", { status: "INACTIVE" });
    await credentialsSvc.delete(admin, "vol-1");

    const systemSvc = createSystemService({
      audit,
      repository: {
        getConfig: jest.fn(async () => ({ maintenanceMode: false })),
        setMaintenanceMode: jest.fn(async (maintenanceMode) => ({
          id: "default",
          maintenanceMode,
          updatedAt: new Date(),
        })),
      },
      sessions: { endAllExceptDevelopers: jest.fn(async () => 3) },
    });
    await systemSvc.updateConfig(dev, { maintenanceMode: true });

    expect(events).toEqual([
      {
        event: "credential.role.changed",
        details: {
          actorId: "adm-1",
          targetId: "vol-1",
          previousRole: ROLES.VOLUNTEER,
          nextRole: ROLES.SCHEDULER_MANAGER,
          departmentIds: ["dept-1"],
        },
      },
      {
        event: "credential.number.regenerated",
        details: { actorId: "adm-1", targetId: "vol-1", selfReset: false },
      },
      {
        event: "credential.status.changed",
        details: {
          actorId: "adm-1",
          targetId: "vol-1",
          previousStatus: "RECOVERING",
          nextStatus: "INACTIVE",
        },
      },
      {
        event: "credential.deleted",
        details: {
          actorId: "adm-1",
          targetId: "vol-1",
          targetRole: ROLES.SCHEDULER_MANAGER,
          selfDelete: false,
        },
      },
      {
        event: "system.maintenance.updated",
        details: { actorId: "dev-1", maintenanceMode: true, closedSessions: 3 },
      },
    ]);
  });

  test("songsService.copySet blocks a SCHEDULER_MANAGER of another ministry from reading an unpublished source schedule", async () => {
    const schedules = new Map([
      [
        "target-sched",
        {
          id: "target-sched",
          published: true,
          departmentId: "dept-louvor-b",
          department: { id: "dept-louvor-b", name: "Louvor B", hasSongs: true },
          credentials: [],
        },
      ],
      [
        "draft-other-dept",
        {
          id: "draft-other-dept",
          published: false,
          departmentId: "dept-louvor-a",
          department: { id: "dept-louvor-a", name: "Louvor A", hasSongs: true },
          credentials: [],
        },
      ],
    ]);

    const songsSvc = createSongsService({
      repository: {
        findScheduleForSongAccess: jest.fn(async (id) => schedules.get(id) ?? null),
        listSongsByScheduleId: jest.fn(async () => [{ id: "song-1", title: "Teste" }]),
      },
    });

    const outsiderLeader = {
      id: "mgr-b",
      role: ROLES.DEPARTMENT_MANAGER,
      status: "ACTIVE",
      departmentIds: ["dept-louvor-b"],
    };

    await expect(
      songsSvc.copySet(outsiderLeader, "target-sched", {
        sourceScheduleId: "draft-other-dept",
        mode: "replace",
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});
