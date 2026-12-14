import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??=
  "test-credential-secret-with-more-than-32-characters";

const { ROLES } = require("../../../shared/auth/roles.js");
const {
  localDateOf,
  localTimeOf,
} = require("../../../shared/time/zonedTime.js");
const { createAgendaService } = require("../agenda.service.js");

const MINUTE = 60 * 1000;
const gm = {
  id: "gm-1",
  name: "gm",
  role: ROLES.GENERAL_MANAGER,
  status: "ACTIVE",
  departmentIds: ["dept-1"],
};

const rangeIn = (startMinutes, endMinutes) => {
  const start = new Date(Date.now() + startMinutes * MINUTE);
  const end = new Date(Date.now() + endMinutes * MINUTE);
  return {
    date: localDateOf(start),
    endDate: localDateOf(end),
    startTime: localTimeOf(start),
    endTime: localTimeOf(end),
  };
};

function serviceWithRepository() {
  const repository = {
    create: jest.fn(async () => "agenda-1"),
    countExistingDepartments: jest.fn(async () => 0),
  };
  return { service: createAgendaService({ repository }), repository };
}

describe("ministry lead time on agenda schedules", () => {
  test("rejects creating an event whose ministry schedule would start before now", async () => {
    const { service, repository } = serviceWithRepository();
    const { date, endDate, startTime, endTime } = rangeIn(30, 150);
    await expect(
      service.create(gm, {
        name: "Culto",
        date,
        endDate,
        startTime,
        endTime,
        departmentIds: ["dept-1"],
        leadMinutesByDepartment: { "dept-1": 60 },
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      message: expect.stringContaining("antecedência"),
    });
    expect(repository.create).not.toHaveBeenCalled();
  });

  test("rejects a lead time longer than the time left before the event", async () => {
    const start = new Date(Date.now() + 40 * MINUTE);
    const end = new Date(Date.now() + 160 * MINUTE);
    const event = {
      id: "agenda-1",
      name: "Culto",
      startsAt: start,
      endsAt: end,
      times: [localTimeOf(start)],
      published: true,
      departments: [
        { id: "dept-1", name: "Mídia", syncedSlots: [], leadMinutes: 0 },
      ],
      schedules: [],
    };
    const repository = {
      findById: jest.fn(async () => event),
      update: jest.fn(),
    };
    const service = createAgendaService({ repository });
    await expect(
      service.update(gm, "agenda-1", {
        leadMinutesByDepartment: { "dept-1": 60 },
      }),
    ).rejects.toMatchObject({
      statusCode: 422,
      message: expect.stringContaining("antecedência"),
    });
    expect(repository.update).not.toHaveBeenCalled();
  });
});
