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

const {
  decryptTemporaryCredentialNumber,
  encryptTemporaryCredentialNumber,
} = require("../shared/auth/credentialNumberHash.js");
const { hashToken } = require("../shared/auth/tokens.js");
const { ROLES } = require("../shared/auth/roles.js");
const { createAuthService } = require("../modules/auth/auth.service.js");
const { createCredentialsService } = require("../modules/credentials/credentials.service.js");
const { createGoogleCalendarClient } = require("../modules/google-calendar/google-calendar.client.js");
const { encryptSecret } = require("../modules/google-calendar/google-calendar.crypto.js");
const { createGoogleCalendarService } = require("../modules/google-calendar/google-calendar.service.js");

describe("Security hardening (medium-priority controls)", () => {
  test("encrypts temporary credential numbers with AES-256-GCM and rejects tampered ciphertexts", () => {
    const code = "SVS-7KQ4M2XPRA";
    const encrypted = encryptTemporaryCredentialNumber(code);

    expect(encrypted).toBeTruthy();
    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain(code);
    expect(decryptTemporaryCredentialNumber(encrypted)).toBe(code);

    const parts = encrypted.split(":");
    const tampered = [parts[0], parts[1], parts[2], `${parts[3].slice(0, -2)}AA`].join(":");
    expect(decryptTemporaryCredentialNumber(tampered)).toBeNull();
    expect(decryptTemporaryCredentialNumber("invalid-format")).toBeNull();
  });

  test("login rejects expired PENDING/RECOVERING codes, accepts valid temporary codes, and never blocks ACTIVE accounts", async () => {
    const fixedNow = new Date("2026-12-07T20:00:00.000Z");
    const past = new Date(fixedNow.getTime() - 60_000);
    const future = new Date(fixedNow.getTime() + 60 * 60_000);

    let mockFound = null;
    const authSvc = createAuthService({
      now: () => fixedNow,
      system: { isMaintenanceMode: async () => false },
      repository: {
        findCredentialByNumber: jest.fn(async () => mockFound),
        openSession: jest.fn(async () => "sess-1"),
      },
    });

    mockFound = {
      id: "cred-1",
      name: "Maria",
      username: null,
      status: "PENDING",
      role: ROLES.VOLUNTEER,
      credentialNumberExpiresAt: past,
    };
    await expect(
      authSvc.login({ credentialNumber: "SVS-PENDING001" }, { userAgent: "Mozilla" }),
    ).rejects.toMatchObject({
      statusCode: 401,
      message: "Este código temporário expirou. Peça um novo código à liderança.",
    });

    mockFound = {
      id: "cred-2",
      name: "João",
      username: "joao",
      status: "RECOVERING",
      role: ROLES.VOLUNTEER,
      credentialNumberExpiresAt: past,
    };
    await expect(
      authSvc.login({ credentialNumber: "SVS-RECOVER001" }, { userAgent: "Mozilla" }),
    ).rejects.toMatchObject({
      statusCode: 401,
    });

    mockFound = {
      id: "cred-3",
      name: "Ana",
      username: null,
      status: "PENDING",
      role: ROLES.VOLUNTEER,
      credentialNumberExpiresAt: future,
    };
    const validTempSession = await authSvc.login(
      { credentialNumber: "SVS-VALIDTEMP1" },
      { userAgent: "Mozilla" },
    );
    expect(validTempSession.accessToken).toBeTruthy();
    expect(validTempSession.credential.credentialNumberExpiresAt).toBeUndefined();

    mockFound = {
      id: "cred-4",
      name: "Pedro",
      username: "pedro",
      status: "ACTIVE",
      role: ROLES.VOLUNTEER,
      credentialNumberExpiresAt: past,
    };
    const activeSession = await authSvc.login(
      { credentialNumber: "SVS-ACTIVE0001" },
      { userAgent: "Mozilla" },
    );
    expect(activeSession.accessToken).toBeTruthy();
  });

  test("refresh token reuse ignores calls inside 10s grace window and revokes the session after 10s", async () => {
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    try {
      let currentTime = new Date("2026-12-07T20:00:00.000Z");
      const rotatedAt = new Date("2026-12-07T20:00:00.000Z");
      const oldToken = "old-refresh-token";

      const deleteSessionById = jest.fn(async () => {});
      const authSvc = createAuthService({
        now: () => currentTime,
        system: { isMaintenanceMode: async () => false },
        repository: {
          findRefreshToken: jest.fn(async () => null),
          findSessionByPreviousRefreshToken: jest.fn(async (tokenHash) =>
            tokenHash === hashToken(oldToken)
              ? { id: "sess-compromised", credentialId: "cred-1", rotatedAt }
              : null,
          ),
          deleteSessionById,
        },
      });

      // Within 10s grace window (2s after rotation): returns 401 without killing session
      currentTime = new Date(rotatedAt.getTime() + 2_000);
      await expect(authSvc.refresh({ refreshToken: oldToken })).rejects.toMatchObject({ statusCode: 401 });
      expect(deleteSessionById).not.toHaveBeenCalled();

      // Past 10s grace window (30s after rotation): returns 401 AND revokes session
      currentTime = new Date(rotatedAt.getTime() + 30_000);
      await expect(authSvc.refresh({ refreshToken: oldToken })).rejects.toMatchObject({ statusCode: 401 });
      expect(deleteSessionById).toHaveBeenCalledWith("sess-compromised");
    } finally {
      warnSpy.mockRestore();
    }
  });

  test("deactivating a credential calls googleCalendar.forgetCredentialSafely before repository.deactivate", async () => {
    const callOrder = [];
    const target = {
      id: "vol-1",
      name: "Ana",
      username: "ana",
      role: ROLES.VOLUNTEER,
      status: "ACTIVE",
      departmentIds: ["dept-1"],
      departments: [{ id: "dept-1", name: "Mídia" }],
    };
    const admin = {
      id: "adm-1",
      role: ROLES.ADMINISTRATOR,
      status: "ACTIVE",
      departmentIds: [],
    };

    const credentialsSvc = createCredentialsService({
      repository: {
        findById: jest.fn(async () => target),
        deactivate: jest.fn(async (id) => {
          callOrder.push(`deactivate:${id}`);
          return { ...target, status: "INACTIVE" };
        }),
      },
      googleCalendar: {
        forgetCredentialSafely: jest.fn(async (id) => {
          callOrder.push(`forget:${id}`);
        }),
      },
    });

    const result = await credentialsSvc.changeStatus(admin, "vol-1", { status: "INACTIVE" });
    expect(result.status).toBe("INACTIVE");
    expect(callOrder).toEqual(["forget:vol-1", "deactivate:vol-1"]);
  });

  test("forgetCredentialSafely removes upcoming events, revokes token, clears event ids, and deletes connection", async () => {
    const apiCalls = [];
    const fetchFn = jest.fn(async (url, init = {}) => {
      apiCalls.push({ url: String(url), method: init.method || "GET" });
      return new Response(null, { status: 204 });
    });

    const assignment = {
      id: "asg-1",
      credentialId: "vol-1",
      googleCalendarEventId: "gcal-evt-99",
      schedule: { scheduleAt: new Date(Date.now() + 86_400_000) },
    };

    const repository = {
      findConnection: jest.fn(async () => ({
        credentialId: "vol-1",
        calendarId: "primary",
        accessTokenEncrypted: encryptSecret("valid-access-token"),
        refreshTokenEncrypted: encryptSecret("valid-refresh-token"),
        tokenExpiresAt: new Date(Date.now() + 3600_000),
      })),
      findUpcomingSyncedAssignmentsOfCredential: jest.fn(async () => [assignment]),
      setAssignmentEventId: jest.fn(async (_id, eventId) => {
        assignment.googleCalendarEventId = eventId;
      }),
      clearUpcomingEventIdsOfCredential: jest.fn(async () => {}),
      deleteConnection: jest.fn(async () => {}),
    };

    const client = createGoogleCalendarClient({
      fetchFn,
      config: {
        clientId: "cid",
        clientSecret: "csec",
        redirectUri: "http://localhost:3333/google-calendar/callback",
        durationMinutes: 120,
      },
    });
    const service = createGoogleCalendarService({ repository, client });

    await service.forgetCredentialSafely("vol-1");

    expect(apiCalls.some((c) => c.method === "DELETE" && c.url.includes("gcal-evt-99"))).toBe(true);
    expect(apiCalls.some((c) => c.url.includes("oauth2.googleapis.com/revoke"))).toBe(true);
    expect(repository.clearUpcomingEventIdsOfCredential).toHaveBeenCalledWith("vol-1", expect.any(Date));
    expect(repository.deleteConnection).toHaveBeenCalledWith("vol-1");
  });
});
