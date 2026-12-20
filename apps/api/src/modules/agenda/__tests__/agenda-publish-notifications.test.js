import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??=
  "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??=
  "test-credential-secret-with-more-than-32-characters";

const { ROLES } = require("../../../shared/auth/roles.js");
const { localDateOf } = require("../../../shared/time/zonedTime.js");
const {
  createNotifier,
} = require("../../notifications/notifications.notifier.js");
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
          ...event.departments.filter(
            ({ id }) => !removeDepartmentIds.includes(id),
          ),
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

    expect(recipientsOf()).toEqual([
      "escala-midia",
      "gerente-louvor",
      "gerente-midia",
      "lider-dois-ministerios",
    ]);
    const shared = created.find(
      (row) => row.credentialId === "lider-dois-ministerios",
    );
    expect(shared).toMatchObject({
      type: "AGENDA_EVENT_PUBLISHED",
      link: "/schedule",
    });
    expect(shared.body).toMatch(
      /^Vigília — .+ às 19:00\. Organize os voluntários de Mídia e Louvor\.$/,
    );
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
    expect(created.map((row) => row.credentialId)).toEqual([
      "gerente-infantil",
    ]);
  });

  test("quem publicou não recebe o próprio aviso e o link vai para a agenda enquanto não há escala", async () => {
    const { create, created, recipientsOf } = setup({ scheduled: false });
    await create({
      ...admin,
      id: "lider-dois-ministerios",
      role: ROLES.GENERAL_MANAGER,
      departmentIds: ["midia", "louvor"],
    });
    expect(recipientsOf()).toEqual([
      "escala-midia",
      "gerente-louvor",
      "gerente-midia",
    ]);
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
});
