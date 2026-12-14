import { describe, expect, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

const { checkInWindowOf } = require("../schedules.attendance.js");

const at = (iso) => new Date(iso);

describe("prazo de confirmação e check-in", () => {
  test("escala de um dia fecha às 23:59 do mesmo dia", () => {
    const window = checkInWindowOf(at("2026-12-20T22:00:00Z"), at("2026-12-21T00:00:00Z"));
    expect(window.opensAt).toEqual(at("2026-12-20T21:50:00Z"));
    expect(window.closesAt).toEqual(at("2026-12-21T02:59:59.999Z"));
  });

  test("escala que termina exatamente à meia-noite não ganha o dia seguinte", () => {
    const window = checkInWindowOf(at("2026-12-20T23:00:00Z"), at("2026-12-21T03:00:00Z"));
    expect(window.closesAt).toEqual(at("2026-12-21T02:59:59.999Z"));
  });

  test("escala que atravessa a meia-noite fecha no fim do dia em que termina", () => {
    const window = checkInWindowOf(at("2026-12-21T01:00:00Z"), at("2026-12-21T05:00:00Z"));
    expect(window.closesAt).toEqual(at("2026-12-22T02:59:59.999Z"));
  });

  test("escala de vários dias fecha no fim do último dia", () => {
    const window = checkInWindowOf(at("2026-12-21T21:00:00Z"), at("2026-12-24T00:00:00Z"));
    expect(window.closesAt).toEqual(at("2026-12-24T02:59:59.999Z"));
  });
});
