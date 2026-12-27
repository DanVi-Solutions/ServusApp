import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

jest.mock("jose", () => ({
  SignJWT: class MockSignJWT {
    setProtectedHeader() {
      return this;
    }
    setSubject() {
      return this;
    }
    setIssuedAt() {
      return this;
    }
    setExpirationTime() {
      return this;
    }
    async sign() {
      return "mock-jwt";
    }
  },
  jwtVerify: async () => ({ payload: {} }),
}));

const { ROLES } = require("../../../shared/auth/roles.js");
const { slotInstant } = require("../../../shared/time/agendaSlots.js");
const { toZoned, weekdayAndPeriodOf } = require("../../../shared/time/zonedTime.js");
const { createUnavailabilitiesService } = require("../../unavailabilities/unavailabilities.service.js");
const { createSchedulesService } = require("../schedules.service.js");
const { overlaps } = require("../schedules.overlap.js");
const { autoAssignBody, listQuery } = require("../schedules.validation.js");

const makeActor = (role, id, departmentIds = ["dept-1"], extra = {}) => ({
  id,
  name: id,
  username: id,
  role,
  status: "ACTIVE",
  departmentIds,
  worshipService: extra.worshipService ?? null,
  availabilities: extra.availabilities ?? [],
  unavailabilities: extra.unavailabilities ?? [],
});

const allAvailableWeek = (availabilities = [{ weekday: "SUNDAY", morning: true, afternoon: true, night: true }]) =>
  availabilities;

function nextWeekdayIso(targetDayOfWeek = 7) {
  const tomorrow = toZoned(new Date(Date.now() + 24 * 60 * 60 * 1000)).toPlainDate();
  const offset = (targetDayOfWeek - tomorrow.dayOfWeek + 7) % 7;
  return tomorrow.add({ days: offset }).toString();
}

function setupSchedulesFixture({ membersList, schedulesList }) {
  const members = new Map(membersList.map((m) => [m.id, m]));
  const schedules = new Map(schedulesList.map((s) => [s.id, { ...s, assignments: [...(s.assignments || [])] }]));

  const filterAvailabilityAt = (excludeRoles = [], at, weekday, statuses) =>
    [...members.values()]
      .filter(
        (member) =>
          (statuses ? statuses.includes(member.status) : member.status !== "INACTIVE") &&
          !excludeRoles.includes(member.role),
      )
      .map((member) => ({
        id: member.id,
        name: member.name,
        username: member.username,
        role: member.role,
        worshipService: member.worshipService ?? null,
        availabilities: member.availabilities.filter((day) => day.weekday === weekday),
        unavailabilities: member.unavailabilities
          .filter((item) => item.startAt <= at && item.endAt > at)
          .map((item) => ({ id: item.id })),
      }));

  const repository = {
    async findById(id) {
      const s = schedules.get(id);
      return s ? { ...s, assignedCount: s.assignments.length } : null;
    },
    async findManyByIds(ids) {
      return ids
        .map((id) => schedules.get(id))
        .filter(Boolean)
        .map((s) => ({ ...s, assignedCount: s.assignments.length }));
    },
    async findMember(departmentId, credentialId) {
      const m = members.get(credentialId);
      if (!m || !m.departmentIds.includes(departmentId)) return null;
      return { id: m.id, status: m.status, role: m.role };
    },
    async addAssignment(scheduleId, credentialId) {
      const s = schedules.get(scheduleId);
      const m = members.get(credentialId);
      s.assignments.push({
        id: `asg-${scheduleId}-${credentialId}`,
        changeStatus: "NONE",
        credential: {
          id: m.id,
          name: m.name,
          username: m.username,
          role: m.role,
        },
      });
    },
    async addAssignments(assignments) {
      for (const { scheduleId, credentialId } of assignments) {
        const s = schedules.get(scheduleId);
        const m = members.get(credentialId);
        if (!s.assignments.some((a) => a.credential.id === credentialId)) {
          s.assignments.push({
            id: `asg-${scheduleId}-${credentialId}`,
            changeStatus: "NONE",
            credential: {
              id: m.id,
              name: m.name,
              username: m.username,
              role: m.role,
            },
          });
        }
      }
      return assignments.length;
    },
    async membersWithAvailabilityAt(_departmentId, { at, weekday, excludeRoles = [], statuses }) {
      return filterAvailabilityAt(excludeRoles, at, weekday, statuses);
    },
    async update(id, changes) {
      const s = schedules.get(id);
      Object.assign(s, changes);
      return {
        ...s,
        assignments: [...s.assignments],
        assignedCount: s.assignments.length,
      };
    },
    async resetAfterReschedule() {},
    async removeAssignment(scheduleId, credentialId) {
      const s = schedules.get(scheduleId);
      const before = s.assignments.length;
      s.assignments = s.assignments.filter((a) => a.credential.id !== credentialId);
      return s.assignments.length < before;
    },
    async findOwnAssignment(id, credentialId) {
      for (const s of schedules.values()) {
        const found = s.assignments.find((a) => a.id === id && a.credential.id === credentialId);
        if (found && s.published)
          return {
            ...found,
            schedule: {
              id: s.id,
              scheduleAt: s.scheduleAt,
              department: s.department,
            },
          };
      }
      return null;
    },
    async schedulableMembersAt(_departmentId, { at, weekday, excludeRoles = [] }) {
      return filterAvailabilityAt(excludeRoles, at, weekday).filter((m) =>
        ["ACTIVE", "RECOVERING"].includes(members.get(m.id)?.status),
      );
    },
    async findAssignmentsOf(credentialIds, { from, to }) {
      const out = [];
      for (const s of schedules.values()) {
        if (s.scheduleAt < from || s.scheduleAt >= to) continue;
        for (const a of s.assignments) {
          if (credentialIds.includes(a.credential.id) && a.changeStatus !== "DECLINED") {
            out.push({
              credentialId: a.credential.id,
              schedule: { scheduleAt: s.scheduleAt },
            });
          }
        }
      }
      return out;
    },
    async findOverlappingAssignments(credentialIds, target, { exceptScheduleId } = {}) {
      const out = [];
      for (const s of schedules.values()) {
        if (s.id === exceptScheduleId || s.isMultiDay) continue;
        if (!overlaps(s, target)) continue;
        for (const a of s.assignments) {
          if (credentialIds.includes(a.credential.id) && a.changeStatus !== "DECLINED") {
            out.push({
              credentialId: a.credential.id,
              schedule: {
                id: s.id,
                name: s.name,
                scheduleAt: s.scheduleAt,
                endsAt: s.endsAt,
                department: s.department,
              },
            });
          }
        }
      }
      return out;
    },
    async countUpcomingAssignments(credentialIds, from) {
      const counts = new Map();
      for (const s of schedules.values()) {
        if (s.scheduleAt < from) continue;
        for (const a of s.assignments) {
          if (credentialIds.includes(a.credential.id)) {
            counts.set(a.credential.id, (counts.get(a.credential.id) ?? 0) + 1);
          }
        }
      }
      return counts;
    },
  };

  const departments = {
    async findById(id) {
      return id === "dept-1" ? { id: "dept-1", name: "Mídia" } : null;
    },
  };

  const notifier = {
    safely: async (fn) => fn(),
    to: jest.fn(async () => {}),
    send: jest.fn(async () => {}),
    discardAboutSchedule: jest.fn(async () => {}),
    discardForEveryone: jest.fn(async () => {}),
  };

  const recipients = {
    membersOf: async () => [],
    scheduleManagersOf: async () => [],
  };

  return {
    service: createSchedulesService({
      repository,
      departments,
      notifier,
      recipients,
    }),
    schedules,
    notifier,
  };
}

