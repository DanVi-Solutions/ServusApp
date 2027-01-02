import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

const { ROLES } = require("../../../shared/auth/roles.js");
const { slotInstant } = require("../../../shared/time/agendaSlots.js");
const { endOfLocalDayExclusive, localDateOf } = require("../../../shared/time/zonedTime.js");
const { overlaps } = require("../schedules.overlap.js");
const { createSchedulesService } = require("../schedules.service.js");
const { scheduleAgendaEvents } = require("../../agenda/agenda.jobs.js");
const { STAFFING, staffingOf } = require("../../agenda/agenda.staffing.js");

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const makeActor = (role = ROLES.DEPARTMENT_MANAGER) => ({
  id: "mgr-1",
  name: "Gestor",
  role,
  status: "ACTIVE",
  departmentIds: ["dept-1"],
});

describe("overlaps — intervalos reais [início, fim]", () => {
  test("escalas que encostam no limite (07:30-15:00 e 15:00-23:59) não conflitam; sobreposição parcial conflita", () => {
    const day = "2026-12-20";
    const s1 = {
      scheduleAt: slotInstant(day, "07:30"),
      endsAt: slotInstant(day, "15:00"),
    };
    const s2 = {
      scheduleAt: slotInstant(day, "15:00"),
      endsAt: slotInstant(day, "23:59"),
    };
    const s3 = {
      scheduleAt: slotInstant(day, "14:00"),
      endsAt: slotInstant(day, "16:00"),
    };

    expect(overlaps(s1, s2)).toBe(false);
    expect(overlaps(s2, s1)).toBe(false);
    expect(overlaps(s1, s3)).toBe(true);
    expect(overlaps(s2, s3)).toBe(true);
  });
});

