import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??=
  "test-credential-secret-with-more-than-32-characters";

const { ROLES } = require("../../../shared/auth/roles.js");
const { createReportsService } = require("../reports.service.js");
const {
  captureSnapshotsBefore,
  pruneOldSnapshots,
} = require("../reports.snapshots.js");
const {
  purgeSchedulesFromPreviousCycles,
} = require("../../schedules/schedules.cleanup.js");

const DEPT_1 = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Louvor",
  hasDemands: true,
  hasSongs: true,
};
const DEPT_2 = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Som",
  hasDemands: false,
  hasSongs: false,
};

const FIXED_NOW = new Date("2026-12-12T15:00:00.000Z"); // 12:00 BRT
const FIXED_WINDOW = () => ({
  cycleMonth: "2026-11",
  editableFrom: FIXED_NOW,
  editableUntil: new Date("2027-01-04T03:00:00.000Z"),
  lastEditableDay: "2027-01-03",
  nextReleaseOn: "2026-12-18",
  purgeBefore: new Date("2026-11-01T03:00:00.000Z"),
});

const makeActor = (role, departmentIds = [DEPT_1.id]) => ({
  id: "actor-1",
  name: "Líder Teste",
  role,
  status: "ACTIVE",
  departmentIds,
});

function createRepoMock({
  departments = [DEPT_1, DEPT_2],
  schedules = [],
  members = [],
  demands = [],
  snapshots = [],
} = {}) {
  return {
    listDepartments: jest.fn(async (ids) =>
      ids ? departments.filter((d) => ids.includes(d.id)) : departments,
    ),
    listSchedulesWithAssignments: jest.fn(async ({ departmentIds }) =>
      schedules.filter(
        (s) => !departmentIds || departmentIds.includes(s.departmentId),
      ),
    ),
    listActiveMembers: jest.fn(async ({ departmentIds }) =>
      members.filter(
        (m) =>
          !departmentIds ||
          m.departments.some((d) => departmentIds.includes(d.departmentId)),
      ),
    ),
    listDemands: jest.fn(async ({ departmentIds }) =>
      demands.filter(
        (d) => !departmentIds || departmentIds.includes(d.departmentId),
      ),
    ),
    listMonthlySnapshots: jest.fn(async ({ departmentIds, yearMonths }) =>
      snapshots.filter(
        (snap) =>
          (!departmentIds || departmentIds.includes(snap.departmentId)) &&
          yearMonths.includes(snap.yearMonth),
      ),
    ),
  };
}