describe("GENERAL_MANAGER availability, auto-assign opt-in, and timed unavailabilities", () => {
  test("autoAssignBody defaults every leadership toggle to false and accepts opt-ins", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const parsedDefault = autoAssignBody.parse({
      schedules: [{ scheduleId: id, volunteers: 2 }],
    });
    expect(parsedDefault).toMatchObject({
      includeGeneralManager: false,
      includeDepartmentManagers: false,
      includeSchedulerManagers: false,
    });

    const parsedOptIn = autoAssignBody.parse({
      schedules: [{ scheduleId: id, volunteers: 2 }],
      includeGeneralManager: true,
      includeDepartmentManagers: true,
      includeSchedulerManagers: true,
    });
    expect(parsedOptIn).toMatchObject({
      includeGeneralManager: true,
      includeDepartmentManagers: true,
      includeSchedulerManagers: true,
    });
  });

  test("GENERAL_MANAGER availability, unavailabilities, and worship service are evaluated instead of always-available", async () => {
    const sundayIso = nextWeekdayIso(7);
    const scheduleAtMorning = slotInstant(sundayIso, "10:30");
    const scheduleAtAfternoon = slotInstant(sundayIso, "15:00");
    const scheduleAtNight = slotInstant(sundayIso, "19:30");

    const gm = makeActor(ROLES.GENERAL_MANAGER, "gm-1", ["dept-1"], {
      worshipService: "SUNDAY_1030",
      availabilities: [{ weekday: "SUNDAY", morning: true, afternoon: true, night: false }],
      unavailabilities: [
        {
          id: "unav-afternoon",
          startAt: slotInstant(sundayIso, "14:00"),
          endAt: slotInstant(sundayIso, "17:00"),
        },
      ],
    });
    const gmOther = makeActor(ROLES.GENERAL_MANAGER, "gm-2", ["dept-1"], {
      availabilities: allAvailableWeek(),
    });
    const mgr = makeActor(ROLES.DEPARTMENT_MANAGER, "mgr-1", ["dept-1"], {
      availabilities: allAvailableWeek(),
    });

    const { service } = setupSchedulesFixture({
      membersList: [gm, gmOther, mgr],
      schedulesList: [
        {
          id: "sched-morning",
          name: "Culto Manhã",
          scheduleAt: scheduleAtMorning,
          published: false,
          selfSignup: false,
          volunteersNeeded: null,
          department: { id: "dept-1", name: "Mídia" },
        },
        {
          id: "sched-night",
          name: "Culto Noite",
          scheduleAt: scheduleAtNight,
          published: false,
          selfSignup: false,
          volunteersNeeded: null,
          department: { id: "dept-1", name: "Mídia" },
        },
      ],
    });

    // Self-evaluation respects worship conflict on morning
    const morningCandidates = await service.candidatesAt(gm, {
      departmentId: "dept-1",
      scheduleAt: scheduleAtMorning,
    });
    const gmMorning = morningCandidates.find((c) => c.credential.id === "gm-1");
    expect(gmMorning).toBeDefined();
    expect(gmMorning.hasWeeklyAvailability).toBe(true);
    expect(gmMorning.isUnavailable).toBe(false);
    expect(gmMorning.available).toBe(true);
    expect(gmMorning.worshipConflict).toBe(true);
    expect(gmMorning.worshipService).toBe("SUNDAY_1030");
    // Other GENERAL_MANAGER is not selectable
    expect(morningCandidates.some((c) => c.credential.id === "gm-2")).toBe(false);

    // Afternoon timed unavailability marks GM as unavailable
    const afternoonCandidates = await service.candidatesAt(gm, {
      departmentId: "dept-1",
      scheduleAt: scheduleAtAfternoon,
    });
    const gmAfternoon = afternoonCandidates.find((c) => c.credential.id === "gm-1");
    expect(gmAfternoon.hasWeeklyAvailability).toBe(true);
    expect(gmAfternoon.isUnavailable).toBe(true);
    expect(gmAfternoon.available).toBe(false);

    // Assigning GM manually produces real warnings (NO_WEEKLY_AVAILABILITY at night)
    const nightAssign = await service.assign(gm, "sched-night", "gm-1");
    expect(nightAssign.warnings).toContain("NO_WEEKLY_AVAILABILITY");

    // Morning assign includes WORSHIP_SERVICE warning
    const morningAssign = await service.assign(gm, "sched-morning", "gm-1");
    expect(morningAssign.warnings).toContain("WORSHIP_SERVICE");

    // DEPARTMENT_MANAGER still cannot see or assign GENERAL_MANAGER
    const mgrCandidates = await service.candidatesAt(mgr, {
      departmentId: "dept-1",
      scheduleAt: scheduleAtMorning,
    });
    expect(mgrCandidates.some((c) => c.credential.role === ROLES.GENERAL_MANAGER)).toBe(false);
    await expect(service.assign(mgr, "sched-morning", "gm-2")).rejects.toThrow(/líder geral/i);

    for (const role of [ROLES.ADMINISTRATOR, ROLES.DEVELOPER]) {
      const admin = makeActor(role, `${role}-1`, []);
      const adminCandidates = await service.candidatesAt(admin, {
        departmentId: "dept-1",
        scheduleAt: scheduleAtNight,
      });
      expect(adminCandidates.map((c) => c.credential.id)).toEqual(expect.arrayContaining(["gm-1", "gm-2"]));
    }

    const admin = makeActor(ROLES.ADMINISTRATOR, "adm-1", []);
    await expect(service.assign(admin, "sched-night", "gm-2")).resolves.toMatchObject({ warnings: [] });
  });

  function setupLeadershipFixture() {
    const sundayIso = nextWeekdayIso(7);
    const scheduleAt = slotInstant(sundayIso, "19:30");
    const available = { availabilities: allAvailableWeek() };
    const people = {
      gm1: makeActor(ROLES.GENERAL_MANAGER, "gm-1", ["dept-1"], available),
      gm2: makeActor(ROLES.GENERAL_MANAGER, "gm-2", ["dept-1"], available),
      mgr1: makeActor(ROLES.DEPARTMENT_MANAGER, "mgr-1", ["dept-1"], available),
      mgr2: makeActor(ROLES.DEPARTMENT_MANAGER, "mgr-2", ["dept-1"], available),
      sched: makeActor(ROLES.SCHEDULER_MANAGER, "sched-1", ["dept-1"], available),
      vol: makeActor(ROLES.VOLUNTEER, "vol-1", ["dept-1"], available),
    };
    const { service } = setupSchedulesFixture({
      membersList: Object.values(people),
      schedulesList: [
        {
          id: "s-1",
          name: "Culto Noite",
          scheduleAt,
          published: false,
          selfSignup: false,
          volunteersNeeded: null,
          department: { id: "dept-1", name: "Mídia" },
        },
      ],
    });

    const pickedBy = async (actor, inclusion = {}) => {
      const run = await service.autoAssign(actor, {
        schedules: [{ scheduleId: "s-1", volunteers: 10 }],
        dryRun: true,
        seed: 42,
        ...inclusion,
      });
      return run.schedules[0].assigned.map((pick) => pick.credential.id).sort();
    };

    return { people, pickedBy };
  }

  test("autoAssign picks only volunteers by default, whoever runs it", async () => {
    const { people, pickedBy } = setupLeadershipFixture();

    expect(await pickedBy(people.gm1)).toEqual(["vol-1"]);
    expect(await pickedBy(people.mgr1)).toEqual(["vol-1"]);
    expect(await pickedBy(people.sched)).toEqual(["vol-1"]);
  });

  test("autoAssign adds department managers and scheduler managers only when asked", async () => {
    const { people, pickedBy } = setupLeadershipFixture();

    expect(await pickedBy(people.mgr1, { includeDepartmentManagers: true })).toEqual(["mgr-1", "mgr-2", "vol-1"]);
    expect(await pickedBy(people.sched, { includeSchedulerManagers: true })).toEqual(["sched-1", "vol-1"]);
    expect(
      await pickedBy(people.gm1, {
        includeDepartmentManagers: true,
        includeSchedulerManagers: true,
      }),
    ).toEqual(["mgr-1", "mgr-2", "sched-1", "vol-1"]);
  });

  function setupTiedVolunteers(volunteerCount) {
    const manager = makeActor(ROLES.DEPARTMENT_MANAGER, "mgr-1", ["dept-1"]);
    const volunteers = Array.from({ length: volunteerCount }, (_, index) =>
      makeActor(ROLES.VOLUNTEER, `vol-${index + 1}`, ["dept-1"], {
        availabilities: allAvailableWeek(),
      }),
    );
    const { service } = setupSchedulesFixture({
      membersList: [manager, ...volunteers],
      schedulesList: [
        {
          id: "s-1",
          name: "Culto Noite",
          scheduleAt: slotInstant(nextWeekdayIso(7), "19:30"),
          published: false,
          selfSignup: false,
          volunteersNeeded: null,
          department: { id: "dept-1", name: "Mídia" },
        },
      ],
    });
    const run = (options) =>
      service.autoAssign(manager, {
        schedules: [{ scheduleId: "s-1", volunteers: 1 }],
        dryRun: true,
        ...options,
      });
    const pickOf = (result) => result.schedules[0].assigned[0].credential.id;
    return { run, pickOf };
  }

  test("confirming the distribution sends one notice per person, listing only published schedules", async () => {
    const manager = makeActor(ROLES.DEPARTMENT_MANAGER, "mgr-1", ["dept-1"]);
    const volunteer = makeActor(ROLES.VOLUNTEER, "vol-1", ["dept-1"], { availabilities: allAvailableWeek() });
    const sundayIso = nextWeekdayIso(7);
    const scheduleOf = (id, time, published) => ({
      id,
      name: id,
      scheduleAt: slotInstant(sundayIso, time),
      published,
      selfSignup: false,
      volunteersNeeded: null,
      department: { id: "dept-1", name: "Mídia" },
    });
    const { service, notifier } = setupSchedulesFixture({
      membersList: [manager, volunteer],
      schedulesList: [
        scheduleOf("manha", "08:00", true),
        scheduleOf("tarde", "14:00", false),
        scheduleOf("noite", "19:30", true),
      ],
    });

    await service.autoAssign(manager, {
      schedules: ["manha", "tarde", "noite"].map((scheduleId) => ({ scheduleId, volunteers: 1 })),
      dryRun: false,
    });

    const entries = notifier.send.mock.calls.flatMap(([sent]) => sent);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ credentialId: "vol-1", message: { scheduleIds: ["manha", "noite"] } });
  });

  test("redistributing always brings different people when another combination exists", async () => {
    const { run, pickOf } = setupTiedVolunteers(2);

    for (let seed = 0; seed < 20; seed += 1) {
      const previous = await run({ seed });
      const next = await run({ differentFromSeed: seed });
      const confirmed = await run({ seed: next.seed });

      expect(pickOf(next)).not.toBe(pickOf(previous));
      expect(pickOf(confirmed)).toBe(pickOf(next));
    }
  });

  test("redistributing repeats the seed when there is no other combination", async () => {
    const { run, pickOf } = setupTiedVolunteers(1);

    const next = await run({ differentFromSeed: 42 });

    expect(next.seed).toBe(42);
    expect(pickOf(next)).toBe("vol-1");
  });

  test("includeGeneralManager adds only the general manager running it and is ignored for anyone else", async () => {
    const { people, pickedBy } = setupLeadershipFixture();

    expect(await pickedBy(people.gm1, { includeGeneralManager: true })).toEqual(["gm-1", "vol-1"]);
    expect(
      await pickedBy(people.mgr1, {
        includeGeneralManager: true,
        includeDepartmentManagers: true,
        includeSchedulerManagers: true,
      }),
    ).toEqual(["mgr-1", "mgr-2", "sched-1", "vol-1"]);
  });

  test("timed unavailability filters schedules inside [startAt, endAt) and leaves same-day times outside the range available", async () => {
    const targetIso = nextWeekdayIso(6); // Saturday
    const at10 = slotInstant(targetIso, "10:00");
    const at14 = slotInstant(targetIso, "14:00");
    const at16 = slotInstant(targetIso, "16:00");
    const at18 = slotInstant(targetIso, "18:00");

    const { weekday } = weekdayAndPeriodOf(at10);
    const vol = makeActor(ROLES.VOLUNTEER, "vol-1", ["dept-1"], {
      availabilities: [{ weekday, morning: true, afternoon: true, night: true }],
      unavailabilities: [
        {
          id: "u-timed",
          startAt: slotInstant(targetIso, "14:00"),
          endAt: slotInstant(targetIso, "18:00"),
        },
      ],
    });
    const mgr = makeActor(ROLES.DEPARTMENT_MANAGER, "mgr-1", ["dept-1"]);

    const { service } = setupSchedulesFixture({
      membersList: [mgr, vol],
      schedulesList: [
        {
          id: "s-10",
          name: "Manhã 10h",
          scheduleAt: at10,
          published: false,
          selfSignup: false,
          volunteersNeeded: null,
          department: { id: "dept-1", name: "Mídia" },
        },
        {
          id: "s-14",
          name: "Tarde 14h",
          scheduleAt: at14,
          published: false,
          selfSignup: false,
          volunteersNeeded: null,
          department: { id: "dept-1", name: "Mídia" },
        },
        {
          id: "s-16",
          name: "Tarde 16h",
          scheduleAt: at16,
          published: false,
          selfSignup: false,
          volunteersNeeded: null,
          department: { id: "dept-1", name: "Mídia" },
        },
        {
          id: "s-18",
          name: "Noite 18h",
          scheduleAt: at18,
          published: false,
          selfSignup: false,
          volunteersNeeded: null,
          department: { id: "dept-1", name: "Mídia" },
        },
      ],
    });

    const autoResult = await service.autoAssign(mgr, {
      schedules: [
        { scheduleId: "s-10", volunteers: 1 },
        { scheduleId: "s-14", volunteers: 1 },
        { scheduleId: "s-16", volunteers: 1 },
        { scheduleId: "s-18", volunteers: 1 },
      ],
      dryRun: true,
      seed: 1,
    });

    const byId = Object.fromEntries(autoResult.schedules.map((s) => [s.schedule.id, s]));
    expect(byId["s-10"].assigned.map((a) => a.credential.id)).toEqual(["vol-1"]);
    expect(byId["s-14"].assigned).toEqual([]);
    expect(byId["s-16"].assigned).toEqual([]);
    expect(byId["s-18"].assigned.map((a) => a.credential.id)).toEqual(["vol-1"]);
  });

  test("unavailabilitiesService.create reports conflicting assignments only inside [startAt, endAt)", async () => {
    const targetIso = nextWeekdayIso(6);
    const startAt = slotInstant(targetIso, "14:00");
    const endAt = slotInstant(targetIso, "18:00");

    const vol = makeActor(ROLES.VOLUNTEER, "vol-1", ["dept-1"]);
    const assignments = [
      {
        id: "asg-10",
        schedule: {
          id: "s-10",
          name: "Ensaio 10h",
          scheduleAt: slotInstant(targetIso, "10:00"),
          department: { id: "dept-1", name: "Mídia" },
        },
      },
      {
        id: "asg-15",
        schedule: {
          id: "s-15",
          name: "Ensaio 15h",
          scheduleAt: slotInstant(targetIso, "15:00"),
          department: { id: "dept-1", name: "Mídia" },
        },
      },
      {
        id: "asg-18",
        schedule: {
          id: "s-18",
          name: "Culto 18h",
          scheduleAt: slotInstant(targetIso, "18:00"),
          department: { id: "dept-1", name: "Mídia" },
        },
      },
    ];

    const unavailService = createUnavailabilitiesService({
      repository: {
        create: async (_credentialId, data) => ({ id: "u-1", ...data }),
        findAssignmentsDuring: async (_credentialId, range) =>
          assignments.filter((a) => a.schedule.scheduleAt >= range.startAt && a.schedule.scheduleAt < range.endAt),
      },
      credentials: { findById: async (id) => ({ id, name: "Voluntário" }) },
      departments: { findById: async () => null },
      notifier: { safely: async (fn) => fn(), send: jest.fn(async () => {}) },
      recipients: { scheduleManagersOf: async () => ["mgr-1"] },
    });

    const created = await unavailService.create(vol, {
      startAt,
      endAt,
      reason: "Compromisso",
    });
    expect(created.conflictingAssignments.map((a) => a.id)).toEqual(["asg-15"]);
  });
});

