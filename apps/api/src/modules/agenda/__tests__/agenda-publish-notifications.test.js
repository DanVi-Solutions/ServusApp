import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

const { ROLES } = require("../../../shared/auth/roles.js");
const { localDateOf } = require("../../../shared/time/zonedTime.js");
const { createNotifier } = require("../../notifications/notifications.notifier.js");
const { createAgendaService } = require("../agenda.service.js");

const DAY = 24 * 60 * 60 * 1000;
const NAMES = { midia: "Mídia", louvor: "Louvor", infantil: "Infantil" };
const MANAGERS = {
  midia: ["gerente-midia", "escala-midia", "lider-dois-ministerios"],
  louvor: ["gerente-louvor", "lider-dois-ministerios"],
  infantil: ["gerente-infantil"],
};
const admin = {
  id: "admin",
  name: "admin",
  role: ROLES.ADMINISTRATOR,
  status: "ACTIVE",
  departmentIds: [],
};

function setup({ scheduled = true } = {}) {
  let event = null;
  const departmentsOf = (ids) =>
    ids.map((id) => ({
      id,
      name: NAMES[id],
      syncedSlots: [],
      leadMinutes: 0,
    }));
  const repository = {
    create: async ({ departmentIds, ...data }) => {
      event = {
        id: "agenda-1",
        description: null,
        location: null,
        createdBy: null,
        ...data,
        departments: departmentsOf(departmentIds),
        schedules: [],
      };
      return event.id;
    },
    update: async (_id, { data, addDepartmentIds, removeDepartmentIds }) => {
      event = {
        ...event,
        ...data,
        departments: [
          ...event.departments.filter(({ id }) => !removeDepartmentIds.includes(id)),
          ...departmentsOf(addDepartmentIds),
        ],
      };
    },
    findById: async () => ({
      ...event,
      schedules: scheduled
        ? event.departments.map(({ id, name }) => ({
            id: `escala-${id}`,
            scheduleAt: event.startsAt,
            endsAt: event.endsAt,
            published: false,
            assigneeIds: [],
            credentials: [],
            assignments: [],
            department: { id, name },
          }))
        : [],
    }),
    countExistingDepartments: async (ids) => ids.length,
    listSchedulingCandidates: async () => [],
    createSchedules: async () => 0,
  };

  const created = [];
  const notifier = createNotifier({
    repository: {
      createMany: async (rows) => {
        created.push(...rows);
        return [];
      },
    },
    subscriptions: {
      findDeliverable: async () => [],
      deleteMany: async () => {},
    },
  });
  const recipients = {
    scheduleManagersOf: jest.fn(async (id) => MANAGERS[id]),
  };
  const service = createAgendaService({ repository, notifier, recipients });
  const create = (auth, overrides) =>
    service.create(auth, {
      name: "Vigília",
      date: localDateOf(new Date(Date.now() + 2 * DAY)),
      startTime: "19:00",
      endTime: "21:00",
      published: true,
      departmentIds: ["midia", "louvor"],
      ...overrides,
    });
  const recipientsOf = () => created.map((row) => row.credentialId).sort();
  return { service, create, created, recipients, recipientsOf };
}