describe("reportsService.overview — permissões", () => {
  test("bloqueia VOLUNTEER com 403", async () => {
    const service = createReportsService({
      repository: createRepoMock(),
      now: () => FIXED_NOW,
      getWindow: FIXED_WINDOW,
    });
    await expect(
      service.overview(makeActor(ROLES.VOLUNTEER), {}),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  test("SCHEDULER_MANAGER acessa seus ministérios mas recebe 403 ao pedir outro ministério", async () => {
    const repo = createRepoMock();
    const service = createReportsService({
      repository: repo,
      now: () => FIXED_NOW,
      getWindow: FIXED_WINDOW,
    });

    const okResult = await service.overview(
      makeActor(ROLES.SCHEDULER_MANAGER, [DEPT_1.id]),
      {},
    );
    expect(okResult.scope.departmentsCount).toBe(1);
    expect(okResult.scope.departmentName).toBe(DEPT_1.name);

    await expect(
      service.overview(makeActor(ROLES.SCHEDULER_MANAGER, [DEPT_1.id]), {
        departmentId: DEPT_2.id,
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  test("ADMINISTRATOR acessa todos os ministérios e consegue filtrar por um específico", async () => {
    const repo = createRepoMock();
    const service = createReportsService({
      repository: repo,
      now: () => FIXED_NOW,
      getWindow: FIXED_WINDOW,
    });

    const all = await service.overview(makeActor(ROLES.ADMINISTRATOR, []), {});
    expect(all.scope.departmentsCount).toBe(2);
    expect(all.scope.departmentName).toBe("Todos os ministérios");

    const filtered = await service.overview(
      makeActor(ROLES.ADMINISTRATOR, []),
      { departmentId: DEPT_2.id },
    );
    expect(filtered.scope.departmentsCount).toBe(1);
    expect(filtered.scope.departmentName).toBe(DEPT_2.name);
  });

  test("GENERAL_MANAGER com múltiplos ministérios precisa filtrar pelo ministério ativo e não vê visão geral", async () => {
    const DEPT_3 = {
      id: "33333333-3333-4333-8333-333333333333",
      name: "Mídia",
      hasDemands: false,
      hasSongs: false,
    };
    const repo = createRepoMock({ departments: [DEPT_1, DEPT_2, DEPT_3] });
    const service = createReportsService({
      repository: repo,
      now: () => FIXED_NOW,
      getWindow: FIXED_WINDOW,
    });

    const gmActor = makeActor(ROLES.GENERAL_MANAGER, [DEPT_1.id, DEPT_2.id]);

    await expect(service.overview(gmActor, {})).rejects.toMatchObject({
      statusCode: 403,
    });

    const dept1Report = await service.overview(gmActor, {
      departmentId: DEPT_1.id,
    });
    expect(dept1Report.scope).toMatchObject({
      departmentId: DEPT_1.id,
      departmentName: DEPT_1.name,
      departmentsCount: 1,
    });
    expect(dept1Report.scope.availableDepartments).toHaveLength(1);

    const dept2Report = await service.overview(gmActor, {
      departmentId: DEPT_2.id,
    });
    expect(dept2Report.scope).toMatchObject({
      departmentId: DEPT_2.id,
      departmentName: DEPT_2.name,
      departmentsCount: 1,
    });

    await expect(
      service.overview(gmActor, { departmentId: DEPT_3.id }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe("reportsService.overview — métricas reais de confirmação, check-in e cobertura", () => {
  test("não infla confirmação nem cobertura com não-confirmados, faltas ou DECLINED", async () => {
    const members = [
      {
        id: "m1",
        name: "Ana Costa",
        username: "ana",
        role: ROLES.VOLUNTEER,
        status: "ACTIVE",
        departments: [{ departmentId: DEPT_1.id, department: DEPT_1 }],
        availabilities: [
          { weekday: "SUNDAY", morning: true, afternoon: false, night: true },
        ],
        unavailabilities: [],
      },
      {
        id: "m2",
        name: "Bruno Lima",
        username: "bruno",
        role: ROLES.VOLUNTEER,
        status: "ACTIVE",
        departments: [{ departmentId: DEPT_1.id, department: DEPT_1 }],
        availabilities: [
          { weekday: "SUNDAY", morning: true, afternoon: false, night: false },
        ],
        unavailabilities: [],
      },
      {
        id: "m3",
        name: "Carlos Dias",
        username: "carlos",
        role: ROLES.VOLUNTEER,
        status: "ACTIVE",
        departments: [{ departmentId: DEPT_1.id, department: DEPT_1 }],
        availabilities: [],
        unavailabilities: [],
      },
    ];

    const schedules = [
      // Passada e já encerrada (ontem): m1 confirmou e fez check-in; m2 confirmou e NÃO fez check-in (confirmedNoShow)
      {
        id: "s-past-closed",
        name: "Culto Ontem",
        scheduleAt: new Date("2026-12-10T22:00:00.000Z"),
        departmentId: DEPT_1.id,
        department: DEPT_1,
        published: true,
        selfSignup: false,
        volunteersNeeded: null,
        credentials: [
          {
            id: "a1",
            credentialId: "m1",
            changeStatus: "NONE",
            confirmedAt: new Date("2026-12-09T12:00:00.000Z"),
            checkedInAt: new Date("2026-12-10T21:55:00.000Z"),
            credential: {
              id: "m1",
              name: "Ana Costa",
              username: "ana",
              role: ROLES.VOLUNTEER,
            },
          },
          {
            id: "a2",
            credentialId: "m2",
            changeStatus: "NONE",
            confirmedAt: new Date("2026-12-09T12:00:00.000Z"),
            checkedInAt: null,
            credential: {
              id: "m2",
              name: "Bruno Lima",
              username: "bruno",
              role: ROLES.VOLUNTEER,
            },
          },
        ],
      },
      // Hoje mais cedo (mesmo dia BRT: janela de check-in ainda aberta até fim do dia -> NÃO conta como noShow!)
      {
        id: "s-today-open",
        name: "Culto Manhã Hoje",
        scheduleAt: new Date("2026-12-12T13:00:00.000Z"), // 10:00 BRT
        departmentId: DEPT_1.id,
        department: DEPT_1,
        published: true,
        selfSignup: false,
        volunteersNeeded: null,
        credentials: [
          {
            id: "a3",
            credentialId: "m1",
            changeStatus: "NONE",
            confirmedAt: null,
            checkedInAt: null,
            credential: {
              id: "m1",
              name: "Ana Costa",
              username: "ana",
              role: ROLES.VOLUNTEER,
            },
          },
        ],
      },
      // Futura com único membro DECLINED -> cobertura 0 e entra em alertas!
      {
        id: "s-future-declined",
        name: "Culto Domingo",
        scheduleAt: new Date("2026-12-13T21:00:00.000Z"), // Domingo 18:00 BRT
        departmentId: DEPT_1.id,
        department: DEPT_1,
        published: true,
        selfSignup: false,
        volunteersNeeded: null,
        credentials: [
          {
            id: "a4",
            credentialId: "m2",
            changeStatus: "DECLINED",
            confirmedAt: null,
            checkedInAt: null,
            credential: {
              id: "m2",
              name: "Bruno Lima",
              username: "bruno",
              role: ROLES.VOLUNTEER,
            },
          },
        ],
      },
    ];

    const service = createReportsService({
      repository: createRepoMock({ departments: [DEPT_1], schedules, members }),
      now: () => FIXED_NOW,
      getWindow: FIXED_WINDOW,
    });

    const report = await service.overview(
      makeActor(ROLES.DEPARTMENT_MANAGER, [DEPT_1.id]),
      {},
    );

    // Confirmação: 3 ativas publicadas (a1, a2, a3). Confirmadas = 2 (a1, a2). Recusada = 1 (a4).
    expect(report.summary.confirmation).toMatchObject({
      totalActive: 3,
      confirmed: 2,
      pending: 1,
      declined: 1,
      rate: 67,
    });

    // Comparecimento: 3 elegíveis já iniciadas (a1, a2, a3). Check-in = 1 (a1).
    // confirmedNoShow = 1 (a2, janela fechada). a3 ainda está dentro do dia, não conta como falta confirmada!
    expect(report.summary.attendance).toMatchObject({
      eligible: 3,
      checkedIn: 1,
      confirmedNoShow: 1,
      unconfirmedMissed: 0,
      rate: 33,
    });

    // Cobertura: 3 escalas; s-future-declined tem 0 ativos -> apenas 2 preenchidas!
    expect(report.summary.coverage).toMatchObject({
      totalSchedules: 3,
      filledSchedules: 2,
      unfilledSchedules: 1,
      rate: 67,
    });

    // Alertas acionáveis
    expect(report.alerts.declinedAssignments).toHaveLength(1);
    expect(report.alerts.declinedAssignments[0].memberName).toBe("Bruno Lima");
    expect(report.alerts.unfilledSchedules).toHaveLength(1);
    expect(report.alerts.unfilledSchedules[0].scheduleId).toBe(
      "s-future-declined",
    );
    expect(report.alerts.membersWithoutAvailability.map((m) => m.id)).toEqual([
      "m3",
    ]);
  });
});

describe("reportsService.overview — gargalos, carga da equipe e demandas", () => {
  test("classifica sobrecarga/ociosos, identifica gargalo de turno e consolida demandas", async () => {
    const members = [
      {
        id: "m1",
        name: "Daniel",
        username: "daniel",
        role: ROLES.VOLUNTEER,
        status: "ACTIVE",
        departments: [{ departmentId: DEPT_1.id, department: DEPT_1 }],
        availabilities: [
          { weekday: "SUNDAY", morning: false, afternoon: false, night: false },
        ],
        unavailabilities: [],
      },
      {
        id: "m2",
        name: "Ester",
        username: "ester",
        role: ROLES.VOLUNTEER,
        status: "ACTIVE",
        departments: [{ departmentId: DEPT_1.id, department: DEPT_1 }],
        availabilities: [],
        unavailabilities: [],
      },
    ];

    // 4 escalas futuras no domingo à noite todas com m1 -> m1 fica overloaded (4 >= max(4, ceil(2*1.5))), m2 idle
    const schedules = [1, 2, 3, 4].map((idx) => ({
      id: `s-${idx}`,
      name: `Culto Noite ${idx}`,
      scheduleAt: new Date(`2026-12-${12 + idx}T22:00:00.000Z`), // 19:00 BRT -> night
      departmentId: DEPT_1.id,
      department: DEPT_1,
      published: true,
      selfSignup: false,
      volunteersNeeded: null,
      credentials: [
        {
          id: `a-${idx}`,
          credentialId: "m1",
          changeStatus: "NONE",
          confirmedAt: new Date("2026-12-11T12:00:00.000Z"),
          checkedInAt: null,
          credential: {
            id: "m1",
            name: "Daniel",
            username: "daniel",
            role: ROLES.VOLUNTEER,
          },
        },
      ],
    }));
    // Ajustar s-1 para domingo 2026-12-13 (night)
    schedules[0].scheduleAt = new Date("2026-12-13T22:00:00.000Z");

    const demands = [
      {
        id: "d1",
        title: "Ajustar microfone",
        status: "IN_PROGRESS",
        dueAt: new Date("2026-12-10T12:00:00.000Z"), // atrasada
        completedAt: null,
        departmentId: DEPT_1.id,
        department: DEPT_1,
        _count: { assignees: 0 },
      },
      {
        id: "d2",
        title: "Revisar cabos",
        status: "COMPLETED",
        dueAt: null,
        completedAt: new Date("2026-12-11T12:00:00.000Z"),
        departmentId: DEPT_1.id,
        department: DEPT_1,
        _count: { assignees: 1 },
      },
    ];

    const service = createReportsService({
      repository: createRepoMock({
        departments: [DEPT_1],
        schedules,
        members,
        demands,
      }),
      now: () => FIXED_NOW,
      getWindow: FIXED_WINDOW,
    });

    const report = await service.overview(
      makeActor(ROLES.DEPARTMENT_MANAGER, [DEPT_1.id]),
      {},
    );

    expect(report.summary.team).toMatchObject({
      activeMembers: 2,
      idleMembers: 1,
      overloadedMembers: 1,
      averageAssignments: 2,
    });

    const m1 = report.memberLoad.find((m) => m.id === "m1");
    const m2 = report.memberLoad.find((m) => m.id === "m2");
    expect(m1.loadStatus).toBe("overloaded");
    expect(m2.loadStatus).toBe("idle");

    expect(
      report.availabilityBottlenecks.some(
        (b) =>
          b.weekday === "SUNDAY" &&
          b.period === "night" &&
          b.severity === "critical",
      ),
    ).toBe(true);

    expect(report.demands).toEqual({
      enabled: true,
      inProgress: 1,
      overdue: 1,
      dueSoon: 0,
      unassigned: 1,
      completed: 1,
    });
    expect(report.alerts.overdueDemands).toHaveLength(1);
    expect(report.alerts.overdueDemands[0].title).toBe("Ajustar microfone");
  });
});

describe("snapshots mensais e integração com cleanup", () => {
  test("captureSnapshotsBefore agrega escalas antigas antes do cutoff", async () => {
    const upserted = [];
    const repo = {
      listSchedulesBefore: jest.fn(async () => [
        {
          id: "old-1",
          departmentId: DEPT_1.id,
          scheduleAt: new Date("2026-10-18T13:00:00.000Z"),
          published: true,
          selfSignup: false,
          volunteersNeeded: null,
          credentials: [
            {
              changeStatus: "NONE",
              confirmedAt: new Date("2026-10-17T10:00:00.000Z"),
              checkedInAt: new Date("2026-10-18T12:55:00.000Z"),
            },
            {
              changeStatus: "NONE",
              confirmedAt: new Date("2026-10-17T10:00:00.000Z"),
              checkedInAt: null,
            },
            { changeStatus: "DECLINED", confirmedAt: null, checkedInAt: null },
          ],
        },
      ]),
      countActiveMembersByDepartment: jest.fn(
        async () => new Map([[DEPT_1.id, 14]]),
      ),
      upsertMonthlySnapshot: jest.fn(async (data) => {
        upserted.push(data);
        return data;
      }),
    };

    const count = await captureSnapshotsBefore(
      new Date("2026-11-01T03:00:00.000Z"),
      {
        repository: repo,
        now: () => FIXED_NOW,
      },
    );

    expect(count).toBe(1);
    expect(upserted[0]).toMatchObject({
      departmentId: DEPT_1.id,
      yearMonth: "2026-10",
      schedulesCount: 1,
      publishedSchedules: 1,
      filledSchedules: 1,
      totalAssignments: 2,
      confirmedAssignments: 2,
      checkedInAssignments: 1,
      declinedAssignments: 1,
      noShowAssignments: 1,
      activeMembersCount: 14,
    });
  });

  test("pruneOldSnapshots apaga apenas snapshots com mais de 12 meses", async () => {
    const repo = {
      deleteSnapshotsBefore: jest.fn(async () => 4),
    };

    const deleted = await pruneOldSnapshots({
      repository: repo,
      now: () => FIXED_NOW, // 2026-12 -> mantém 2026-01..2026-12
    });

    expect(deleted).toBe(4);
    expect(repo.deleteSnapshotsBefore).toHaveBeenCalledWith("2026-01");
  });

  test("purgeSchedulesFromPreviousCycles captura snapshots, apaga escalas e poda snapshots antigos, abortando se snapshot falhar", async () => {
    const order = [];
    const scheduleRepo = {
      deleteBefore: jest.fn(async () => {
        order.push("delete");
        return 3;
      }),
    };
    const captureSnapshots = jest.fn(async () => {
      order.push("snapshot");
      return 1;
    });
    const pruneSnapshots = jest.fn(async () => {
      order.push("prune");
      return 2;
    });

    const deleted = await purgeSchedulesFromPreviousCycles(scheduleRepo, {
      captureSnapshots,
      pruneSnapshots,
    });
    expect(deleted).toBe(3);
    expect(order).toEqual(["snapshot", "delete", "prune"]);

    const failingScheduleRepo = { deleteBefore: jest.fn(async () => 0) };
    const skippedPrune = jest.fn(async () => 0);
    await expect(
      purgeSchedulesFromPreviousCycles(failingScheduleRepo, {
        captureSnapshots: jest.fn(async () => {
          throw new Error("DB error");
        }),
        pruneSnapshots: skippedPrune,
      }),
    ).rejects.toThrow("DB error");
    expect(failingScheduleRepo.deleteBefore).not.toHaveBeenCalled();
    expect(skippedPrune).not.toHaveBeenCalled();
  });

  test("reportsService.overview mescla snapshots de meses purgados no histórico e em last_6_months", async () => {
    const snapshots = [
      {
        departmentId: DEPT_1.id,
        yearMonth: "2026-09",
        schedulesCount: 4,
        publishedSchedules: 4,
        filledSchedules: 4,
        totalAssignments: 8,
        confirmedAssignments: 7,
        checkedInAssignments: 6,
        declinedAssignments: 1,
        pendingChanges: 0,
        noShowAssignments: 1,
        activeMembersCount: 10,
      },
    ];

    const service = createReportsService({
      repository: createRepoMock({
        departments: [DEPT_1],
        schedules: [],
        members: [],
        snapshots,
      }),
      now: () => FIXED_NOW,
      getWindow: FIXED_WINDOW,
    });

    const report = await service.overview(makeActor(ROLES.ADMINISTRATOR, []), {
      departmentId: DEPT_1.id,
      period: "last_6_months",
      historyMonths: 6,
    });

    expect(report.period.includesHistoricalSnapshots).toBe(true);
    expect(report.summary.attendance).toMatchObject({
      checkedIn: 6,
      eligible: 8,
      rate: 75,
    });
    expect(report.summary.coverage).toMatchObject({
      totalSchedules: 4,
      filledSchedules: 4,
      rate: 100,
    });

    const sept = report.monthlyHistory.find((m) => m.yearMonth === "2026-09");
    expect(sept).toMatchObject({
      source: "snapshot",
      schedulesCount: 4,
      coverageRate: 100,
      confirmationRate: 88,
      attendanceRate: 75,
    });
  });

  test("cobertura considera apenas escalas publicadas e preserva contagem de rascunhos", async () => {
    const schedules = [
      {
        id: "pub-filled",
        name: "Culto Publicado Preenchido",
        scheduleAt: new Date("2026-12-13T22:00:00.000Z"),
        departmentId: DEPT_1.id,
        department: DEPT_1,
        published: true,
        selfSignup: false,
        volunteersNeeded: null,
        credentials: [
          {
            id: "a1",
            credentialId: "m1",
            changeStatus: "NONE",
            confirmedAt: null,
            checkedInAt: null,
            credential: {
              id: "m1",
              name: "Ana",
              username: "ana",
              role: ROLES.VOLUNTEER,
            },
          },
        ],
      },
      {
        id: "draft-filled",
        name: "Culto Rascunho Preenchido",
        scheduleAt: new Date("2026-12-20T22:00:00.000Z"),
        departmentId: DEPT_1.id,
        department: DEPT_1,
        published: false,
        selfSignup: false,
        volunteersNeeded: null,
        credentials: [
          {
            id: "a2",
            credentialId: "m1",
            changeStatus: "NONE",
            confirmedAt: null,
            checkedInAt: null,
            credential: {
              id: "m1",
              name: "Ana",
              username: "ana",
              role: ROLES.VOLUNTEER,
            },
          },
        ],
      },
      {
        id: "draft-empty",
        name: "Culto Rascunho Vazio",
        scheduleAt: new Date("2026-12-27T22:00:00.000Z"),
        departmentId: DEPT_1.id,
        department: DEPT_1,
        published: false,
        selfSignup: false,
        volunteersNeeded: null,
        credentials: [],
      },
    ];

    const service = createReportsService({
      repository: createRepoMock({
        departments: [DEPT_1],
        schedules,
        members: [],
      }),
      now: () => FIXED_NOW,
      getWindow: FIXED_WINDOW,
    });

    const report = await service.overview(makeActor(ROLES.ADMINISTRATOR, []), {
      departmentId: DEPT_1.id,
    });

    expect(report.summary.coverage).toMatchObject({
      rate: 100,
      publishedSchedules: 1,
      filledSchedules: 1,
      unfilledSchedules: 0,
      draftSchedules: 2,
      totalSchedules: 3,
    });
    expect(report.departmentBreakdown[0].coverageRate).toBe(100);
    expect(
      report.monthlyHistory.find((m) => m.yearMonth === "2026-12")
        ?.coverageRate,
    ).toBe(100);
  });

  test("alerts ignora escalas em rascunho em substituições, vagas e pendências próximas", async () => {
    const schedules = [
      // Rascunho vazio futuro -> NÃO deve entrar em unfilledSchedules
      {
        id: "draft-empty-future",
        name: "Rascunho Vazio",
        scheduleAt: new Date("2026-12-14T22:00:00.000Z"),
        departmentId: DEPT_1.id,
        department: DEPT_1,
        published: false,
        selfSignup: false,
        volunteersNeeded: null,
        credentials: [],
      },
      // Rascunho futuro com recusa -> NÃO deve entrar em declinedAssignments nem unfilledSchedules
      {
        id: "draft-declined-future",
        name: "Rascunho Recusado",
        scheduleAt: new Date("2026-12-15T22:00:00.000Z"),
        departmentId: DEPT_1.id,
        department: DEPT_1,
        published: false,
        selfSignup: false,
        volunteersNeeded: null,
        credentials: [
          {
            id: "a-draft-dec",
            credentialId: "m1",
            changeStatus: "DECLINED",
            confirmedAt: null,
            checkedInAt: null,
            credential: {
              id: "m1",
              name: "Ana Costa",
              username: "ana",
              role: ROLES.VOLUNTEER,
            },
          },
        ],
      },
      // Rascunho nos próximos 7 dias sem confirmação -> NÃO deve entrar em unconfirmedSoon
      {
        id: "draft-unconfirmed-soon",
        name: "Rascunho Sem Confirmação",
        scheduleAt: new Date("2026-12-16T22:00:00.000Z"),
        departmentId: DEPT_1.id,
        department: DEPT_1,
        published: false,
        selfSignup: false,
        volunteersNeeded: null,
        credentials: [
          {
            id: "a-draft-unc",
            credentialId: "m1",
            changeStatus: "NONE",
            confirmedAt: null,
            checkedInAt: null,
            credential: {
              id: "m1",
              name: "Ana Costa",
              username: "ana",
              role: ROLES.VOLUNTEER,
            },
          },
        ],
      },
      // Publicada nos próximos 7 dias com recusa e sem confirmação -> DEVE entrar nos alertas
      {
        id: "pub-alert-soon",
        name: "Culto Publicado Alerta",
        scheduleAt: new Date("2026-12-17T22:00:00.000Z"),
        departmentId: DEPT_1.id,
        department: DEPT_1,
        published: true,
        selfSignup: true,
        volunteersNeeded: 2,
        credentials: [
          {
            id: "a-pub-unc",
            credentialId: "m1",
            changeStatus: "NONE",
            confirmedAt: null,
            checkedInAt: null,
            credential: {
              id: "m1",
              name: "Ana Costa",
              username: "ana",
              role: ROLES.VOLUNTEER,
            },
          },
          {
            id: "a-pub-dec",
            credentialId: "m2",
            changeStatus: "DECLINED",
            confirmedAt: null,
            checkedInAt: null,
            credential: {
              id: "m2",
              name: "Bruno Lima",
              username: "bruno",
              role: ROLES.VOLUNTEER,
            },
          },
        ],
      },
    ];

    const service = createReportsService({
      repository: createRepoMock({
        departments: [DEPT_1],
        schedules,
        members: [],
      }),
      now: () => FIXED_NOW,
      getWindow: FIXED_WINDOW,
    });

    const report = await service.overview(makeActor(ROLES.ADMINISTRATOR, []), {
      departmentId: DEPT_1.id,
    });

    expect(report.alerts.declinedAssignments).toHaveLength(1);
    expect(report.alerts.declinedAssignments[0].scheduleId).toBe(
      "pub-alert-soon",
    );
    expect(report.alerts.unfilledSchedules).toHaveLength(1);
    expect(report.alerts.unfilledSchedules[0].scheduleId).toBe(
      "pub-alert-soon",
    );
    expect(report.alerts.unconfirmedSoon).toHaveLength(1);
    expect(report.alerts.unconfirmedSoon[0].scheduleId).toBe("pub-alert-soon");
    expect(report.alerts.totals).toEqual({
      declined: 1,
      unfilled: 1,
      unconfirmedSoon: 1,
      withoutAvailability: 0,
      overdueDemands: 0,
      dueSoonDemands: 0,
      total: 3,
    });
  });

  test("alertas de demandas respeitam papel e hasDemands e excluem sem grade do total", async () => {
    const members = [
      {
        id: "m-no-avail",
        name: "Sem Grade",
        username: "semgrade",
        role: ROLES.VOLUNTEER,
        status: "ACTIVE",
        departments: [{ departmentId: DEPT_1.id, department: DEPT_1 }],
        availabilities: [],
        unavailabilities: [],
      },
    ];
    const demands = [
      {
        id: "d-overdue",
        title: "Trocar cabo HDMI",
        status: "IN_PROGRESS",
        dueAt: new Date(FIXED_NOW.getTime() - 2 * 24 * 60 * 60 * 1000),
        completedAt: null,
        departmentId: DEPT_1.id,
        department: { id: DEPT_1.id, name: DEPT_1.name },
        _count: { assignees: 1 },
      },
      {
        id: "d-soon",
        title: "Atualizar arte do culto",
        status: "IN_PROGRESS",
        dueAt: new Date(FIXED_NOW.getTime() + 3 * 24 * 60 * 60 * 1000),
        completedAt: null,
        departmentId: DEPT_1.id,
        department: { id: DEPT_1.id, name: DEPT_1.name },
        _count: { assignees: 0 },
      },
      {
        id: "d-far",
        title: "Planejar conferência",
        status: "IN_PROGRESS",
        dueAt: new Date(FIXED_NOW.getTime() + 14 * 24 * 60 * 60 * 1000),
        completedAt: null,
        departmentId: DEPT_1.id,
        department: { id: DEPT_1.id, name: DEPT_1.name },
        _count: { assignees: 1 },
      },
      {
        id: "d-done-soon",
        title: "Demanda concluída",
        status: "COMPLETED",
        dueAt: new Date(FIXED_NOW.getTime() + 1 * 24 * 60 * 60 * 1000),
        completedAt: FIXED_NOW,
        departmentId: DEPT_1.id,
        department: { id: DEPT_1.id, name: DEPT_1.name },
        _count: { assignees: 1 },
      },
    ];

    const serviceWithDemands = createReportsService({
      repository: createRepoMock({
        departments: [DEPT_1, DEPT_2],
        schedules: [],
        members,
        demands,
      }),
      now: () => FIXED_NOW,
      getWindow: FIXED_WINDOW,
    });

    const dmWithDemands = await serviceWithDemands.overview(
      makeActor(ROLES.DEPARTMENT_MANAGER, [DEPT_1.id]),
      {},
    );
    expect(dmWithDemands.alerts.demandsEnabled).toBe(true);
    expect(dmWithDemands.alerts.overdueDemands.map((d) => d.id)).toEqual([
      "d-overdue",
    ]);
    expect(dmWithDemands.alerts.dueSoonDemands.map((d) => d.id)).toEqual([
      "d-soon",
    ]);
    expect(dmWithDemands.alerts.totals).toMatchObject({
      withoutAvailability: 1,
      overdueDemands: 1,
      dueSoonDemands: 1,
      total: 2,
    });

    const dmWithoutDemands = await serviceWithDemands.overview(
      makeActor(ROLES.DEPARTMENT_MANAGER, [DEPT_2.id]),
      {},
    );
    expect(dmWithoutDemands.alerts.demandsEnabled).toBe(false);
    expect(dmWithoutDemands.alerts.overdueDemands).toEqual([]);
    expect(dmWithoutDemands.alerts.dueSoonDemands).toEqual([]);
    expect(dmWithoutDemands.alerts.totals.total).toBe(0);

    const scheduler = await serviceWithDemands.overview(
      makeActor(ROLES.SCHEDULER_MANAGER, [DEPT_1.id]),
      {},
    );
    expect(scheduler.alerts.demandsEnabled).toBe(false);
    expect(scheduler.alerts.overdueDemands).toEqual([]);
    expect(scheduler.alerts.dueSoonDemands).toEqual([]);
    expect(scheduler.alerts.totals).toMatchObject({
      overdueDemands: 0,
      dueSoonDemands: 0,
      total: 0,
    });

    const adminAll = await serviceWithDemands.overview(
      makeActor(ROLES.ADMINISTRATOR, []),
      {},
    );
    expect(adminAll.alerts.demandsEnabled).toBe(true);
    expect(adminAll.alerts.overdueDemands.map((d) => d.id)).toEqual([
      "d-overdue",
    ]);
    expect(adminAll.alerts.dueSoonDemands.map((d) => d.id)).toEqual(["d-soon"]);

    const devFilteredNoDemands = await serviceWithDemands.overview(
      makeActor(ROLES.DEVELOPER, []),
      { departmentId: DEPT_2.id },
    );
    expect(devFilteredNoDemands.alerts.demandsEnabled).toBe(false);
    expect(devFilteredNoDemands.alerts.overdueDemands).toEqual([]);
    expect(devFilteredNoDemands.alerts.dueSoonDemands).toEqual([]);

    const serviceNoDeptHasDemands = createReportsService({
      repository: createRepoMock({
        departments: [DEPT_2],
        schedules: [],
        members: [],
        demands: [],
      }),
      now: () => FIXED_NOW,
      getWindow: FIXED_WINDOW,
    });

    const adminNoneEnabled = await serviceNoDeptHasDemands.overview(
      makeActor(ROLES.ADMINISTRATOR, []),
      {},
    );
    expect(adminNoneEnabled.alerts.demandsEnabled).toBe(false);
    expect(adminNoneEnabled.alerts.overdueDemands).toEqual([]);
    expect(adminNoneEnabled.alerts.dueSoonDemands).toEqual([]);
  });
});