describe("schedules that start less than 1h40 apart", () => {
  const department = { id: "dept-1", name: "Mídia" };

  const assignmentOf = (person, id = `asg-${person.id}`) => ({
    id,
    changeStatus: "NONE",
    credential: {
      id: person.id,
      name: person.name,
      username: person.username,
      role: person.role,
    },
  });

  function setupAfternoon({
    firstAssigneeStatus = "NONE",
    published = false,
    extraMembers = [],
    assignmentsAt = {},
  } = {}) {
    const sundayIso = nextWeekdayIso(7);
    const busy = makeActor(ROLES.VOLUNTEER, "vol-busy", ["dept-1"], {
      availabilities: allAvailableWeek(),
    });
    const free = makeActor(ROLES.VOLUNTEER, "vol-free", ["dept-1"], {
      availabilities: allAvailableWeek(),
    });
    const manager = makeActor(ROLES.DEPARTMENT_MANAGER, "mgr-1", ["dept-1"], {
      availabilities: [],
    });
    const people = new Map([busy, free, manager, ...extraMembers].map((person) => [person.id, person]));
    const schedule = (id, time, assignments = []) => ({
      id,
      name: `Culto ${time}`,
      scheduleAt: slotInstant(sundayIso, time),
      published,
      selfSignup: false,
      volunteersNeeded: null,
      department,
      assignments,
    });
    const fixture = setupSchedulesFixture({
      membersList: [...people.values()],
      schedulesList: [
        schedule("s-1300", "13:00", [
          {
            id: "asg-busy",
            changeStatus: firstAssigneeStatus,
            credential: {
              id: busy.id,
              name: busy.name,
              username: busy.username,
              role: busy.role,
            },
          },
        ]),
        schedule(
          "s-1400",
          "14:00",
          (assignmentsAt["s-1400"] ?? []).map((id) => assignmentOf(people.get(id))),
        ),
        schedule("s-1430", "14:30"),
        schedule(
          "s-1440",
          "14:40",
          (assignmentsAt["s-1440"] ?? []).map((id) => assignmentOf(people.get(id))),
        ),
      ],
    });
    return { ...fixture, manager, sundayIso };
  }

  test("auto-assign skips people with another schedule less than 1h40 away", async () => {
    const { service, manager } = setupAfternoon();

    const blocked = await service.autoAssign(manager, {
      schedules: [{ scheduleId: "s-1400", volunteers: 2 }],
      dryRun: true,
      seed: 7,
    });
    expect(blocked.schedules[0].assigned.map((pick) => pick.credential.id)).toEqual(["vol-free"]);
    expect(blocked.schedules[0].missing).toBe(1);

    const allowed = await service.autoAssign(manager, {
      schedules: [{ scheduleId: "s-1440", volunteers: 2 }],
      dryRun: true,
      seed: 7,
    });
    expect(allowed.schedules[0].assigned.map((pick) => pick.credential.id).sort()).toEqual(["vol-busy", "vol-free"]);
  });

  test("auto-assign does not put the same person in two overlapping schedules of the same run", async () => {
    const { service, manager } = setupAfternoon();

    const result = await service.autoAssign(manager, {
      schedules: [
        { scheduleId: "s-1400", volunteers: 1 },
        { scheduleId: "s-1430", volunteers: 1 },
      ],
      dryRun: true,
      seed: 3,
    });
    const picked = result.schedules.flatMap((each) => each.assigned.map((pick) => pick.credential.id));
    expect(new Set(picked).size).toBe(picked.length);
  });

  test("manual assignment is refused inside the 1h40 block and accepted from 1h40 on", async () => {
    const { service, manager } = setupAfternoon();

    await expect(service.assign(manager, "s-1400", "vol-busy")).rejects.toMatchObject({
      statusCode: 409,
      message: expect.stringMatching(/já tem a escala "Culto 13:00"/),
    });
    await expect(service.assign(manager, "s-1430", "vol-busy")).rejects.toMatchObject({ statusCode: 409 });
    await expect(service.assign(manager, "s-1440", "vol-busy")).resolves.toBeDefined();
  });

  test("candidates list the overlapping schedule and come last", async () => {
    const { service, manager } = setupAfternoon();
    const scheduleAt = (await service.getById(manager, "s-1400")).scheduleAt;

    const candidates = await service.candidatesAt(manager, {
      departmentId: "dept-1",
      scheduleAt,
    });
    const busy = candidates.find((candidate) => candidate.credential.id === "vol-busy");
    expect(busy.scheduleConflict).toMatchObject({
      id: "s-1300",
      name: "Culto 13:00",
    });
    expect(candidates.at(-1).credential.id).toBe("vol-busy");

    const ownScheduleAt = (await service.getById(manager, "s-1300")).scheduleAt;
    const editingOwnSchedule = await service.candidatesAt(manager, {
      departmentId: "dept-1",
      scheduleAt: ownScheduleAt,
      scheduleId: "s-1300",
    });
    expect(editingOwnSchedule.every((candidate) => candidate.scheduleConflict === null)).toBe(true);
  });

  test("people who declined the other schedule are free again", async () => {
    const { service, manager } = setupAfternoon({
      firstAssigneeStatus: "DECLINED",
    });

    await expect(service.assign(manager, "s-1400", "vol-busy")).resolves.toBeDefined();
  });

  test("moving a schedule takes out only the people now less than 1h40 from another schedule of theirs", async () => {
    const { service, manager, notifier, sundayIso } = setupAfternoon({
      published: true,
      assignmentsAt: { "s-1440": ["vol-busy", "vol-free"] },
    });

    const updated = await service.update(manager, "s-1440", {
      scheduleAt: slotInstant(sundayIso, "14:00"),
    });

    expect(updated.removedAssignees).toEqual([
      {
        credential: { id: "vol-busy", name: "vol-busy", username: "vol-busy" },
        scheduleConflict: expect.objectContaining({
          id: "s-1300",
          name: "Culto 13:00",
        }),
      },
    ]);
    expect(updated.assignments.map((assignment) => assignment.credential.id)).toEqual(["vol-free"]);
    expect(notifier.send).toHaveBeenCalledWith(
      [
        {
          credentialId: "vol-busy",
          message: expect.objectContaining({
            type: "SCHEDULE_UNASSIGNED",
            scheduleId: "s-1440",
          }),
        },
      ],
      { except: "mgr-1" },
    );
    expect(notifier.to).toHaveBeenCalledWith(["vol-free"], expect.objectContaining({ type: "SCHEDULE_CHANGED" }), {
      except: "mgr-1",
    });
  });

  test("keeping the time or moving far enough takes nobody out", async () => {
    const { service, manager, sundayIso } = setupAfternoon({
      assignmentsAt: { "s-1440": ["vol-busy"] },
    });

    expect((await service.update(manager, "s-1440", { name: "Ensaio" })).removedAssignees).toEqual([]);
    const moved = await service.update(manager, "s-1440", {
      scheduleAt: slotInstant(sundayIso, "15:00"),
    });
    expect(moved.removedAssignees).toEqual([]);
    expect(moved.assignments.map((assignment) => assignment.credential.id)).toEqual(["vol-busy"]);
  });

  test("substitute candidates only list active people outside the schedule, with conflicts last", async () => {
    const requester = makeActor(ROLES.VOLUNTEER, "vol-req", ["dept-1"], {
      availabilities: allAvailableWeek(),
    });
    const pending = {
      ...makeActor(ROLES.VOLUNTEER, "vol-pending", ["dept-1"], {
        availabilities: allAvailableWeek(),
      }),
      status: "PENDING",
    };
    const leader = makeActor(ROLES.GENERAL_MANAGER, "gm-1", ["dept-1"], {
      availabilities: allAvailableWeek(),
    });
    const { service } = setupAfternoon({
      published: true,
      extraMembers: [requester, pending, leader],
      assignmentsAt: { "s-1400": ["vol-req"] },
    });

    const candidates = await service.substituteCandidates(requester, "asg-vol-req");

    expect(candidates.map((candidate) => candidate.credential.id)).toEqual(["vol-free", "mgr-1", "vol-busy"]);
    expect(candidates.at(-1).scheduleConflict).toMatchObject({ id: "s-1300" });
    await expect(service.substituteCandidates(pending, "asg-vol-req")).rejects.toMatchObject({ statusCode: 404 });
  });

  test("candidatesAt and availableCredentials order members across all 7 availability buckets with conflicts sorted alphabetically last", async () => {
    const sundayIso = nextWeekdayIso(7);
    const scheduleAt = slotInstant(sundayIso, "10:30");
    const endsAt = slotInstant(sundayIso, "12:10");
    const block = {
      id: "unav-1",
      startAt: slotInstant(sundayIso, "00:00"),
      endAt: slotInstant(sundayIso, "23:59"),
    };
    const manager = makeActor(ROLES.DEPARTMENT_MANAGER, "mgr-1", ["dept-1"], {
      availabilities: allAvailableWeek(),
    });
    const availNoWorship = {
      ...makeActor(ROLES.VOLUNTEER, "avail-free", ["dept-1"], {
        availabilities: allAvailableWeek(),
      }),
      name: "Zoe Disponivel",
    };
    const availWorship = {
      ...makeActor(ROLES.VOLUNTEER, "avail-worship", ["dept-1"], {
        availabilities: allAvailableWeek(),
        worshipService: "SUNDAY_1030",
      }),
      name: "Ana Disponivel Culto",
    };
    const noWeeklyNoWorship = {
      ...makeActor(ROLES.VOLUNTEER, "noweek-free", ["dept-1"], {
        availabilities: [],
      }),
      name: "Bruno Sem Disponibilidade",
    };
    const noWeeklyWorship = {
      ...makeActor(ROLES.VOLUNTEER, "noweek-worship", ["dept-1"], {
        availabilities: [],
        worshipService: "SUNDAY_1030",
      }),
      name: "Carla Sem Disp Culto",
    };
    const blockedNoWorship = {
      ...makeActor(ROLES.VOLUNTEER, "blocked-free", ["dept-1"], {
        availabilities: allAvailableWeek(),
        unavailabilities: [block],
      }),
      name: "Diego Bloqueado",
    };
    const blockedWorship = {
      ...makeActor(ROLES.VOLUNTEER, "blocked-worship", ["dept-1"], {
        availabilities: allAvailableWeek(),
        worshipService: "SUNDAY_1030",
        unavailabilities: [block],
      }),
      name: "Elena Bloqueada Culto",
    };
    const conflictAvailable = {
      ...makeActor(ROLES.VOLUNTEER, "conflict-avail", ["dept-1"], {
        availabilities: allAvailableWeek(),
      }),
      name: "Zilda Escalada Disp",
    };
    const conflictBlockedWorship = {
      ...makeActor(ROLES.VOLUNTEER, "conflict-blocked", ["dept-1"], {
        availabilities: [],
        worshipService: "SUNDAY_1030",
        unavailabilities: [block],
      }),
      name: "Aline Escalada Bloqueada",
    };

    const department = { id: "dept-1", name: "Mídia" };
    const { service } = setupSchedulesFixture({
      membersList: [
        conflictAvailable,
        blockedWorship,
        noWeeklyWorship,
        availWorship,
        blockedNoWorship,
        noWeeklyNoWorship,
        conflictBlockedWorship,
        availNoWorship,
        manager,
      ],
      schedulesList: [
        {
          id: "s-other",
          name: "Culto Paralelo",
          scheduleAt: slotInstant(sundayIso, "10:00"),
          endsAt: slotInstant(sundayIso, "11:40"),
          isMultiDay: false,
          published: true,
          department,
          assignments: [
            {
              id: "asg-other-1",
              changeStatus: "NONE",
              credential: {
                id: conflictAvailable.id,
                name: conflictAvailable.name,
                username: conflictAvailable.username,
                role: conflictAvailable.role,
              },
            },
            {
              id: "asg-other-2",
              changeStatus: "NONE",
              credential: {
                id: conflictBlockedWorship.id,
                name: conflictBlockedWorship.name,
                username: conflictBlockedWorship.username,
                role: conflictBlockedWorship.role,
              },
            },
          ],
        },
        {
          id: "s-target",
          name: "Culto 10:30",
          scheduleAt,
          endsAt,
          isMultiDay: false,
          published: true,
          department,
          assignments: [],
        },
      ],
    });

    const expectedOrder = [
      "mgr-1",
      "avail-free",
      "avail-worship",
      "noweek-free",
      "noweek-worship",
      "blocked-free",
      "blocked-worship",
      "conflict-blocked",
      "conflict-avail",
    ];

    const fromCandidatesAt = await service.candidatesAt(manager, {
      departmentId: "dept-1",
      scheduleAt,
      endsAt,
      scheduleId: "s-target",
    });
    expect(fromCandidatesAt.map((c) => c.credential.id)).toEqual(expectedOrder);

    const fromAvailable = await service.availableCredentials(manager, "s-target");
    expect(fromAvailable.map((c) => c.credential.id)).toEqual(expectedOrder);
  });

  test("listQuery parses includeDetails and schedulesService.list forwards it to repository", async () => {
    expect(listQuery.parse({ includeDetails: "true" }).includeDetails).toBe(true);
    expect(listQuery.parse({ includeDetails: "false" }).includeDetails).toBe(false);
    expect(listQuery.parse({}).includeDetails).toBeUndefined();

    const listMock = jest.fn(async () => []);
    const service = createSchedulesService({
      repository: { list: listMock },
    });
    const admin = makeActor(ROLES.ADMINISTRATOR, "admin-1", []);

    await service.list(admin, { includeDetails: true });
    expect(listMock).toHaveBeenLastCalledWith(expect.objectContaining({ includeDetails: true }));

    await service.list(admin, {});
    expect(listMock).toHaveBeenLastCalledWith(expect.objectContaining({ includeDetails: false }));
  });
});