describe("agenda multi-dia e subescalas dinâmicas", () => {
  test("evento de vários dias da Agenda gera 1 escala comum cobrindo o período: virar vários dias é escolha da aba Escalas", async () => {
    const startDay = localDateOf(new Date(Date.now() + 2 * ONE_DAY_MS));
    const endDay = localDateOf(new Date(Date.now() + 4 * ONE_DAY_MS));
    const created = [];

    const repo = {
      listSchedulingCandidates: jest.fn(async () => [
        {
          departmentId: "dept-1",
          syncedSlots: [],
          leadMinutes: 0,
          agendaEvent: {
            id: "ag-1",
            name: "ENCONTRO",
            description: "Congresso",
            startsAt: slotInstant(startDay, "07:30"),
            endsAt: slotInstant(endDay, "18:00"),
            times: ["07:30"],
          },
        },
      ]),
      createSchedules: jest.fn(async (rows) => {
        created.push(...rows);
        return rows.length;
      }),
    };

    const count = await scheduleAgendaEvents({ repository: repo });
    expect(count).toBe(1);
    expect(created[0]).toMatchObject({
      name: "ENCONTRO",
      isMultiDay: false,
      departmentId: "dept-1",
      agendaEventId: "ag-1",
      scheduleAt: slotInstant(startDay, "07:30"),
      endsAt: slotInstant(endDay, "18:00"),
    });
  });

  test("subescalas ajustam automaticamente endsAt do mesmo dia e respeitam limites do evento pai", async () => {
    const day1 = localDateOf(new Date(Date.now() + 2 * ONE_DAY_MS));
    const day2 = localDateOf(new Date(Date.now() + 3 * ONE_DAY_MS));
    const day3 = localDateOf(new Date(Date.now() + 4 * ONE_DAY_MS));

    const parent = {
      id: "parent-1",
      name: "ENCONTRO",
      scheduleAt: slotInstant(day1, "07:30"),
      endsAt: slotInstant(day3, "18:00"),
      isMultiDay: true,
      parentScheduleId: null,
      published: false,
      agendaEventId: "ag-1",
      department: { id: "dept-1", name: "Louvor", hasSongs: true },
      assignments: [],
    };

    const store = new Map([[parent.id, parent]]);
    let seq = 0;

    const repository = {
      findById: jest.fn(async (id) => store.get(id) ?? null),
      listSubSchedulesOf: jest.fn(async (parentId) =>
        [...store.values()].filter((s) => s.parentScheduleId === parentId).sort((a, b) => a.scheduleAt - b.scheduleAt),
      ),
      create: jest.fn(async (data) => {
        seq += 1;
        const row = {
          id: `sub-${seq}`,
          ...data,
          department: parent.department,
          assignments: [],
        };
        store.set(row.id, row);
        return row;
      }),
      updateSubScheduleEnds: jest.fn(async (updates) => {
        for (const { id, endsAt } of updates) {
          const cur = store.get(id);
          if (cur) store.set(id, { ...cur, endsAt });
        }
      }),
      setPublishedWithSubSchedules: jest.fn(async (parentId, published) => {
        for (const [id, row] of store.entries()) {
          if (id === parentId || row.parentScheduleId === parentId) {
            store.set(id, { ...row, published });
          }
        }
      }),
      delete: jest.fn(async (id) => {
        store.delete(id);
      }),
      findMember: jest.fn(),
    };

    const notifier = {
      send: jest.fn(async () => []),
      safely: async (fn) => fn(),
      to: jest.fn(async () => {}),
      discardAboutSchedule: jest.fn(async () => {}),
    };

    const service = createSchedulesService({
      repository,
      departments: { findById: async () => parent.department },
      notifier,
      recipients: { membersOf: async () => [] },
    });

    const mgr = makeActor();

    // 1. Não permite escalar direto no evento pai multi-dia
    await expect(service.assign(mgr, parent.id, "vol-1")).rejects.toMatchObject({ statusCode: 422 });

    // 2. Valida limites: antes de 07:30 no dia 1 falha; >= 18:00 no dia 3 falha
    await expect(
      service.createSubSchedule(mgr, parent.id, {
        scheduleAt: slotInstant(day1, "06:00"),
      }),
    ).rejects.toMatchObject({ statusCode: 422 });
    await expect(
      service.createSubSchedule(mgr, parent.id, {
        scheduleAt: slotInstant(day3, "18:00"),
      }),
    ).rejects.toMatchObject({ statusCode: 422 });

    // 3. Cria 1ª subescala do dia 2 (06:30) -> endsAt = fim do dia 2 (00:00 do dia 3)
    const sub1 = await service.createSubSchedule(mgr, parent.id, {
      scheduleAt: slotInstant(day2, "06:30"),
    });
    expect(sub1.endsAt.getTime()).toBe(endOfLocalDayExclusive(day2).getTime());

    // 4. Cria 2ª subescala do dia 2 (15:00) -> sub1 passa a terminar às 15:00, sub2 vai de 15:00 até fim do dia 2
    const sub2 = await service.createSubSchedule(mgr, parent.id, {
      scheduleAt: slotInstant(day2, "15:00"),
    });
    expect(store.get(sub1.id).endsAt.getTime()).toBe(slotInstant(day2, "15:00").getTime());
    expect(sub2.endsAt.getTime()).toBe(endOfLocalDayExclusive(day2).getTime());

    // 5. No último dia (day3), única subescala termina no endsAt do evento pai (18:00)
    const subLast = await service.createSubSchedule(mgr, parent.id, {
      scheduleAt: slotInstant(day3, "08:00"),
    });
    expect(subLast.endsAt.getTime()).toBe(slotInstant(day3, "18:00").getTime());

    // 6. Excluir a 2ª subescala do dia 2 faz a 1ª voltar a ir até o fim do dia 2
    await service.delete(mgr, sub2.id);
    expect(store.get(sub1.id).endsAt.getTime()).toBe(endOfLocalDayExclusive(day2).getTime());

    // 7. Publicar o evento pai publica o pai e todas as subescalas
    const publishedParent = await service.update(mgr, parent.id, {
      published: true,
    });
    expect(publishedParent.published).toBe(true);
    expect(store.get(sub1.id).published).toBe(true);
    expect(store.get(subLast.id).published).toBe(true);
  });

  test("staffingOf em evento multi-dia lista subescalas por dia e horário inicial (sem fim) em ordem cronológica", () => {
    const event = {
      startsAt: slotInstant("2026-12-18", "15:00"), // Sexta
      endsAt: slotInstant("2026-12-20", "18:00"), // Domingo
      schedules: [
        {
          id: "parent-1",
          isMultiDay: true,
          parentScheduleId: null,
          published: true,
          scheduleAt: slotInstant("2026-12-18", "15:00"),
          endsAt: slotInstant("2026-12-20", "18:00"),
          department: { id: "dept-1", name: "Louvor" },
          assignments: [],
        },
        {
          id: "sub-2",
          isMultiDay: false,
          parentScheduleId: "parent-1",
          published: true,
          scheduleAt: slotInstant("2026-12-19", "10:00"), // Sábado
          endsAt: slotInstant("2026-12-20", "00:00"),
          department: { id: "dept-1", name: "Louvor" },
          assignments: [],
        },
        {
          id: "sub-1",
          isMultiDay: false,
          parentScheduleId: "parent-1",
          published: true,
          scheduleAt: slotInstant("2026-12-18", "15:00"), // Sexta
          endsAt: slotInstant("2026-12-18", "18:00"),
          department: { id: "dept-1", name: "Louvor" },
          assignments: [
            {
              credential: { id: "v-1", name: "Ana" },
              changeStatus: "NONE",
              confirmedAt: new Date(),
            },
          ],
        },
      ],
    };

    const result = staffingOf(event, "dept-1");
    expect(result.status).toBe(STAFFING.EMPTY);
    expect(result.slots).toHaveLength(2);
    expect(result.slots[0]).toMatchObject({
      scheduleId: "sub-1",
      time: "Sex, 18/12 · 15:00",
      status: STAFFING.CONFIRMED,
    });
    expect(result.slots[1]).toMatchObject({
      scheduleId: "sub-2",
      time: "Sáb, 19/12 · 10:00",
      status: STAFFING.EMPTY,
    });

    const emptyMultiDay = staffingOf({ ...event, schedules: [event.schedules[0]] }, "dept-1");
    expect(emptyMultiDay).toEqual({ status: STAFFING.EMPTY, slots: [] });

    const draftMultiDay = staffingOf(
      {
        ...event,
        schedules: [{ ...event.schedules[0], published: false }],
      },
      "dept-1",
    );
    expect(draftMultiDay).toEqual({ status: STAFFING.DRAFT, slots: [] });
  });

  test("staffingOf em evento que atravessa a madrugada com escala única e horário editado exibe voluntários reais", () => {
    const event = {
      startsAt: slotInstant("2026-12-31", "22:00"),
      endsAt: slotInstant("2027-01-01", "00:10"),
      schedules: [
        {
          id: "sch-virada",
          isMultiDay: false,
          parentScheduleId: null,
          published: true,
          scheduleAt: slotInstant("2026-12-31", "21:00"),
          endsAt: slotInstant("2027-01-01", "00:10"),
          department: { id: "dept-telao", name: "Telão" },
          assignments: [
            {
              credential: { id: "v-1", name: "Kamylle vitoria" },
              changeStatus: "NONE",
              confirmedAt: new Date("2026-12-30T15:00:00.000Z"),
            },
          ],
        },
      ],
    };

    const result = staffingOf(event, "dept-telao");
    expect(result.status).toBe(STAFFING.CONFIRMED);
    expect(result.slots).toEqual([
      {
        time: "21:00",
        scheduleId: "sch-virada",
        status: STAFFING.CONFIRMED,
        people: [
          {
            id: "v-1",
            name: "Kamylle vitoria",
            status: STAFFING.CONFIRMED,
            indicated: null,
          },
        ],
      },
    ]);
  });

  test("staffingOf em evento multi-dia sem subescalas exibe status e voluntário reais da escala única", () => {
    const event = {
      startsAt: slotInstant("2026-12-18", "15:00"),
      endsAt: slotInstant("2026-12-20", "18:00"),
      schedules: [
        {
          id: "sch-single-multi",
          isMultiDay: false,
          parentScheduleId: null,
          published: true,
          scheduleAt: slotInstant("2026-12-18", "14:30"),
          endsAt: slotInstant("2026-12-20", "18:00"),
          department: { id: "dept-1", name: "Louvor" },
          assignments: [
            {
              credential: { id: "v-1", name: "Ana" },
              changeStatus: "NONE",
              confirmedAt: null,
            },
          ],
        },
      ],
    };

    const result = staffingOf(event, "dept-1");
    expect(result.status).toBe(STAFFING.AWAITING_CONFIRMATION);
    expect(result.slots).toEqual([
      {
        time: "14:30",
        scheduleId: "sch-single-multi",
        status: STAFFING.AWAITING_CONFIRMATION,
        people: [
          {
            id: "v-1",
            name: "Ana",
            status: STAFFING.AWAITING_CONFIRMATION,
            indicated: null,
          },
        ],
      },
    ]);
  });

  test("staffingOf lista múltiplas escalas de nível superior em ordem cronológica usando o status mais urgente", () => {
    const event = {
      startsAt: slotInstant("2026-12-31", "22:00"),
      endsAt: slotInstant("2027-01-01", "00:10"),
      schedules: [
        {
          id: "sch-late",
          isMultiDay: false,
          parentScheduleId: null,
          published: true,
          scheduleAt: slotInstant("2026-12-31", "21:00"),
          endsAt: slotInstant("2027-01-01", "00:10"),
          department: { id: "dept-telao", name: "Telão" },
          assignments: [
            {
              credential: { id: "v-1", name: "Kamylle vitoria" },
              changeStatus: "NONE",
              confirmedAt: new Date("2026-12-30T15:00:00.000Z"),
            },
          ],
        },
        {
          id: "sch-early",
          isMultiDay: false,
          parentScheduleId: null,
          published: true,
          scheduleAt: slotInstant("2026-12-31", "18:30"),
          endsAt: slotInstant("2026-12-31", "20:30"),
          department: { id: "dept-telao", name: "Telão" },
          assignments: [
            {
              credential: { id: "v-2", name: "André" },
              changeStatus: "NONE",
              confirmedAt: null,
            },
          ],
        },
      ],
    };

    const result = staffingOf(event, "dept-telao");
    expect(result.status).toBe(STAFFING.AWAITING_CONFIRMATION);
    expect(result.slots.map((slot) => [slot.scheduleId, slot.time, slot.status])).toEqual([
      ["sch-early", "18:30", STAFFING.AWAITING_CONFIRMATION],
      ["sch-late", "21:00", STAFFING.CONFIRMED],
    ]);
  });
});