describe("aviso de evento publicado na agenda", () => {
  test("criar já publicado avisa cada responsável uma única vez, com os seus ministérios", async () => {
    const { create, created, recipientsOf } = setup();
    await create(admin);

    expect(recipientsOf()).toEqual(["escala-midia", "gerente-louvor", "gerente-midia", "lider-dois-ministerios"]);
    const shared = created.find((row) => row.credentialId === "lider-dois-ministerios");
    expect(shared).toMatchObject({
      type: "AGENDA_EVENT_PUBLISHED",
      link: "/schedule",
    });
    expect(shared.body).toMatch(/^Vigília — .+ às 19:00\. Organize os voluntários de Mídia e Louvor\.$/);
  });

  test("rascunho não avisa ninguém; publicar depois avisa, e editar de novo não repete", async () => {
    const { service, create, created } = setup();
    await create(admin, { published: false });
    await service.update(admin, "agenda-1", { name: "Vigília de oração" });
    expect(created).toEqual([]);

    await service.update(admin, "agenda-1", { published: true });
    expect(created).toHaveLength(4);

    await service.update(admin, "agenda-1", { name: "Vigília jovem" });
    expect(created).toHaveLength(4);
  });

  test("ministério incluído em evento já publicado avisa só os responsáveis dele", async () => {
    const { service, create, created } = setup();
    await create(admin);
    created.length = 0;

    await service.update(admin, "agenda-1", {
      departmentIds: ["midia", "louvor", "infantil"],
    });
    expect(created.map((row) => row.credentialId)).toEqual(["gerente-infantil"]);
  });

  test("quem publicou não recebe o próprio aviso e o link vai para a agenda enquanto não há escala", async () => {
    const { create, created, recipientsOf } = setup({ scheduled: false });
    await create({
      ...admin,
      id: "lider-dois-ministerios",
      role: ROLES.GENERAL_MANAGER,
      departmentIds: ["midia", "louvor"],
    });
    expect(recipientsOf()).toEqual(["escala-midia", "gerente-louvor", "gerente-midia"]);
    expect(created.every((row) => row.link === "/agenda")).toBe(true);
  });

  test("falha ao buscar os responsáveis não impede a criação do evento", async () => {
    const { create, created, recipients } = setup();
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    recipients.scheduleManagersOf.mockRejectedValue(new Error("banco fora"));
    await expect(create(admin)).resolves.toMatchObject({ name: "Vigília" });
    expect(created).toEqual([]);
    log.mockRestore();
  });

  function setupBatch({ scheduledEvents = [], conflicts = [] } = {}) {
    const eventOf = (id, departmentIds, overrides = {}) => ({
      id,
      name: id,
      published: false,
      startsAt: new Date(Date.now() + 2 * DAY),
      endsAt: new Date(Date.now() + 2 * DAY + 60 * 60 * 1000),
      departments: departmentIds.map((each) => ({ id: each, name: NAMES[each] })),
      schedules: [],
      ...overrides,
    });
    const events = new Map(
      [
        eventOf("ev-1", ["midia", "louvor"]),
        eventOf("ev-2", ["midia"]),
        eventOf("ev-3", ["midia"]),
        eventOf("ev-passado", ["midia"], { endsAt: new Date(Date.now() - DAY) }),
      ].map((event) => [event.id, event]),
    );
    const repository = {
      findManyByIds: async (ids) => ids.flatMap((id) => events.get(id) ?? []),
      publishMany: jest.fn(async (ids) => {
        const drafts = ids.filter((id) => !events.get(id).published);
        for (const id of drafts) {
          const event = events.get(id);
          event.published = true;
          if (scheduledEvents.includes(id)) {
            event.schedules = event.departments.map((department) => ({ id: `${id}-${department.id}`, department }));
          }
        }
        return drafts;
      }),
      listSchedulingCandidates: async () => [],
      createSchedules: async () => 0,
      registerScheduleConflicts: async () => conflicts,
    };
    const created = [];
    const send = jest.fn(async (rows) => {
      created.push(...rows);
      return [];
    });
    const notifier = createNotifier({
      repository: { createMany: send },
      subscriptions: { findDeliverable: async () => [], deleteMany: async () => {} },
    });
    const recipients = {
      scheduleManagersOf: async (id) => MANAGERS[id],
      scheduleConflictReviewersOf: async (id) => [...MANAGERS[id], "admin"],
    };
    const service = createAgendaService({ repository, notifier, recipients });
    const publish = (eventIds, auth = admin) => service.publishMany(auth, { eventIds });
    const noticesOf = (id) => created.filter((row) => row.credentialId === id);
    return { publish, created, noticesOf };
  }

  test("publicar em lote avisa cada responsável uma vez, com o total de escalas dos seus ministérios", async () => {
    const { publish, created, noticesOf } = setupBatch({ scheduledEvents: ["ev-1", "ev-2", "ev-3"] });

    expect(await publish(["ev-1", "ev-2", "ev-3"])).toEqual({ published: ["ev-1", "ev-2", "ev-3"], failed: [] });

    expect(created).toHaveLength(4);
    expect(noticesOf("gerente-midia").map((row) => row.body)).toEqual([
      "3 escalas foram adicionadas por alterações na agenda. Organize os voluntários de Mídia.",
    ]);
    expect(noticesOf("gerente-louvor").map((row) => row.body)).toEqual([
      "1 escala foi adicionada por alterações na agenda. Organize os voluntários de Louvor.",
    ]);
    expect(noticesOf("lider-dois-ministerios").map((row) => row.body)).toEqual([
      "4 escalas foram adicionadas por alterações na agenda. Organize os voluntários de Mídia e Louvor.",
    ]);
  });

  test("conflitos do lote entram no mesmo aviso, e quem só revisa recebe um único resumo", async () => {
    const conflict = { departmentId: "midia" };
    const { publish, noticesOf } = setupBatch({ scheduledEvents: ["ev-1", "ev-2"], conflicts: [conflict, conflict] });

    await publish(["ev-1", "ev-2"]);

    expect(noticesOf("gerente-midia")).toHaveLength(1);
    expect(noticesOf("gerente-midia")[0]).toMatchObject({
      link: "/schedule?conflicts=1",
      body: expect.stringContaining("Há 2 conflitos com escalas já criadas."),
    });
    expect(noticesOf("admin")).toHaveLength(1);
    expect(noticesOf("admin")[0].type).toBe("AGENDA_SCHEDULE_CONFLICT");
  });

  test("lote fora do período das escalas avisa sobre os eventos, e republicar não avisa de novo", async () => {
    const { publish, created, noticesOf } = setupBatch();

    await publish(["ev-2", "ev-3"]);
    expect(noticesOf("gerente-midia")).toHaveLength(1);
    expect(noticesOf("gerente-midia")[0]).toMatchObject({
      link: "/agenda",
      body: expect.stringMatching(/^2 eventos foram publicados para Mídia\./),
    });

    const total = created.length;
    await publish(["ev-2", "ev-3"]);
    expect(created).toHaveLength(total);
  });

  test("evento que não pode ser publicado volta em failed sem impedir os demais", async () => {
    const { publish } = setupBatch();

    expect(await publish(["ev-passado", "ev-sumiu", "ev-2"])).toEqual({
      published: ["ev-2"],
      failed: [
        { id: "ev-passado", error: expect.stringContaining("já aconteceu") },
        { id: "ev-sumiu", error: expect.stringContaining("não encontrado") },
      ],
    });
    await expect(publish(["ev-3"], { ...admin, role: ROLES.DEPARTMENT_MANAGER })).rejects.toMatchObject({
      statusCode: 403,
    });
  });
});
