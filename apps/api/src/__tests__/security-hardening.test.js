import { describe, expect, jest, test } from "@jest/globals";
import request from "supertest";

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

const { app } = require("../app.js");
const { signAccessToken, signActivationToken, verifyAccessToken } = require("../shared/auth/tokens.js");
const {
  isAllowedPushEndpoint,
  subscriptionBody,
} = require("../modules/notifications/notifications.validation.js");

describe("Security hardening (high-priority controls)", () => {
  describe("Web Push endpoint SSRF allowlist", () => {
    test.each([
      "https://fcm.googleapis.com/fcm/send/abc123",
      "https://android.googleapis.com/gcm/send/abc123",
      "https://updates.push.services.mozilla.com/wpush/v2/abc123",
      "https://wns2-bl2p.notify.windows.com/w/?token=abc",
      "https://web.push.apple.com/QAbCdEf",
      "https://sg2p.push.apple.com/QAbCdEf",
    ])("accepts official Web Push endpoint: %s", (endpoint) => {
      expect(isAllowedPushEndpoint(endpoint)).toBe(true);
      expect(
        subscriptionBody.safeParse({
          endpoint,
          keys: { p256dh: "p256dh-key", auth: "auth-key" },
        }).success,
      ).toBe(true);
    });

    test.each([
      "http://fcm.googleapis.com/fcm/send/abc123",
      "https://evil.example.com/hook",
      "https://127.0.0.1/admin",
      "https://169.254.169.254/latest/meta-data",
      "https://[::1]/internal",
      "https://localhost/internal",
      "https://fcm.googleapis.com:8443/fcm/send/abc123",
      "https://user:pass@fcm.googleapis.com/fcm/send/abc123",
      "https://fcm.googleapis.com.evil.com/fcm/send/abc123",
      "https://notify.windows.com/w/?token=abc",
    ])("rejects untrusted or unsafe endpoint: %s", (endpoint) => {
      expect(isAllowedPushEndpoint(endpoint)).toBe(false);
      expect(
        subscriptionBody.safeParse({
          endpoint,
          keys: { p256dh: "p256dh-key", auth: "auth-key" },
        }).success,
      ).toBe(false);
    });
  });

  describe("JWT purpose separation", () => {
    test("verifyAccessToken accepts access tokens and rejects activation or untyped tokens", async () => {
      const accessToken = await signAccessToken("cred-1", "sess-1");
      const decoded = await verifyAccessToken(accessToken);
      expect(decoded.sub).toBe("cred-1");
      expect(decoded.sid).toBe("sess-1");
      expect(decoded.purpose).toBe("access");

      const activationToken = await signActivationToken({
        credentialId: "cred-1",
        sessionId: "sess-1",
        credentialNumber: "SVS-ABCDEFGHJK",
        expectedStatus: "PENDING",
      });
      await expect(verifyAccessToken(activationToken)).rejects.toThrow("Token de acesso inválido");

      const untypedToken = `mock-jwt.${Buffer.from(JSON.stringify({ sub: "cred-1", sid: "sess-1" })).toString("base64url")}`;
      await expect(verifyAccessToken(untypedToken)).rejects.toThrow("Token de acesso inválido");
    });
  });

  describe("API security headers", () => {
    test("sets defensive security headers and omits X-Powered-By", async () => {
      const res = await request(app).get("/health");

      expect(res.status).toBe(200);
      expect(res.headers["x-powered-by"]).toBeUndefined();
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.headers["x-frame-options"]).toBe("DENY");
      expect(res.headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
      expect(res.headers["x-dns-prefetch-control"]).toBe("off");
      expect(res.headers["x-permitted-cross-domain-policies"]).toBe("none");
      expect(res.headers["permissions-policy"]).toBe(
        "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
      );
      expect(res.headers["content-security-policy"]).toContain("default-src 'none'");
      expect(res.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    });
  });
});
