import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

const { sendCheckInReminders, sendDueReminders, warnUnconfirmedPresence } = require("../notifications.jobs.js");

const MINUTE = 60 * 1000;
const department = { id: "dept-1", name: "Mídia" };
const scheduleStartingIn = (now, minutes) => ({
  id: "s-1",
  name: "Culto",
  scheduleAt: new Date(now.getTime() + minutes * MINUTE),
  department,
});
const fakeNotifier = () => ({ send: jest.fn(async () => []) });

describe("24h schedule reminder", () => {
  test("includes WhatsApp template with clock time when the schedule is tomorrow", async () => {
    const now = new Date("2026-12-19T21:00:00.000Z");
    const schedule = {
      id: "s-tomorrow",
      name: "Culto de Domingo",
      scheduleAt: new Date("2026-12-20T21:00:00.000Z"),
      department,
    };
    const repository = {
      findDueReminders: jest.fn(async () => [
        { id: "asg-1", credentialId: "ana", confirmedAt: new Date("2026-12-18T12:00:00.000Z"), schedule },
        { id: "asg-2", credentialId: "lucas", confirmedAt: null, schedule },
      ]),
      markRemindersSent: jest.fn(async () => {}),
    };
    const notifier = fakeNotifier();

    await expect(sendDueReminders({ repository, notifier, now })).resolves.toBe(2);

    const [[entries]] = notifier.send.mock.calls;
    expect(entries[0].message.whatsapp).toMatchObject({
      templateName: "servus_lembrete_escala_confirmada",
      params: { escala: "Culto de Domingo", ministerio: "Mídia", hora: "18:00" },
    });
    expect(entries[1].message.whatsapp).toMatchObject({
      templateName: "servus_lembrete_escala_pendente",
      params: { escala: "Culto de Domingo", ministerio: "Mídia", hora: "18:00" },
    });
  });

  test("keeps bell/push reminder but omits WhatsApp when the schedule is today", async () => {
    const now = new Date("2026-12-20T13:00:00.000Z");
    const schedule = {
      id: "s-today",
      name: "Culto de Domingo",
      scheduleAt: new Date("2026-12-20T21:00:00.000Z"),
      department,
    };
    const repository = {
      findDueReminders: jest.fn(async () => [{ id: "asg-3", credentialId: "lucas", confirmedAt: null, schedule }]),
      markRemindersSent: jest.fn(async () => {}),
    };
    const notifier = fakeNotifier();

    await expect(sendDueReminders({ repository, notifier, now })).resolves.toBe(1);

    const [[entries]] = notifier.send.mock.calls;
    expect(entries[0].message.type).toBe("SCHEDULE_REMINDER");
    expect(entries[0].message.whatsapp).toBeUndefined();
  });
});

describe("check-in reminder", () => {
  test("looks for schedules whose check-in opens now and reminds each person once", async () => {
    const now = new Date("2026-12-13T16:50:00Z");
    const schedule = scheduleStartingIn(now, 10);
    const repository = {
      findDueCheckInReminders: jest.fn(async () => [
        { id: "asg-1", credentialId: "ana", confirmedAt: new Date(), schedule },
        { id: "asg-2", credentialId: "bruno", confirmedAt: null, schedule },
      ]),
      markCheckInRemindersSent: jest.fn(async () => {}),
    };
    const notifier = fakeNotifier();

    await expect(sendCheckInReminders({ repository, notifier, now })).resolves.toBe(2);

    expect(repository.findDueCheckInReminders).toHaveBeenCalledWith({ from: now, until: schedule.scheduleAt });
    expect(repository.markCheckInRemindersSent).toHaveBeenCalledWith(["asg-1", "asg-2"], now);
    const [[entries]] = notifier.send.mock.calls;
    expect(entries.map(({ credentialId, message }) => [credentialId, message.type, message.title])).toEqual([
      ["ana", "CHECK_IN_REMINDER", "Check-in liberado"],
      ["bruno", "CHECK_IN_REMINDER", "Check-in liberado"],
    ]);
    expect(entries[0].message.body).toMatch(/^O check-in de .+ já está liberado\. A escala começa às \d{2}:\d{2}\./);
    expect(entries[0].message.body).toMatch(/Faça seu check-in no app\.$/);
    expect(entries[1].message.body).toMatch(/Confirme sua presença e faça o check-in no app\.$/);
  });

  test("sends nothing when no check-in is opening", async () => {
    const repository = {
      findDueCheckInReminders: jest.fn(async () => []),
      markCheckInRemindersSent: jest.fn(),
    };
    const notifier = fakeNotifier();

    await expect(sendCheckInReminders({ repository, notifier })).resolves.toBe(0);
    expect(repository.markCheckInRemindersSent).not.toHaveBeenCalled();
    expect(notifier.send).not.toHaveBeenCalled();
  });
});

describe("presence not confirmed", () => {
  test("warns everyone who takes care of the ministry's schedules", async () => {
    const now = new Date("2026-12-13T17:00:00Z");
    const repository = {
      findStartedWithoutAttendanceNotice: async () => [
        { ...scheduleStartingIn(now, 0), credentials: [{ credential: { name: "Ana" } }] },
      ],
      markAttendanceNoticeSent: async () => {},
      scheduleManagersOf: jest.fn(async () => ["scheduler-1", "dept-manager-1", "general-manager-1"]),
    };
    const notifier = fakeNotifier();

    await warnUnconfirmedPresence({ repository, notifier, now });

    expect(repository.scheduleManagersOf).toHaveBeenCalledWith("dept-1");
    const [[entries]] = notifier.send.mock.calls;
    expect(entries.map(({ credentialId }) => credentialId)).toEqual([
      "scheduler-1",
      "dept-manager-1",
      "general-manager-1",
    ]);
    expect(entries[0].message.type).toBe("PRESENCE_NOT_CONFIRMED");
  });
});
