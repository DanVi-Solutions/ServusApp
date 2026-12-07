import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

const { ROLES } = require("../../../shared/auth/roles.js");
const { createSchedulesService } = require("../schedules.service.js");

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const actor = (role) => ({ id: role, name: role, role, status: "ACTIVE", departmentIds: ["dept-1"] });

const scheduleAt = (offsetMs, overrides = {}) => ({
  id: "sched-1",
  name: "Culto",
  scheduleAt: new Date(Date.now() + offsetMs),
  published: true,
  agendaEventId: null,
  department: { id: "dept-1", name: "Mídia" },
  assignments: [{ credential: { id: "vol-1" } }],
  ...overrides,
});

function serviceWith(schedule) {
  const repository = { findById: jest.fn(async () => schedule), delete: jest.fn(async () => {}) };
  const notifier = { to: jest.fn(async () => {}), safely: jest.fn(async () => {}) };
  const service = createSchedulesService({
    repository,
    departments: {},
    notifier,
    recipients: { membersOf: jest.fn(async () => []) },
    googleCalendar: { removeScheduleEventsSafely: jest.fn(async () => {}) },
  });
  return { service, repository, notifier };
}

describe("schedule deletion outside the editable window", () => {
  test("a scheduler manager cannot delete a schedule that already happened", async () => {
    const { service, repository } = serviceWith(scheduleAt(-ONE_DAY_MS));
    await expect(service.delete(actor(ROLES.SCHEDULER_MANAGER), "sched-1")).rejects.toMatchObject({ statusCode: 403 });
    expect(repository.delete).not.toHaveBeenCalled();
  });

  test("a ministry manager deletes a past schedule without announcing a cancellation", async () => {
    const { service, repository, notifier } = serviceWith(scheduleAt(-ONE_DAY_MS));
    await service.delete(actor(ROLES.DEPARTMENT_MANAGER), "sched-1");
    expect(repository.delete).toHaveBeenCalledWith("sched-1");
    expect(notifier.to).not.toHaveBeenCalled();
  });

  test("a scheduler manager still deletes upcoming schedules inside the window and people are told", async () => {
    const { service, repository, notifier } = serviceWith(scheduleAt(ONE_DAY_MS));
    await service.delete(actor(ROLES.SCHEDULER_MANAGER), "sched-1");
    expect(repository.delete).toHaveBeenCalledWith("sched-1");
    expect(notifier.to).toHaveBeenCalled();
  });

  test("agenda schedules outside the window still require a general manager", async () => {
    const { service } = serviceWith(scheduleAt(-ONE_DAY_MS, { agendaEventId: "agenda-1" }));
    await expect(service.delete(actor(ROLES.DEPARTMENT_MANAGER), "sched-1")).rejects.toMatchObject({ statusCode: 403 });
  });
});
