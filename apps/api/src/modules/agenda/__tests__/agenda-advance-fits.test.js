import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

const { ROLES } = require("../../../shared/auth/roles.js");
const { localDateOf, localTimeOf } = require("../../../shared/time/zonedTime.js");
const { createAgendaService } = require("../agenda.service.js");

const MINUTE = 60 * 1000;
const gm = { id: "gm-1", name: "gm", role: ROLES.GENERAL_MANAGER, status: "ACTIVE", departmentIds: [] };

const slotIn = (minutes) => {
  const at = new Date(Date.now() + minutes * MINUTE);
  return { date: localDateOf(at), time: localTimeOf(at) };
};

function serviceWithRepository() {
  const repository = { create: jest.fn(async () => "agenda-1"), countExistingDepartments: jest.fn(async () => 0) };
  return { service: createAgendaService({ repository }), repository };
}

describe("advancing agenda schedules by one hour", () => {
  test("rejects creating an event whose advanced schedule would start before now", async () => {
    const { service, repository } = serviceWithRepository();
    const { date, time } = slotIn(30);
    await expect(
      service.create(gm, { name: "Culto", date, times: [time], departmentIds: [], advanceSchedulesByOneHour: true }),
    ).rejects.toMatchObject({ statusCode: 422, message: expect.stringContaining("antecedência") });
    expect(repository.create).not.toHaveBeenCalled();
  });

  test("rejects turning on the advance for an event that starts in less than one hour", async () => {
    const { date, time } = slotIn(40);
    const event = {
      id: "agenda-1",
      name: "Culto",
      startsAt: new Date(Date.now() + 40 * MINUTE),
      times: [time],
      published: true,
      advanceSchedulesByOneHour: false,
      departments: [],
      schedules: [],
    };
    const repository = { findById: jest.fn(async () => ({ ...event, date })), update: jest.fn() };
    const service = createAgendaService({ repository });
    await expect(service.update(gm, "agenda-1", { advanceSchedulesByOneHour: true })).rejects.toMatchObject({
      statusCode: 422,
      message: expect.stringContaining("antecedência"),
    });
    expect(repository.update).not.toHaveBeenCalled();
  });
});
