import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??=
  "test-credential-secret-with-more-than-32-characters";

const { ROLES } = require("../../../shared/auth/roles.js");
const { slotInstant } = require("../../../shared/time/agendaSlots.js");
const { localDateOf } = require("../../../shared/time/zonedTime.js");
const { scheduleAgendaEvents } = require("../agenda.jobs.js");
const { agendaRepository } = require("../agenda.repository.js");
const { createAgendaService } = require("../agenda.service.js");
const { prisma } = require("../../../config/database.js");
const {
  createNotificationsService,
  URGENT,
} = require("../../notifications/notifications.service.js");

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const makeActor = (role, id, departmentIds = ["dept-1"]) => ({
  id,
  name: id,
  username: id,
  role,
  status: "ACTIVE",
  departmentIds,
});

describe("conflitos entre Agenda Anual e escalas criadas fora dela", () => {
  test("scheduleAgendaEvents registra conflitos novos e notifica revisores (sino + push)", async () => {
    const futureDate = localDateOf(new Date(Date.now() + 4 * ONE_DAY_MS));
    const startsAt = slotInstant(futureDate, "19:00");
    const endsAt = slotInstant(futureDate, "21:00");

    const repository = {
      listSchedulingCandidates: jest.fn(async () => [
        {
          departmentId: "dept-1",
          syncedSlots: [],
          leadMinutes: 0,
          agendaEvent: {
            id: "ev-1",
            name: "Culto Especial",
            description: null,
            startsAt,
            endsAt,
            times: ["19:00"],
          },
        },
      ]),
      createSchedules: jest.fn(async () => 1),
      registerScheduleConflicts: jest.fn(async () => [
        {
          id: "conf-1",
          departmentId: "dept-1",
          agendaSchedule: {
            id: "sched-agenda",
            name: "Culto Especial",
            scheduleAt: startsAt,
            endsAt,
            department: { id: "dept-1", name: "Mídia" },
          },
          manualSchedule: {
            id: "sched-manual",
            name: "Culto da Noite",
            scheduleAt: startsAt,
            endsAt,
          },
        },
      ]),
    };

    const notifier = {
      send: jest.fn(async () => []),
      safely: async (task) => task(),
    };
    const recipients = {
      scheduleConflictReviewersOf: jest.fn(async () => [
        "admin-1",
        "gm-1",
        "mgr-1",
      ]),
    };

    const count = await scheduleAgendaEvents({
      repository,
      agendaEventId: "ev-1",
      notifier,
      recipients,
    });

    expect(count).toBe(1);
    expect(repository.registerScheduleConflicts).toHaveBeenCalledWith(
      expect.objectContaining({ agendaEventIds: ["ev-1"] }),
    );
    expect(recipients.scheduleConflictReviewersOf).toHaveBeenCalledWith(
      "dept-1",
    );
    expect(notifier.send).toHaveBeenCalledTimes(1);
    const entries = notifier.send.mock.calls[0][0];
    expect(entries.map((entry) => entry.credentialId)).toEqual([
      "admin-1",
      "gm-1",
      "mgr-1",
    ]);
    expect(entries[0].message).toMatchObject({
      type: "AGENDA_SCHEDULE_CONFLICT",
      title: "Conflito entre escalas",
      link: "/schedule?conflicts=1",
      scheduleId: "sched-agenda",
    });

    notifier.send.mockClear();
    repository.registerScheduleConflicts.mockResolvedValueOnce([]);
    await scheduleAgendaEvents({
      repository,
      agendaEventId: "ev-1",
      notifier,
      recipients,
    });
    expect(notifier.send).not.toHaveBeenCalled();
  });

  test("notificationsService.urgent inclui urgências de conflito, substituições e planejamento anual conforme papel", async () => {
    const repository = {
      countChangeRequestsReceived: jest.fn(async () => 0),
      countPendingConfirmations: jest.fn(async () => 0),
      countPendingAgendaScheduleConflicts: jest.fn(async () => 2),
      countDeclinedAssignmentsToResolve: jest.fn(async () => 1),
      countChangeRequestsRejected: jest.fn(async () => 0),
      countAgendaEventsInRange: jest.fn(async () => 0),
    };
    const service = createNotificationsService({ repository });
    const novemberReleaseNow = new Date("2026-11-20T15:00:00.000Z");

    const volunteer = await service.urgent(
      makeActor(ROLES.VOLUNTEER, "vol-1", ["dept-1"]),
      { now: novemberReleaseNow },
    );
    expect(volunteer.items).toEqual([]);
    expect(
      repository.countPendingAgendaScheduleConflicts,
    ).not.toHaveBeenCalled();
    expect(
      repository.countDeclinedAssignmentsToResolve,
    ).not.toHaveBeenCalled();
    expect(repository.countAgendaEventsInRange).not.toHaveBeenCalled();

    for (const role of [ROLES.SCHEDULER_MANAGER, ROLES.DEPARTMENT_MANAGER]) {
      const result = await service.urgent(makeActor(role, "mgr", ["dept-1"]), {
        now: novemberReleaseNow,
      });
      expect(result.items).toEqual([
        {
          type: URGENT.AGENDA_SCHEDULE_CONFLICTS,
          count: 2,
          link: "/schedule?urgent=conflicts",
        },
        {
          type: URGENT.DECLINED_ASSIGNMENTS,
          count: 1,
          link: "/schedule?urgent=declined",
        },
      ]);
      expect(
        repository.countPendingAgendaScheduleConflicts,
      ).toHaveBeenLastCalledWith(["dept-1"], novemberReleaseNow);
    }

    const gmReleasedEmpty = await service.urgent(
      makeActor(ROLES.GENERAL_MANAGER, "gm-1", ["dept-1"]),
      { now: novemberReleaseNow },
    );
    expect(gmReleasedEmpty.items).toContainEqual({
      type: URGENT.AGENDA_NEXT_YEAR_PLANNING,
      count: 1,
      link: "/agenda",
      year: 2027,
    });

    repository.countAgendaEventsInRange.mockResolvedValueOnce(3);
    const gmReleasedFilled = await service.urgent(
      makeActor(ROLES.GENERAL_MANAGER, "gm-1", ["dept-1"]),
      { now: novemberReleaseNow },
    );
    expect(
      gmReleasedFilled.items.some(
        (item) => item.type === URGENT.AGENDA_NEXT_YEAR_PLANNING,
      ),
    ).toBe(false);

    const beforeRelease = new Date("2026-10-10T15:00:00.000Z");
    const gmBeforeRelease = await service.urgent(
      makeActor(ROLES.GENERAL_MANAGER, "gm-1", ["dept-1"]),
      { now: beforeRelease },
    );
    expect(
      gmBeforeRelease.items.some(
        (item) => item.type === URGENT.AGENDA_NEXT_YEAR_PLANNING,
      ),
    ).toBe(false);

    const adminResult = await service.urgent(
      makeActor(ROLES.ADMINISTRATOR, "adm", []),
      { now: novemberReleaseNow },
    );
    expect(adminResult.items).toEqual([
      {
        type: URGENT.AGENDA_SCHEDULE_CONFLICTS,
        count: 2,
        link: "/schedule?urgent=conflicts",
      },
      {
        type: URGENT.DECLINED_ASSIGNMENTS,
        count: 1,
        link: "/schedule?urgent=declined",
      },
      {
        type: URGENT.AGENDA_NEXT_YEAR_PLANNING,
        count: 1,
        link: "/agenda",
        year: 2027,
      },
    ]);
    expect(
      repository.countPendingAgendaScheduleConflicts,
    ).toHaveBeenLastCalledWith(null, novemberReleaseNow);

    const devResult = await service.urgent(
      makeActor(ROLES.DEVELOPER, "dev", []),
      { now: novemberReleaseNow },
    );
    expect(devResult.items).toEqual([
      {
        type: URGENT.AGENDA_SCHEDULE_CONFLICTS,
        count: 2,
        link: "/schedule?urgent=conflicts",
      },
      {
        type: URGENT.DECLINED_ASSIGNMENTS,
        count: 1,
        link: "/schedule?urgent=declined",
      },
    ]);
    expect(
      repository.countPendingAgendaScheduleConflicts,
    ).toHaveBeenLastCalledWith(null, novemberReleaseNow);

    repository.countPendingAgendaScheduleConflicts.mockResolvedValueOnce(0);
    repository.countDeclinedAssignmentsToResolve.mockResolvedValueOnce(0);
    repository.countChangeRequestsRejected.mockResolvedValueOnce(1);
    const withRejected = await service.urgent(
      makeActor(ROLES.VOLUNTEER, "vol-1", ["dept-1"]),
      { now: novemberReleaseNow },
    );
    expect(withRejected.items).toEqual([
      {
        type: URGENT.CHANGE_REQUESTS_REJECTED,
        count: 1,
        link: "/schedule?scope=my-scales&urgent=rejected-substitution",
      },
    ]);
  });

  test("listScheduleConflicts respeita permissões e escopo por ministério", async () => {
    const sampleDate = new Date("2027-01-10T22:00:00.000Z");
    const sampleEnd = new Date("2027-01-11T00:00:00.000Z");
    const repository = {
      listPendingScheduleConflicts: jest.fn(async () => [
        {
          id: "conf-1",
          departmentId: "dept-1",
          createdAt: sampleDate,
          agendaSchedule: {
            id: "s-ag",
            name: "Culto Agenda",
            description: null,
            scheduleAt: sampleDate,
            endsAt: sampleEnd,
            published: false,
            agendaEventId: "ev-1",
            agendaSlot: "19:00",
            selfSignup: false,
            volunteersNeeded: null,
            department: { id: "dept-1", name: "Mídia", hasSongs: false },
            credentials: [],
            _count: { songs: 0 },
          },
          manualSchedule: {
            id: "s-mn",
            name: "Culto Manual",
            description: "Levar cabos extras",
            scheduleAt: sampleDate,
            endsAt: sampleEnd,
            published: true,
            agendaEventId: null,
            agendaSlot: null,
            selfSignup: false,
            volunteersNeeded: null,
            department: { id: "dept-1", name: "Mídia", hasSongs: false },
            credentials: [
              { confirmedAt: sampleDate, changeStatus: "NONE" },
              { confirmedAt: null, changeStatus: "NONE" },
              { confirmedAt: null, changeStatus: "DECLINED" },
            ],
            _count: { songs: 3 },
          },
        },
      ]),
    };

    const service = createAgendaService({ repository });

    await expect(
      service.listScheduleConflicts(makeActor(ROLES.VOLUNTEER, "vol-1")),
    ).rejects.toMatchObject({ statusCode: 403 });

    const managerList = await service.listScheduleConflicts(
      makeActor(ROLES.SCHEDULER_MANAGER, "sched-1", ["dept-1"]),
    );
    expect(repository.listPendingScheduleConflicts).toHaveBeenLastCalledWith({
      departmentIds: ["dept-1"],
    });
    expect(managerList).toHaveLength(1);
    expect(managerList[0].manualSchedule).toMatchObject({
      assignedCount: 2,
      confirmedCount: 1,
      songsCount: 3,
    });

    await service.listScheduleConflicts(
      makeActor(ROLES.ADMINISTRATOR, "admin-1", []),
    );
    expect(repository.listPendingScheduleConflicts).toHaveBeenLastCalledWith({
      departmentIds: null,
    });
  });

  test("resolveScheduleConflicts resolve em lote MERGE e KEEP_BOTH sem notificar membros e ignora itens já resolvidos", async () => {
    const conflicts = new Map([
      [
        "c-merge",
        {
          id: "c-merge",
          departmentId: "dept-1",
          status: "PENDING",
          agendaScheduleId: "ag-1",
          manualScheduleId: "mn-1",
        },
      ],
      [
        "c-keep",
        {
          id: "c-keep",
          departmentId: "dept-1",
          status: "PENDING",
          agendaScheduleId: "ag-2",
          manualScheduleId: "mn-2",
        },
      ],
      [
        "c-done",
        {
          id: "c-done",
          departmentId: "dept-1",
          status: "KEPT_BOTH",
          agendaScheduleId: "ag-3",
          manualScheduleId: "mn-3",
        },
      ],
      [
        "c-other-dept",
        {
          id: "c-other-dept",
          departmentId: "dept-2",
          status: "PENDING",
          agendaScheduleId: "ag-4",
          manualScheduleId: "mn-4",
        },
      ],
    ]);

    const repository = {
      findScheduleConflictById: jest.fn(async (id) => conflicts.get(id) ?? null),
      mergeScheduleConflict: jest.fn(async (conflict) => {
        conflicts.delete(conflict.id);
        return true;
      }),
      keepBothScheduleConflict: jest.fn(async (id) => {
        const current = conflicts.get(id);
        current.status = "KEPT_BOTH";
        return true;
      }),
      listPendingScheduleConflicts: jest.fn(async () =>
        [...conflicts.values()].filter(
          (c) => c.status === "PENDING" && c.departmentId === "dept-1",
        ),
      ),
    };
    const notifier = {
      send: jest.fn(async () => []),
      to: jest.fn(async () => []),
      safely: async (task) => task(),
    };

    const service = createAgendaService({ repository, notifier });
    const manager = makeActor(ROLES.DEPARTMENT_MANAGER, "mgr-1", ["dept-1"]);

    await expect(
      service.resolveScheduleConflicts(manager, {
        resolutions: [{ conflictId: "c-other-dept", action: "MERGE" }],
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    const result = await service.resolveScheduleConflicts(manager, {
      resolutions: [
        { conflictId: "c-merge", action: "MERGE" },
        { conflictId: "c-keep", action: "KEEP_BOTH" },
        { conflictId: "c-done", action: "MERGE" },
      ],
    });

    expect(result).toEqual({ merged: 1, keptBoth: 1, remaining: 0 });
    expect(repository.mergeScheduleConflict).toHaveBeenCalledTimes(1);
    expect(repository.keepBothScheduleConflict).toHaveBeenCalledTimes(1);
    expect(repository.keepBothScheduleConflict).toHaveBeenCalledWith(
      "c-keep",
      "mgr-1",
    );
    expect(notifier.send).not.toHaveBeenCalled();
    expect(notifier.to).not.toHaveBeenCalled();
  });

  test("listScheduleConflicts agrega voluntários, confirmações, músicas e subescalas de eventos multi-dia", async () => {
    const start = new Date("2027-02-12T22:00:00.000Z");
    const end = new Date("2027-02-14T23:00:00.000Z");
    const repository = {
      listPendingScheduleConflicts: jest.fn(async () => [
        {
          id: "conf-multi",
          departmentId: "dept-1",
          createdAt: start,
          agendaSchedule: {
            id: "s-ag-multi",
            name: "Congresso 2027",
            description: "Descrição da Agenda",
            scheduleAt: start,
            endsAt: end,
            isMultiDay: false,
            published: false,
            agendaEventId: "ev-multi",
            agendaSlot: "19:00",
            selfSignup: false,
            volunteersNeeded: null,
            department: { id: "dept-1", name: "Louvor", hasSongs: true },
            credentials: [],
            _count: { songs: 0 },
            subSchedules: [],
          },
          manualSchedule: {
            id: "s-mn-multi",
            name: "Congresso Manual",
            description: "Descrição Manual",
            scheduleAt: start,
            endsAt: end,
            isMultiDay: true,
            published: true,
            agendaEventId: null,
            agendaSlot: null,
            selfSignup: false,
            volunteersNeeded: null,
            department: { id: "dept-1", name: "Louvor", hasSongs: true },
            credentials: [],
            _count: { songs: 1 },
            subSchedules: [
              {
                id: "sub-1",
                published: true,
                credentials: [
                  { confirmedAt: start, changeStatus: "NONE" },
                  { confirmedAt: null, changeStatus: "NONE" },
                ],
                _count: { songs: 2 },
              },
              {
                id: "sub-2",
                published: false,
                credentials: [
                  { confirmedAt: start, changeStatus: "NONE" },
                  { confirmedAt: null, changeStatus: "DECLINED" },
                ],
                _count: { songs: 1 },
              },
            ],
          },
        },
      ]),
    };

    const service = createAgendaService({ repository });
    const list = await service.listScheduleConflicts(
      makeActor(ROLES.DEPARTMENT_MANAGER, "mgr-1", ["dept-1"]),
    );

    expect(list[0].manualSchedule).toMatchObject({
      isMultiDay: true,
      subSchedulesCount: 2,
      assignedCount: 3,
      confirmedCount: 2,
      songsCount: 4,
    });
  });

  test("mergeScheduleConflict preserva nome, descrição e horário da Agenda e transfere subescalas, voluntários e músicas", async () => {
    const agendaStart = slotInstant("2027-02-12", "19:00");
    const agendaEnd = slotInstant("2027-02-14", "21:00");
    const sub1Start = slotInstant("2027-02-12", "19:30");
    const sub2Start = slotInstant("2027-02-13", "18:00");

    const agendaSchedule = {
      id: "ag-parent",
      name: "Congresso Oficial Agenda",
      description: "Descrição Oficial da Agenda",
      scheduleAt: agendaStart,
      endsAt: agendaEnd,
      isMultiDay: false,
      published: false,
      agendaEventId: "ev-multi",
      recurringEventId: null,
      selfSignup: false,
      volunteersNeeded: null,
      requireCheckInQr: true,
      attendanceNoticeSentAt: null,
      credentials: [],
      songs: [],
      subSchedules: [],
    };
    const manualSchedule = {
      id: "mn-parent",
      name: "Congresso Criado Manual",
      description: "Descrição Antiga Manual",
      scheduleAt: slotInstant("2027-02-12", "18:30"),
      endsAt: slotInstant("2027-02-14", "20:00"),
      isMultiDay: true,
      published: true,
      agendaEventId: null,
      recurringEventId: "rec-1",
      selfSignup: false,
      volunteersNeeded: null,
      requireCheckInQr: false,
      attendanceNoticeSentAt: null,
      credentials: [
        {
          id: "cs-parent-1",
          credentialId: "vol-1",
          confirmedAt: agendaStart,
          checkedInAt: null,
          changeStatus: "NONE",
          credentialChangeId: null,
          reminderSentAt: null,
          checkInReminderSentAt: null,
        },
      ],
      songs: [{ id: "song-parent-1", position: 0 }],
      subSchedules: [
        {
          id: "mn-sub-1",
          scheduleAt: sub1Start,
          endsAt: slotInstant("2027-02-13", "03:00"),
          published: true,
          credentials: [],
          songs: [],
        },
        {
          id: "mn-sub-2",
          scheduleAt: sub2Start,
          endsAt: agendaEnd,
          published: false,
          credentials: [],
          songs: [],
        },
      ],
    };

    const callOrder = [];
    const tx = {
      schedule: {
        findUnique: jest.fn(async ({ where }) =>
          where.id === "ag-parent" ? agendaSchedule : manualSchedule,
        ),
        findMany: jest.fn(async () => [
          {
            id: "mn-sub-1",
            scheduleAt: sub1Start,
            endsAt: slotInstant("2027-02-13", "03:00"),
          },
          { id: "mn-sub-2", scheduleAt: sub2Start, endsAt: agendaEnd },
        ]),
        update: jest.fn(async (args) => {
          callOrder.push({ op: "schedule.update", args });
          return args;
        }),
        delete: jest.fn(async (args) => {
          callOrder.push({ op: "schedule.delete", args });
          return args;
        }),
      },
      credentialSchedule: {
        updateMany: jest.fn(async () => ({ count: 1 })),
        update: jest.fn(async () => ({})),
      },
      scheduleSong: {
        updateMany: jest.fn(async () => ({ count: 1 })),
        update: jest.fn(async () => ({})),
      },
      notification: {
        updateMany: jest.fn(async () => ({ count: 0 })),
        deleteMany: jest.fn(async () => ({ count: 1 })),
      },
    };

    const txSpy = jest
      .spyOn(prisma, "$transaction")
      .mockImplementation(async (callback) => callback(tx));

    try {
      const merged = await agendaRepository.mergeScheduleConflict({
        agendaScheduleId: "ag-parent",
        manualScheduleId: "mn-parent",
      });
      expect(merged).toBe(true);
    } finally {
      txSpy.mockRestore();
    }

    expect(tx.credentialSchedule.updateMany).toHaveBeenCalledWith({
      where: { scheduleId: "mn-parent" },
      data: { scheduleId: "ag-parent" },
    });
    expect(tx.scheduleSong.updateMany).toHaveBeenCalledWith({
      where: { scheduleId: "mn-parent" },
      data: { scheduleId: "ag-parent" },
    });

    const reparentCalls = callOrder.filter(
      (entry) =>
        entry.op === "schedule.update" &&
        entry.args.data.parentScheduleId === "ag-parent",
    );
    expect(reparentCalls.map((entry) => entry.args.where.id)).toEqual([
      "mn-sub-1",
      "mn-sub-2",
    ]);
    for (const call of reparentCalls) {
      expect(call.args.data).toEqual({
        parentScheduleId: "ag-parent",
        agendaEventId: "ev-multi",
        agendaSlot: null,
        name: "Congresso Oficial Agenda",
      });
    }

    const deleteIndex = callOrder.findIndex(
      (entry) =>
        entry.op === "schedule.delete" && entry.args.where.id === "mn-parent",
    );
    const lastReparentIndex = callOrder.findLastIndex(
      (entry) =>
        entry.op === "schedule.update" &&
        entry.args.data.parentScheduleId === "ag-parent",
    );
    expect(lastReparentIndex).toBeLessThan(deleteIndex);

    const parentUpdate = callOrder.find(
      (entry) =>
        entry.op === "schedule.update" && entry.args.where.id === "ag-parent",
    );
    expect(parentUpdate.args.data).toMatchObject({
      published: true,
      isMultiDay: true,
      selfSignup: false,
      volunteersNeeded: null,
      requireCheckInQr: false,
    });
    expect(parentUpdate.args.data).not.toHaveProperty("name");
    expect(parentUpdate.args.data).not.toHaveProperty("description");
    expect(parentUpdate.args.data).not.toHaveProperty("scheduleAt");
    expect(parentUpdate.args.data).not.toHaveProperty("endsAt");
    expect(parentUpdate.args.data).not.toHaveProperty("recurringEventId");
  });
});
