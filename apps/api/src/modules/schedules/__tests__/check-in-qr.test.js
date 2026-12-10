import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

const { ROLES } = require("../../../shared/auth/roles.js");
const { createSchedulesService } = require("../schedules.service.js");

const MINUTE = 60 * 1000;

const actor = (id = "vol-1") => ({
  id,
  name: "Voluntário",
  role: ROLES.VOLUNTEER,
  status: "ACTIVE",
  departmentIds: ["dept-1"],
});

const makeAssignment = (overrides = {}) => ({
  id: "assign-1",
  credentialId: "vol-1",
  confirmedAt: new Date(Date.now() - 60 * MINUTE),
  checkedInAt: null,
  changeStatus: "NONE",
  schedule: {
    id: "sched-1",
    name: "Culto da Manhã",
    scheduleAt: new Date(Date.now() + 5 * MINUTE),
    requireCheckInQr: true,
    department: { id: "dept-1", name: "Louvor" },
  },
  ...overrides,
});

function createTestService({ assignment, validCode = "SERVUS:CI:valid-code-123" } = {}) {
  let current = assignment;
  const repository = {
    findOwnAssignment: jest.fn(async () => current),
    checkIn: jest.fn(async () => {
      current = { ...current, checkedInAt: new Date() };
      return true;
    }),
  };
  const notifier = {
    discardAboutSchedule: jest.fn(async () => {}),
  };
  const system = {
    verifyCheckInQr: jest.fn(async (code) => code === validCode),
  };

  const service = createSchedulesService({
    repository,
    departments: {},
    notifier,
    recipients: {},
    googleCalendar: {},
    system,
  });

  return { service, repository, notifier, system };
}

describe("schedulesService.checkIn with QR code validation", () => {
  test("rejects with 422 when qrCode is invalid or outdated and does not persist check-in", async () => {
    const { service, repository, notifier } = createTestService({
      assignment: makeAssignment(),
      validCode: "SERVUS:CI:current-code",
    });

    await expect(service.checkIn(actor(), "assign-1", "SERVUS:CI:old-code")).rejects.toMatchObject({
      statusCode: 422,
    });
    expect(repository.checkIn).not.toHaveBeenCalled();
    expect(notifier.discardAboutSchedule).not.toHaveBeenCalled();
  });

  test("rejects with 422 when requireCheckInQr is true and qrCode is missing", async () => {
    const { service, repository } = createTestService({
      assignment: makeAssignment(),
      validCode: "SERVUS:CI:current-code",
    });

    await expect(service.checkIn(actor(), "assign-1", undefined)).rejects.toMatchObject({
      statusCode: 422,
    });
    expect(repository.checkIn).not.toHaveBeenCalled();
  });

  test("allows check-in without qrCode when schedule has requireCheckInQr: false", async () => {
    const { service, repository, notifier, system } = createTestService({
      assignment: makeAssignment({
        schedule: {
          id: "sched-1",
          name: "Culto Externo",
          scheduleAt: new Date(Date.now() + 5 * MINUTE),
          requireCheckInQr: false,
          department: { id: "dept-1", name: "Louvor" },
        },
      }),
    });

    const result = await service.checkIn(actor(), "assign-1", undefined);
    expect(system.verifyCheckInQr).not.toHaveBeenCalled();
    expect(repository.checkIn).toHaveBeenCalledWith("assign-1");
    expect(notifier.discardAboutSchedule).toHaveBeenCalledWith("vol-1", "sched-1", ["CHECK_IN_REMINDER"]);
    expect(result.checkedInAt).toBeInstanceOf(Date);
  });

  test("succeeds during open check-in window when qrCode is valid and discards reminder", async () => {
    const { service, repository, notifier, system } = createTestService({
      assignment: makeAssignment(),
      validCode: "SERVUS:CI:current-code",
    });

    const result = await service.checkIn(actor(), "assign-1", "SERVUS:CI:current-code");
    expect(system.verifyCheckInQr).toHaveBeenCalledWith("SERVUS:CI:current-code");
    expect(repository.checkIn).toHaveBeenCalledWith("assign-1");
    expect(notifier.discardAboutSchedule).toHaveBeenCalledWith("vol-1", "sched-1", ["CHECK_IN_REMINDER"]);
    expect(result.checkedInAt).toBeInstanceOf(Date);
    expect(result.checkIn).toHaveProperty("opensAt");
    expect(result.checkIn).toHaveProperty("closesAt");
  });

  test("keeps 409 conflict rules for unconfirmed, already checked-in, and out-of-window assignments", async () => {
    const unconfirmed = createTestService({
      assignment: makeAssignment({ confirmedAt: null }),
    });
    await expect(unconfirmed.service.checkIn(actor(), "assign-1", "SERVUS:CI:valid-code-123")).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(unconfirmed.system.verifyCheckInQr).not.toHaveBeenCalled();

    const alreadyCheckedIn = createTestService({
      assignment: makeAssignment({ checkedInAt: new Date() }),
    });
    await expect(
      alreadyCheckedIn.service.checkIn(actor(), "assign-1", "SERVUS:CI:valid-code-123"),
    ).rejects.toMatchObject({ statusCode: 409 });

    const tooEarly = createTestService({
      assignment: makeAssignment({
        schedule: {
          id: "sched-1",
          name: "Culto Futuro",
          scheduleAt: new Date(Date.now() + 30 * MINUTE),
          department: { id: "dept-1", name: "Louvor" },
        },
      }),
    });
    await expect(tooEarly.service.checkIn(actor(), "assign-1", "SERVUS:CI:valid-code-123")).rejects.toMatchObject({
      statusCode: 409,
    });

    const tooLate = createTestService({
      assignment: makeAssignment({
        schedule: {
          id: "sched-1",
          name: "Culto Passado",
          scheduleAt: new Date(Date.now() - 48 * 60 * MINUTE),
          department: { id: "dept-1", name: "Louvor" },
        },
      }),
    });
    await expect(tooLate.service.checkIn(actor(), "assign-1", "SERVUS:CI:valid-code-123")).rejects.toMatchObject({
      statusCode: 409,
    });
  });
});
