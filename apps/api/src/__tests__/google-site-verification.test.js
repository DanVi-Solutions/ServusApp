import { describe, expect, jest, test } from "@jest/globals";
import request from "supertest";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";
process.env.CORS_ORIGIN ??= "http://localhost:3000";

jest.mock("jose", () => ({
  SignJWT: class MockSignJWT {},
  jwtVerify: async () => ({ payload: {} }),
}));

const { app } = require("../app.js");

describe("Google Search Console verification", () => {
  test("GET /google20ae820572ff5d78.html returns 200 with exact verification content", async () => {
    const res = await request(app).get("/google20ae820572ff5d78.html");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/text\/html/i);
    expect(res.text).toBe("google-site-verification: google20ae820572ff5d78.html");
  });

  test("HEAD /google20ae820572ff5d78.html returns 200", async () => {
    const res = await request(app).head("/google20ae820572ff5d78.html");

    expect(res.status).toBe(200);
  });

  test("GET /google20ae820572ff5d78(1).html returns 404", async () => {
    const res = await request(app).get("/google20ae820572ff5d78(1).html");

    expect(res.status).toBe(404);
  });
});
