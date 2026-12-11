import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

jest.mock("jose", () => ({ SignJWT: class {}, jwtVerify: async () => ({ payload: {} }) }));

const { ROLES } = require("../../../shared/auth/roles.js");
const { createCredentialsService } = require("../credentials.service.js");

const volunteer = {
  id: "vol-1",
  name: "Ana Souza",
  role: ROLES.VOLUNTEER,
  status: "ACTIVE",
  departmentIds: ["dept-1"],
};

const openSchedule = {
  id: "sched-1",
  name: "Culto",
  scheduleAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  department: { id: "dept-1", name: "Mídia" },
};

function serviceWith(openSchedules) {
  const repository = {
    findById: jest.fn(async () => volunteer),
    listOpenUpcomingSchedulesOf: jest.fn(async () => openSchedules),
    delete: jest.fn(async () => {}),
  };
  const notifier = {
    to: jest.fn(async () => {}),
    safely: jest.fn(async (task) => task()),
  };
  const service = createCredentialsService({
    repository,
    notifier,
    recipients: { scheduleManagersOf: jest.fn(async () => ["leader-1"]) },
  });
  return { service, repository, notifier };
}

describe("account deletion", () => {
  test("a volunteer with upcoming schedules can delete their own account", async () => {
    const { service, repository } = serviceWith([openSchedule]);

    await expect(service.delete(volunteer, volunteer.id)).resolves.toBeUndefined();
    expect(repository.delete).toHaveBeenCalledWith(volunteer.id);
  });

  test("the leaders of each open schedule are told the spot needs someone else", async () => {
    const { service, notifier } = serviceWith([openSchedule]);

    await service.delete(volunteer, volunteer.id);

    expect(notifier.to).toHaveBeenCalledTimes(1);
    const [leaders, message] = notifier.to.mock.calls[0];
    expect(leaders).toEqual(["leader-1"]);
    expect(message.type).toBe("ASSIGNMENT_DECLINED");
    expect(message.body).toContain("A conta de Ana Souza foi excluída");
  });

  test("nobody is notified when the person had no open schedules", async () => {
    const { service, notifier } = serviceWith([]);

    await service.delete(volunteer, volunteer.id);

    expect(notifier.to).not.toHaveBeenCalled();
  });
});
