import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

const { ROLES } = require("../../../shared/auth/roles.js");
const { createNotifier } = require("../../notifications/notifications.notifier.js");
const { onePerPerson, presentNotification } = require("../../notifications/notifications.scheduleGroups.js");
const { createSchedulesService } = require("../schedules.service.js");

const HOUR = 60 * 60 * 1000;
const midia = { id: "dept-1", name: "Mídia" };
const manager = { id: "gerente", role: ROLES.DEPARTMENT_MANAGER, status: "ACTIVE", departmentIds: ["dept-1"] };

const scheduleOf = (id, hoursAhead, people = [], overrides = {}) => ({
  id,
  name: `Culto ${id}`,
  scheduleAt: new Date(Date.now() + hoursAhead * HOUR),
  endsAt: new Date(Date.now() + (hoursAhead + 1) * HOUR),
  published: false,
  selfSignup: false,
  isMultiDay: false,
  parentScheduleId: null,
  department: midia,
  assignments: people.map((person) => ({ changeStatus: "NONE", credential: { id: person, name: person } })),
  ...overrides,
});

function setup(list) {
  const schedules = new Map(list.map((schedule) => [schedule.id, schedule]));
  const subSchedulesOf = (id) => [...schedules.values()].filter((each) => each.parentScheduleId === id);
  const repository = {
    findById: async (id) => schedules.get(id) ?? null,
    update: async (id, data) => Object.assign(schedules.get(id), data),
    listSubSchedulesOf: async (id) => subSchedulesOf(id),
    setPublishedWithSubSchedules: async (id, published) => {
      for (const each of [schedules.get(id), ...subSchedulesOf(id)]) each.published = published;
    },
  };
  const created = [];
  const notifier = createNotifier({
    repository: {
      createMany: async (rows) => {
        created.push(...rows);
        return [];
      },
    },
    subscriptions: { findDeliverable: async () => [], deleteMany: async () => {} },
  });
  const recipients = { membersOf: jest.fn(async () => ["ana", "bia", "gerente"]) };
  const service = createSchedulesService({ repository, notifier, recipients });
  const noticesOf = (id) => created.filter((row) => row.credentialId === id);
  return { service, created, noticesOf };
}

describe("publicação de escalas em lote", () => {
  test("cada pessoa recebe um único aviso, com a lista das suas escalas em ordem de data", async () => {
    const { service, created, noticesOf } = setup([
      scheduleOf("B", 20, ["ana", "bia"]),
      scheduleOf("A", 10, ["ana", "gerente"]),
    ]);

    expect(await service.publishMany(manager, { scheduleIds: ["B", "A"] })).toEqual({
      published: ["B", "A"],
      failed: [],
    });

    expect(created).toHaveLength(2);
    expect(noticesOf("ana")[0]).toMatchObject({
      title: "Você está em 2 novas escalas",
      scheduleId: null,
      scheduleIds: ["A", "B"],
      body: expect.stringMatching(/^• .+: Culto A \(Mídia\)\n• .+: Culto B \(Mídia\)\nConfirme sua presença no app\.$/),
    });
    expect(noticesOf("bia")[0]).toMatchObject({ title: "Você está em uma nova escala", scheduleId: "B" });
  });

  test("evento de vários dias reúne as subescalas no mesmo aviso", async () => {
    const { service, noticesOf } = setup([
      scheduleOf("pai", 10, [], { isMultiDay: true, endsAt: new Date(Date.now() + 60 * HOUR) }),
      scheduleOf("dia-1", 11, ["ana"], { parentScheduleId: "pai" }),
      scheduleOf("dia-2", 35, ["ana"], { parentScheduleId: "pai" }),
    ]);

    await service.publishMany(manager, { scheduleIds: ["pai"] });

    expect(noticesOf("ana")).toHaveLength(1);
    expect(noticesOf("ana")[0].scheduleIds).toEqual(["dia-1", "dia-2"]);
  });

  test("vagas abertas chegam em um só aviso, sem quem já está escalado", async () => {
    const open = { selfSignup: true, volunteersNeeded: 3 };
    const { service, noticesOf } = setup([
      scheduleOf("A", 10, ["ana"], open),
      scheduleOf("B", 20, [], open),
      scheduleOf("C", 30, [], open),
    ]);

    await service.publishMany(manager, { scheduleIds: ["A", "B", "C"] });

    const openingOf = (id) => noticesOf(id).filter((row) => row.type === "SELF_SIGNUP_OPENED");
    expect(openingOf("bia").map((row) => row.scheduleIds)).toEqual([["A", "B", "C"]]);
    expect(openingOf("ana").map((row) => row.scheduleIds)).toEqual([["B", "C"]]);
  });

  test("escala que não pode ser publicada volta em failed, e a já publicada não avisa de novo", async () => {
    const { service, created } = setup([
      scheduleOf("A", 10, ["ana"]),
      scheduleOf("passada", -10, ["ana"]),
      scheduleOf("outro-ministerio", 10, ["ana"], { department: { id: "dept-2", name: "Louvor" } }),
    ]);

    const result = await service.publishMany(manager, { scheduleIds: ["passada", "outro-ministerio", "A"] });
    expect(result.published).toEqual(["A"]);
    expect(result.failed.map(({ id }) => id)).toEqual(["passada", "outro-ministerio"]);
    expect(created).toHaveLength(1);

    await service.publishMany(manager, { scheduleIds: ["A"] });
    expect(created).toHaveLength(1);
  });
});

describe("aviso com várias escalas", () => {
  const schedules = Array.from({ length: 12 }, (_, index) => scheduleOf(`número ${index + 1}`, index + 1));
  const [{ message }] = onePerPerson(
    "SCHEDULE_ASSIGNED",
    schedules.map((schedule) => ({ credentialId: "ana", schedule })),
  );

  test("o texto do push cabe no limite e diz quantas ficaram de fora", () => {
    const shown = message.body.split("\n").filter((line) => line.startsWith("•")).length;
    expect(message.body.length).toBeLessThanOrEqual(255);
    expect(message.body).toContain(`e mais ${12 - shown} escalas`);
    expect(message.body).toMatch(/Confirme sua presença no app\.$/);
  });

  test("a lista do app acompanha as escalas que restaram", () => {
    const row = { id: "aviso", type: "SCHEDULE_ASSIGNED", title: message.title, body: message.body };
    const presentWith = (rest) => presentNotification({ ...row, schedules: rest.map((schedule) => ({ schedule })) });

    expect(presentWith(schedules)).toMatchObject({ title: "Você está em 12 novas escalas", schedules });
    expect(presentWith(schedules.slice(0, 2)).title).toBe("Você está em 2 novas escalas");
    expect(presentWith(schedules.slice(0, 1))).toMatchObject({
      title: "Você está em uma nova escala",
      body: expect.stringContaining("Culto número 1"),
    });
  });
});
