import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

const { ROLES } = require("../../../shared/auth/roles.js");
const { scheduleAtForSlot, slotInstant } = require("../../../shared/time/agendaSlots.js");
const { localDateOf } = require("../../../shared/time/zonedTime.js");
const { scheduleAgendaEvents } = require("../agenda.jobs.js");
const { createAgendaService } = require("../agenda.service.js");
const { createBody, updateBody } = require("../agenda.validation.js");
const { createSchedulesService } = require("../../schedules/schedules.service.js");

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const makeActor = (role, id, departmentIds = ["dept-1"]) => ({
  id,
  name: id,
  username: id,
  role,
  status: "ACTIVE",
  departmentIds,
});

describe("agenda lead time and schedule date lock", () => {
  test("scheduleAtForSlot starts the schedule the given minutes before the event", () => {
    const exact = scheduleAtForSlot("2026-12-10", "19:30");
    const withoutLead = scheduleAtForSlot("2026-12-10", "19:30", {
      leadMinutes: 0,
    });
    const withLead = scheduleAtForSlot("2026-12-10", "19:30", {
      leadMinutes: 45,
    });

    expect(exact.getTime()).toBe(slotInstant("2026-12-10", "19:30").getTime());
    expect(withoutLead.getTime()).toBe(exact.getTime());
    expect(withLead.getTime()).toBe(exact.getTime() - 45 * 60 * 1000);
  });

  test("agenda validation accepts a lead time per ministry and rejects invalid minutes", () => {
    const ministry = "0197a5d2-1111-7000-8000-000000000001";
    const createdDefault = createBody.parse({
      name: "Culto Especial",
      date: "2026-12-20",
      startTime: "19:00",
      endTime: "21:00",
    });
    expect(createdDefault.leadMinutesByDepartment).toEqual({});

    const created = createBody.parse({
      name: "Culto Especial",
      date: "2026-12-20",
      startTime: "19:00",
      endTime: "21:00",
      departmentIds: [ministry],
      leadMinutesByDepartment: { [ministry]: 30 },
    });
    expect(created.leadMinutesByDepartment).toEqual({ [ministry]: 30 });

    expect(updateBody.safeParse({ leadMinutesByDepartment: { [ministry]: -5 } }).success).toBe(false);
    expect(updateBody.safeParse({ leadMinutesByDepartment: { [ministry]: 12.5 } }).success).toBe(false);
  });

  test("scheduleAgendaEvents starts each ministry schedule with its own lead time", async () => {
    const dateTwoDaysAhead = localDateOf(new Date(Date.now() + 2 * ONE_DAY_MS));
    const dateThreeDaysAhead = localDateOf(new Date(Date.now() + 3 * ONE_DAY_MS));

    const createdSchedules = [];
    const repository = {
      listSchedulingCandidates: jest.fn(async () => [
        {
          departmentId: "dept-1",
          syncedSlots: [],
          leadMinutes: 0,
          agendaEvent: {
            id: "agenda-exact",
            name: "Reunião Sem Antecedência",
            description: null,
            startsAt: slotInstant(dateTwoDaysAhead, "19:00"),
            endsAt: slotInstant(dateTwoDaysAhead, "21:00"),
            times: ["19:00"],
          },
        },
        {
          departmentId: "dept-2",
          syncedSlots: [],
          leadMinutes: 45,
          agendaEvent: {
            id: "agenda-advance",
            name: "Culto Com Antecedência",
            description: "Chegar cedo",
            startsAt: slotInstant(dateThreeDaysAhead, "20:00"),
            endsAt: slotInstant(dateThreeDaysAhead, "22:00"),
            times: ["20:00"],
          },
        },
      ]),
      createSchedules: jest.fn(async (schedules) => {
        createdSchedules.push(...schedules);
        return schedules.length;
      }),
    };

    const count = await scheduleAgendaEvents({ repository });
    expect(count).toBe(2);
    expect(createdSchedules).toHaveLength(2);

    const exactSchedule = createdSchedules.find((s) => s.agendaEventId === "agenda-exact");
    const advancedSchedule = createdSchedules.find((s) => s.agendaEventId === "agenda-advance");

    expect(exactSchedule.scheduleAt.getTime()).toBe(slotInstant(dateTwoDaysAhead, "19:00").getTime());
    expect(exactSchedule.endsAt.getTime()).toBe(slotInstant(dateTwoDaysAhead, "21:00").getTime());
    expect(advancedSchedule.scheduleAt.getTime()).toBe(
      slotInstant(dateThreeDaysAhead, "20:00").getTime() - 45 * 60 * 1000,
    );
    expect(advancedSchedule.endsAt.getTime()).toBe(slotInstant(dateThreeDaysAhead, "22:00").getTime());
  });

  test("agendaService.update moves an untouched schedule when its ministry lead time changes and keeps that lead on reschedule", async () => {
    const gm = makeActor(ROLES.GENERAL_MANAGER, "gm-1", ["dept-1"]);
    const baseDate = localDateOf(new Date(Date.now() + 3 * ONE_DAY_MS));
    const movedDate = localDateOf(new Date(Date.now() + 4 * ONE_DAY_MS));

    let eventState = {
      id: "agenda-1",
      name: "Conferência",
      description: null,
      location: "Templo",
      startsAt: slotInstant(baseDate, "19:00"),
      endsAt: slotInstant(baseDate, "21:00"),
      times: ["19:00"],
      published: true,
      createdBy: { id: "gm-1", name: "gm-1" },
      departments: [{ id: "dept-1", name: "Mídia", syncedSlots: ["19:00"], leadMinutes: 0 }],
      schedules: [
        {
          id: "sched-auto",
          name: "Conferência",
          scheduleAt: slotInstant(baseDate, "19:00"), // untouched exact time
          endsAt: slotInstant(baseDate, "21:00"),
          isMultiDay: false,
          parentScheduleId: null,
          agendaSlot: "19:00",
          published: true,
          department: { id: "dept-1", name: "Mídia" },
          assigneeIds: ["vol-1"],
        },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const repository = {
      findById: jest.fn(async () => eventState),
      countExistingDepartments: jest.fn(async () => 0),
      listSchedulingCandidates: jest.fn(async () => []),
      createSchedules: jest.fn(async () => 0),
      update: jest.fn(async (_id, payload) => {
        eventState = {
          ...eventState,
          ...payload.data,
          departments: eventState.departments.map((department) => ({
            ...department,
            leadMinutes: payload.leadMinutesByDepartment[department.id] ?? department.leadMinutes,
          })),
          schedules: eventState.schedules.map((s) => {
            const move = payload.moves.find((m) => m.id === s.id);
            if (move) {
              return {
                ...s,
                scheduleAt: move.scheduleAt,
                endsAt: move.endsAt,
                published: false,
              };
            }
            const timeUpdate = payload.scheduleTimeUpdates.find((u) => u.id === s.id);
            if (timeUpdate)
              return {
                ...s,
                scheduleAt: timeUpdate.scheduleAt,
                endsAt: timeUpdate.endsAt,
              };
            return s;
          }),
        };
      }),
    };

    const notifier = {
      to: jest.fn(async () => {}),
      send: jest.fn(async () => {}),
    };
    const schedules = {
      resetAfterReschedule: jest.fn(async () => {}),
      findOverlappingAssignments: async () => [],
      findById: async (scheduleId) => {
        const schedule = eventState.schedules.find((each) => each.id === scheduleId);
        return {
          ...schedule,
          assignments: schedule.assigneeIds.map((id) => ({
            changeStatus: "NONE",
            credential: { id, name: id },
          })),
        };
      },
    };
    const service = createAgendaService({ repository, notifier, schedules });

    const afterLeadChange = await service.update(gm, "agenda-1", {
      leadMinutesByDepartment: { "dept-1": 60 },
    });
    expect(afterLeadChange.departments[0].leadMinutes).toBe(60);

    const firstCallPayload = repository.update.mock.calls[0][1];
    expect(firstCallPayload.moves).toEqual([]);
    expect(firstCallPayload.scheduleTimeUpdates).toEqual([
      {
        id: "sched-auto",
        scheduleAt: new Date(slotInstant(baseDate, "19:00").getTime() - 60 * 60 * 1000),
        endsAt: slotInstant(baseDate, "21:00"),
        isMultiDay: false,
        agendaSlot: "19:00",
      },
    ]);
    expect(schedules.resetAfterReschedule).toHaveBeenCalledWith("sched-auto");
    expect(notifier.to).toHaveBeenCalledWith(["vol-1"], expect.objectContaining({ type: "SCHEDULE_CHANGED" }), {
      except: "gm-1",
    });

    await service.update(gm, "agenda-1", {
      date: movedDate,
      endDate: movedDate,
    });
    const secondCallPayload = repository.update.mock.calls[1][1];
    expect(secondCallPayload.moves).toEqual([
      {
        id: "sched-auto",
        scheduleAt: new Date(slotInstant(movedDate, "19:00").getTime() - 60 * 60 * 1000),
        endsAt: slotInstant(movedDate, "21:00"),
        isMultiDay: false,
        agendaSlot: "19:00",
      },
    ]);
  });

  test("schedulesService.update blocks date changes for agenda-linked schedules while allowing time changes on the same date", async () => {
    const scheduler = makeActor(ROLES.SCHEDULER_MANAGER, "sched-mgr-1", ["dept-1"]);
    const generalManager = makeActor(ROLES.GENERAL_MANAGER, "gm-1", ["dept-1"]);
    const baseDate = localDateOf(new Date(Date.now() + 3 * ONE_DAY_MS));
    const differentDate = localDateOf(new Date(Date.now() + 4 * ONE_DAY_MS));

    let agendaSchedule = {
      id: "sched-agenda",
      name: "Evento da Agenda",
      description: null,
      scheduleAt: slotInstant(baseDate, "19:00"),
      endsAt: slotInstant(baseDate, "21:00"),
      isMultiDay: false,
      parentScheduleId: null,
      published: false,
      selfSignup: false,
      volunteersNeeded: null,
      recurringEventId: null,
      agendaEventId: "agenda-1",
      agendaSlot: "19:00",
      department: { id: "dept-1", name: "Mídia", hasSongs: false },
      assignments: [],
    };

    let regularSchedule = {
      id: "sched-regular",
      name: "Escala Normal",
      description: null,
      scheduleAt: slotInstant(baseDate, "19:00"),
      endsAt: slotInstant(baseDate, "21:00"),
      isMultiDay: false,
      parentScheduleId: null,
      published: false,
      selfSignup: false,
      volunteersNeeded: null,
      recurringEventId: null,
      agendaEventId: null,
      agendaSlot: null,
      department: { id: "dept-1", name: "Mídia", hasSongs: false },
      assignments: [],
    };

    const repository = {
      findById: jest.fn(async (id) => (id === "sched-agenda" ? agendaSchedule : regularSchedule)),
      update: jest.fn(async (id, changes) => {
        if (id === "sched-agenda") {
          agendaSchedule = { ...agendaSchedule, ...changes };
          return agendaSchedule;
        }
        regularSchedule = { ...regularSchedule, ...changes };
        return regularSchedule;
      }),
      resetAfterReschedule: jest.fn(async () => {}),
    };

    const service = createSchedulesService({
      repository,
      departments: {},
      notifier: {
        to: jest.fn(async () => {}),
        safely: jest.fn(async () => {}),
      },
      recipients: { membersOf: jest.fn(async () => []) },
    });

    // Attempting to change date on an agenda-linked schedule must fail with 403 even for GENERAL_MANAGER
    await expect(
      service.update(generalManager, "sched-agenda", {
        scheduleAt: slotInstant(differentDate, "19:00"),
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
    });

    // Changing only time on the same local date succeeds for SCHEDULER_MANAGER
    const sameDayNewTime = slotInstant(baseDate, "17:30");
    const updatedAgendaSchedule = await service.update(scheduler, "sched-agenda", {
      scheduleAt: sameDayNewTime,
    });
    expect(updatedAgendaSchedule.scheduleAt.getTime()).toBe(sameDayNewTime.getTime());

    // Changing date on a regular (non-agenda) schedule continues to succeed
    const updatedRegular = await service.update(scheduler, "sched-regular", {
      scheduleAt: slotInstant(differentDate, "19:00"),
      endsAt: slotInstant(differentDate, "21:00"),
    });
    expect(localDateOf(updatedRegular.scheduleAt)).toBe(differentDate);
  });

  test("agendaService expõe liturgyLive em eventos da agenda e lista programações avulsas ao vivo", async () => {
    const baseDate = localDateOf(new Date(Date.now() + 2 * ONE_DAY_MS));
    const startsAt = slotInstant(baseDate, "19:00");
    const endsAt = slotInstant(baseDate, "21:00");
    const now = new Date();

    const repository = {
      list: jest.fn(async () => [
        {
          id: "ev-live",
          name: "Culto ao Vivo",
          description: null,
          location: null,
          startsAt,
          endsAt,
          times: ["19:00"],
          published: true,
          liturgy: { id: "lit-1", timerStatus: "PAUSED" },
          createdBy: null,
          departments: [],
          schedules: [],
          createdAt: now,
          updatedAt: now,
        },
        {
          id: "ev-idle",
          name: "Culto Normal",
          description: null,
          location: null,
          startsAt,
          endsAt,
          times: ["19:00"],
          published: true,
          liturgy: { id: "lit-2", timerStatus: "IDLE" },
          createdBy: null,
          departments: [],
          schedules: [],
          createdAt: now,
          updatedAt: now,
        },
      ]),
      listLiveStandaloneLiturgies: jest.fn(async () => [
        {
          id: "lit-standalone",
          name: "Vigília Especial",
          startsAt,
          endsAt,
          timerStatus: "RUNNING",
          createdAt: now,
          updatedAt: now,
        },
      ]),
    };

    const service = createAgendaService({ repository });
    const viewer = makeActor(ROLES.VOLUNTEER, "vol-1");

    const listed = await service.list(viewer);
    expect(listed.find((e) => e.id === "ev-live").liturgyLive).toBe(true);
    expect(listed.find((e) => e.id === "ev-idle").liturgyLive).toBe(false);

    const standalone = await service.listLiveStandalonePrograms();
    expect(standalone).toHaveLength(1);
    expect(standalone[0]).toMatchObject({
      id: "lit-standalone",
      name: "Vigília Especial",
      liturgyLive: true,
      isStandaloneLiturgy: true,
    });
  });

  test("scheduleAgendaEvents passes agendaEventId only when provided", async () => {
    const repository = {
      listSchedulingCandidates: jest.fn(async () => []),
      createSchedules: jest.fn(async () => 0),
    };

    await scheduleAgendaEvents({ repository });
    expect(repository.listSchedulingCandidates).toHaveBeenLastCalledWith(
      expect.not.objectContaining({ agendaEventId: expect.anything() }),
    );

    await scheduleAgendaEvents({ repository, agendaEventId: "agenda-42" });
    expect(repository.listSchedulingCandidates).toHaveBeenLastCalledWith(
      expect.objectContaining({ agendaEventId: "agenda-42" }),
    );
  });

  test("agendaService.create and update scope scheduleAgendaEvents to the event and skip drafts", async () => {
    const futureDate = localDateOf(new Date(Date.now() + 5 * ONE_DAY_MS));
    const startsAt = slotInstant(futureDate, "19:00");
    const endsAt = slotInstant(futureDate, "21:00");

    let eventState = null;
    const repository = {
      create: jest.fn(async (payload) => {
        eventState = {
          id: "ev-1",
          name: payload.name,
          description: payload.description ?? null,
          location: payload.location ?? null,
          startsAt: payload.startsAt,
          endsAt: payload.endsAt,
          times: payload.times,
          published: Boolean(payload.published),
          createdBy: { id: "admin-1", name: "admin-1" },
          departments: payload.departmentIds.map((id) => ({
            id,
            name: id,
            syncedSlots: [],
            leadMinutes: payload.leadMinutesByDepartment[id] ?? 0,
          })),
          schedules: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        return eventState.id;
      }),
      findById: jest.fn(async () => eventState),
      update: jest.fn(async (_id, payload) => {
        eventState = { ...eventState, ...payload.data };
      }),
      countExistingDepartments: jest.fn(async (ids) => ids.length),
      listSchedulingCandidates: jest.fn(async () => []),
      createSchedules: jest.fn(async () => 0),
    };
    const notifier = {
      send: jest.fn(async () => {}),
      to: jest.fn(async () => {}),
      safely: async (fn) => fn(),
    };
    const recipients = {
      scheduleManagersOf: async () => [],
    };

    const service = createAgendaService({ repository, notifier, recipients });
    const admin = makeActor(ROLES.ADMINISTRATOR, "admin-1", []);

    await service.create(admin, {
      name: "Culto Rascunho",
      date: futureDate,
      startTime: "19:00",
      endTime: "21:00",
      published: false,
      departmentIds: ["dept-1"],
    });
    expect(repository.listSchedulingCandidates).not.toHaveBeenCalled();

    await service.update(admin, "ev-1", { name: "Culto Rascunho Editado" });
    expect(repository.listSchedulingCandidates).not.toHaveBeenCalled();

    await service.update(admin, "ev-1", { published: true });
    expect(repository.listSchedulingCandidates).toHaveBeenCalledTimes(1);
    expect(repository.listSchedulingCandidates).toHaveBeenLastCalledWith(
      expect.objectContaining({ agendaEventId: "ev-1" }),
    );

    repository.listSchedulingCandidates.mockClear();
    await service.create(admin, {
      name: "Culto Publicado",
      date: futureDate,
      startTime: "19:00",
      endTime: "21:00",
      published: true,
      departmentIds: ["dept-1"],
    });
    expect(repository.listSchedulingCandidates).toHaveBeenCalledTimes(1);
    expect(repository.listSchedulingCandidates).toHaveBeenLastCalledWith(
      expect.objectContaining({ agendaEventId: "ev-1" }),
    );

    repository.listSchedulingCandidates.mockClear();
    repository.registerScheduleConflicts = jest.fn(async () => []);
    await service.update(admin, "ev-1", { name: "Outro nome", description: "Nova descrição", location: "Anexo" });
    expect(repository.listSchedulingCandidates).not.toHaveBeenCalled();
    expect(repository.registerScheduleConflicts).not.toHaveBeenCalled();

    await service.update(admin, "ev-1", { departmentIds: ["dept-1", "dept-2"] });
    expect(repository.registerScheduleConflicts).toHaveBeenLastCalledWith(
      expect.objectContaining({ agendaEventIds: ["ev-1"], departmentIds: ["dept-2"] }),
    );

    await service.update(admin, "ev-1", { endTime: "21:30" });
    expect(repository.registerScheduleConflicts).toHaveBeenLastCalledWith(
      expect.objectContaining({ departmentIds: ["dept-1"] }),
    );

    expect(startsAt < endsAt).toBe(true);
  });
});
