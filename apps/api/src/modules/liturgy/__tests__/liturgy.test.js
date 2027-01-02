import { describe, expect, test } from "@jest/globals";
import { Prisma } from "@prisma/client";
import { ROLES } from "../../../shared/auth/roles.js";
import { canManageLiturgy, canManageReturnScreens, canViewProgram, canViewReturnScreens } from "../liturgy.policy.js";
import { WATCH_CHANNEL, programChannel, publish as publishLive } from "../liturgy.events.js";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

const { createDepartmentsService } = require("../../departments/departments.service.js");
const { createReturnScreensService } = require("../../return-screens/return-screens.service.js");
const { createControlPresenceRegistry } = require("../liturgy.presence.js");
const { createLiturgyController } = require("../liturgy.controller.js");
const { createLiturgyService } = require("../liturgy.service.js");

const producao = { id: "dept-prod", name: "Produção", hasLiturgy: true, hasReturnScreens: false };
const telao = { id: "dept-telao", name: "Telão", hasLiturgy: false, hasReturnScreens: true };
const accessDepartments = [producao, telao];

const makeActor = (role, id, departmentIds = []) => ({ id, role, status: "ACTIVE", departmentIds });

const uniqueViolation = (column) =>
  new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "test",
    meta: { target: [column] },
  });

function setupFixture() {
  let currentTime = new Date("2026-12-13T21:00:00.000Z");
  let nextId = 1;
  const events = [];

  const agendaEvents = new Map([
    [
      "agenda-1",
      {
        id: "agenda-1",
        name: "Culto de Domingo",
        startsAt: new Date("2026-12-13T21:00:00.000Z"),
        endsAt: new Date("2026-12-13T23:00:00.000Z"),
      },
    ],
  ]);
  const screens = new Map([
    [
      "screen-templo",
      {
        id: "screen-templo",
        name: "Retorno Templo",
        token: "token-templo-0000000",
        createdAt: currentTime,
        updatedAt: currentTime,
      },
    ],
    [
      "screen-anexo",
      {
        id: "screen-anexo",
        name: "Retorno Anexo",
        token: "token-anexo-00000000",
        createdAt: currentTime,
        updatedAt: currentTime,
      },
    ],
  ]);
  const credentials = new Map([
    ["vol", { id: "vol", name: "Voluntário", username: "vol", role: ROLES.VOLUNTEER, departments: [] }],
  ]);
  const programs = new Map();

  const hydrate = (row) =>
    row
      ? {
          ...row,
          agendaEvent: row.agendaEventId ? { ...agendaEvents.get(row.agendaEventId) } : null,
          returnScreen: row.returnScreenId
            ? { id: row.returnScreenId, name: screens.get(row.returnScreenId).name }
            : null,
          viewers: [...row.viewers].map((credentialId) => ({ credentialId })),
          blocks: [...row.blocks].sort((a, b) => a.position - b.position).map((b) => ({ ...b })),
          _count: { runs: row.runs.length },
        }
      : null;

  const withPrograms = (screen) =>
    screen
      ? {
          ...screen,
          liturgies: [...programs.values()].filter((p) => p.returnScreenId === screen.id).map(hydrate),
        }
      : null;

  const liturgyRepository = {
    async findAccessDepartments() {
      return accessDepartments;
    },
    async listPrograms({ viewerId }) {
      return [...programs.values()].filter((p) => !viewerId || p.viewers.has(viewerId)).map(hydrate);
    },
    async findProgram(id) {
      return hydrate(programs.get(id));
    },
    async listAutoAdvancing() {
      return [...programs.values()].filter((p) => p.autoAdvance && p.timerStatus === "RUNNING").map(hydrate);
    },
    async listAgendaOptions() {
      const used = new Set([...programs.values()].map((p) => p.agendaEventId));
      return [...agendaEvents.values()].filter((event) => !used.has(event.id));
    },
    async findAgendaEvent(id) {
      const event = agendaEvents.get(id);
      if (!event) return null;
      const liturgy = [...programs.values()].find((p) => p.agendaEventId === id);
      return { ...event, liturgy: liturgy ? { id: liturgy.id } : null };
    },
    async findScreenWithPrograms(id) {
      return withPrograms(screens.get(id));
    },
    async listScreensWithPrograms() {
      return [...screens.values()].map(withPrograms);
    },
    withScreenLock(screenId, work) {
      return work(liturgyRepository);
    },
    async createProgram(data) {
      if (data.agendaEventId && [...programs.values()].some((p) => p.agendaEventId === data.agendaEventId)) {
        throw uniqueViolation("agenda_event_id");
      }
      const row = {
        id: `prog-${nextId++}`,
        agendaEventId: null,
        returnScreenId: null,
        screenLeadMinutes: 0,
        timerStatus: "IDLE",
        activeBlockId: null,
        blockStartedAt: null,
        blockElapsedSeconds: 0,
        autoAdvance: false,
        controlRevision: 0,
        controlStartedAt: null,
        lastTransition: null,
        finishedAt: null,
        displayFocus: "TIMER",
        noticeText: null,
        noticeSentAt: null,
        createdAt: currentTime,
        updatedAt: currentTime,
        blocks: [],
        runs: [],
        viewers: new Set(),
        ...data,
      };
      programs.set(row.id, row);
      return hydrate(row);
    },
    async updateProgram(id, data) {
      const row = programs.get(id);
      const { controlRevision, ...rest } = data;
      Object.assign(row, rest, { updatedAt: currentTime });
      if (controlRevision?.increment) row.controlRevision += controlRevision.increment;
      return hydrate(row);
    },
    async updateProgramTimer(id, data, { blockChanges = [], expectedRevision }) {
      const row = programs.get(id);
      if (row.controlRevision !== expectedRevision) return null;
      for (const { blockId, varianceSeconds, elapsedSeconds } of blockChanges) {
        Object.assign(
          row.blocks.find((b) => b.id === blockId),
          { varianceSeconds, elapsedSeconds },
        );
      }
      Object.assign(row, data, { updatedAt: currentTime, controlRevision: row.controlRevision + 1 });
      return hydrate(row);
    },
    async deleteProgram(id) {
      programs.delete(id);
    },
    async listEndedPrograms(endedBefore) {
      const endOf = (p) => agendaEvents.get(p.agendaEventId)?.endsAt ?? p.endsAt;
      return [...programs.values()]
        .filter((p) => !["RUNNING", "PAUSED"].includes(p.timerStatus) && endOf(p) <= endedBefore)
        .map(hydrate);
    },
    async deleteEndedProgram(id, { expectedRevision }) {
      return programs.get(id)?.controlRevision === expectedRevision && programs.delete(id);
    },
    async finishProgram(id, { data, run, expectedRevision }) {
      const row = programs.get(id);
      if (row.controlRevision !== expectedRevision) return null;
      Object.assign(row, data, { updatedAt: currentTime, controlRevision: row.controlRevision + 1, blocks: [] });
      const runId = `run-${nextId++}`;
      row.runs.unshift({ ...run, id: runId, blocks: run.blocks.map((b) => ({ id: `${runId}-${b.position}`, ...b })) });
      return hydrate(row);
    },
    async listRuns(id) {
      return programs.get(id).runs;
    },
    async findRun(id, runId) {
      return programs.get(id).runs.find((run) => run.id === runId) ?? null;
    },
    async replaceBlocks(id, blocks, { expectedRevision }) {
      const row = programs.get(id);
      if (row.controlRevision !== expectedRevision) return null;
      row.controlRevision += 1;
      row.blocks = blocks.map((b) => ({
        id: `block-${nextId++}`,
        liturgyId: id,
        elapsedSeconds: null,
        varianceSeconds: null,
        ...b,
      }));
      return hydrate(row);
    },
    async appendBlocks(id, blocks, { expectedRevision }) {
      const row = programs.get(id);
      if (row.controlRevision !== expectedRevision) return null;
      row.controlRevision += 1;
      const startPosition = row.blocks.reduce((acc, b) => Math.max(acc, b.position), -1) + 1;
      row.blocks.push(
        ...blocks.map((b, index) => ({
          id: `block-${nextId++}`,
          liturgyId: id,
          elapsedSeconds: null,
          varianceSeconds: null,
          ...b,
          position: startPosition + index,
        })),
      );
      return hydrate(row);
    },
    async createBlock(liturgyId, data) {
      const row = programs.get(liturgyId);
      const maxPos = row.blocks.reduce((acc, b) => Math.max(acc, b.position), -1);
      row.blocks.push({
        id: `block-${nextId++}`,
        liturgyId,
        position: maxPos + 1,
        elapsedSeconds: null,
        varianceSeconds: null,
        ...data,
      });
      return hydrate(row);
    },
    async findBlockById(blockId) {
      for (const row of programs.values()) {
        const found = row.blocks.find((b) => b.id === blockId);
        if (found) return { ...found };
      }
      return null;
    },
    async updateBlock(liturgyId, blockId, data) {
      const row = programs.get(liturgyId);
      Object.assign(
        row.blocks.find((b) => b.id === blockId),
        data,
      );
      return hydrate(row);
    },
    async deleteBlock(liturgyId, blockId) {
      const row = programs.get(liturgyId);
      row.blocks = row.blocks.filter((b) => b.id !== blockId);
      return hydrate(row);
    },
    async reorderBlocks(liturgyId, blockIds, { expectedRevision }) {
      const row = programs.get(liturgyId);
      if (row.controlRevision !== expectedRevision) return null;
      row.controlRevision += 1;
      row.lastTransition = null;
      blockIds.forEach((id, index) => {
        row.blocks.find((b) => b.id === id).position = index;
      });
      return hydrate(row);
    },
    async listViewerCandidates() {
      return [...credentials.values()];
    },
    async findActiveCredential(id) {
      return credentials.get(id) ?? null;
    },
    async findPresenceProfile(id) {
      return credentials.get(id) ?? null;
    },
    async addViewer(liturgyId, credentialId) {
      programs.get(liturgyId).viewers.add(credentialId);
    },
    async removeViewer(liturgyId, credentialId) {
      programs.get(liturgyId).viewers.delete(credentialId);
    },
  };

  const screensRepository = {
    async list() {
      return [...screens.values()].map(withPrograms);
    },
    async findById(id) {
      return withPrograms(screens.get(id));
    },
    async findByToken(token) {
      return withPrograms([...screens.values()].find((s) => s.token === token));
    },
    async create(data) {
      if ([...screens.values()].some((s) => s.name === data.name)) throw uniqueViolation("name");
      const screen = { id: `screen-${nextId++}`, createdAt: currentTime, updatedAt: currentTime, ...data };
      screens.set(screen.id, screen);
      return withPrograms(screen);
    },
    async update(id, data) {
      Object.assign(screens.get(id), data);
      return withPrograms(screens.get(id));
    },
    async delete(id) {
      screens.delete(id);
      for (const row of programs.values()) {
        if (row.returnScreenId === id) row.returnScreenId = null;
      }
    },
  };

  const publish = (channel, event, payload) => events.push({ channel, event, payload });
  const now = () => currentTime;
  const notifications = [];
  const notifier = {
    to: async (credentialIds, message, options) => notifications.push({ credentialIds, message, options }),
  };

  const scheduled = [];
  const scheduleOnce = (work, delayMs) => {
    const entry = { work, dueAt: currentTime.getTime() + delayMs };
    scheduled.push(entry);
    return () => {
      if (scheduled.includes(entry)) scheduled.splice(scheduled.indexOf(entry), 1);
    };
  };
  const createService = () =>
    createLiturgyService({
      repository: liturgyRepository,
      now,
      publish,
      countDisplays: () => 1,
      notifier,
      scheduleOnce,
    });

  return {
    events,
    notifications,
    scheduled,
    repository: liturgyRepository,
    service: createService(),
    createService,
    async runScheduled() {
      const due = scheduled.filter((entry) => entry.dueAt <= currentTime.getTime());
      for (const entry of due) {
        scheduled.splice(scheduled.indexOf(entry), 1);
        await entry.work();
      }
    },
    screensService: createReturnScreensService({
      repository: screensRepository,
      accessRepository: liturgyRepository,
      now,
      publish,
      createToken: () => `token-${nextId++}-abcdefghijkl`,
      countDisplays: (channel) => (channel === "screen:screen-templo" ? 2 : 0),
    }),
    advanceTo(iso) {
      currentTime = new Date(iso);
    },
    advanceSeconds(seconds) {
      currentTime = new Date(currentTime.getTime() + seconds * 1000);
    },
    advanceMs(ms) {
      currentTime = new Date(currentTime.getTime() + ms);
    },
    lastScreenFeed(screenId) {
      return events.filter((e) => e.channel === `screen:${screenId}`).at(-1)?.payload;
    },
  };
}

const programmer = makeActor(ROLES.VOLUNTEER, "vol-prod", [producao.id]);
const outsider = makeActor(ROLES.VOLUNTEER, "vol");

const standalone = (name, startsAt, endsAt, extra = {}) => ({ name, startsAt, endsAt, ...extra });

describe("liturgy.policy", () => {
  test("programação: admins e devs sempre gerenciam; líder geral e demais papéis só se participarem do ministério com hasLiturgy", () => {
    expect(canManageLiturgy(makeActor(ROLES.DEVELOPER, "dev"), null)).toBe(true);
    expect(canManageLiturgy(makeActor(ROLES.ADMINISTRATOR, "adm"), producao)).toBe(true);
    expect(canManageLiturgy(makeActor(ROLES.GENERAL_MANAGER, "gm", [producao.id]), producao)).toBe(true);
    expect(canManageLiturgy(makeActor(ROLES.GENERAL_MANAGER, "gm-telao", [telao.id]), producao)).toBe(false);
    expect(canManageLiturgy(makeActor(ROLES.GENERAL_MANAGER, "gm-fora", ["dept-louvor"]), producao)).toBe(false);
    expect(canManageLiturgy(makeActor(ROLES.GENERAL_MANAGER, "gm-sem"), producao)).toBe(false);
    expect(canManageLiturgy(programmer, producao)).toBe(true);
    expect(canManageLiturgy(makeActor(ROLES.SCHEDULER_MANAGER, "esc-prod", [producao.id]), producao)).toBe(true);
    expect(canManageLiturgy(makeActor(ROLES.DEPARTMENT_MANAGER, "mgr", [telao.id]), producao)).toBe(false);
    expect(canManageLiturgy(makeActor(ROLES.VOLUNTEER, "vol-louvor", ["dept-louvor"]), producao)).toBe(false);
  });

  test("espectador só acompanha as programações em que foi incluído", () => {
    const program = { viewers: [{ credentialId: "vol" }] };
    expect(canViewProgram(outsider, producao, program)).toBe(true);
    expect(canViewProgram(outsider, producao, { viewers: [] })).toBe(false);
    expect(canViewProgram(programmer, producao, { viewers: [] })).toBe(true);
  });

  test("telas de retorno: admins e devs sempre acessam; líder geral e demais papéis dependem do ministério", () => {
    expect(canViewReturnScreens(makeActor(ROLES.DEVELOPER, "dev"), [])).toBe(true);
    expect(canViewReturnScreens(makeActor(ROLES.ADMINISTRATOR, "adm"), [])).toBe(true);
    expect(canManageReturnScreens(makeActor(ROLES.DEVELOPER, "dev"), [])).toBe(true);
    expect(canManageReturnScreens(makeActor(ROLES.ADMINISTRATOR, "adm"), [])).toBe(true);

    expect(canViewReturnScreens(programmer, accessDepartments)).toBe(true);
    expect(canViewReturnScreens(makeActor(ROLES.VOLUNTEER, "vol-telao", [telao.id]), accessDepartments)).toBe(true);
    expect(canViewReturnScreens(makeActor(ROLES.VOLUNTEER, "vol-louvor", ["dept-louvor"]), accessDepartments)).toBe(
      false,
    );
    expect(canViewReturnScreens(makeActor(ROLES.GENERAL_MANAGER, "gm-telao", [telao.id]), accessDepartments)).toBe(
      true,
    );
    expect(canViewReturnScreens(makeActor(ROLES.GENERAL_MANAGER, "gm-fora", ["dept-louvor"]), accessDepartments)).toBe(
      false,
    );
    expect(canViewReturnScreens(makeActor(ROLES.GENERAL_MANAGER, "gm-sem"), accessDepartments)).toBe(false);

    const withoutLiturgy = [{ ...producao, hasLiturgy: false }, telao];
    expect(canViewReturnScreens(makeActor(ROLES.VOLUNTEER, "vol-telao", [telao.id]), withoutLiturgy)).toBe(false);
    expect(canViewReturnScreens(makeActor(ROLES.GENERAL_MANAGER, "gm-telao", [telao.id]), withoutLiturgy)).toBe(false);
    expect(canViewReturnScreens(makeActor(ROLES.ADMINISTRATOR, "adm"), withoutLiturgy)).toBe(true);
    expect(canViewReturnScreens(makeActor(ROLES.DEVELOPER, "dev"), withoutLiturgy)).toBe(true);

    expect(canManageReturnScreens(programmer, accessDepartments)).toBe(false);
    expect(
      canManageReturnScreens(makeActor(ROLES.SCHEDULER_MANAGER, "esc-prod", [producao.id]), accessDepartments),
    ).toBe(false);
    expect(
      canManageReturnScreens(makeActor(ROLES.DEPARTMENT_MANAGER, "mgr-prod", [producao.id]), accessDepartments),
    ).toBe(true);
    expect(
      canManageReturnScreens(
        makeActor(ROLES.GENERAL_MANAGER, "gm-prod", ["dept-louvor", producao.id]),
        accessDepartments,
      ),
    ).toBe(true);
    expect(canManageReturnScreens(makeActor(ROLES.GENERAL_MANAGER, "gm-telao", [telao.id]), accessDepartments)).toBe(
      false,
    );
    expect(
      canManageReturnScreens(makeActor(ROLES.DEPARTMENT_MANAGER, "mgr-telao", [telao.id]), accessDepartments),
    ).toBe(false);
  });
});

describe("programação", () => {
  test("reserva a tela no período com antecedência e barra reservas sobrepostas", async () => {
    const { service, screensService, lastScreenFeed } = setupFixture();

    const { program } = await service.create(programmer, {
      agendaEventId: "agenda-1",
      returnScreenId: "screen-templo",
      screenLeadMinutes: 60,
    });
    expect(program).toMatchObject({
      name: "Culto de Domingo",
      endsAt: new Date("2026-12-13T23:00:00.000Z"),
      status: "RESERVED",
      screenLeadMinutes: 60,
      returnScreen: {
        id: "screen-templo",
        inUse: true,
        connectedDisplays: 1,
        reservation: { from: new Date("2026-12-13T20:00:00.000Z"), until: new Date("2026-12-13T23:00:00.000Z") },
      },
    });
    expect(lastScreenFeed("screen-templo").program).toMatchObject({ name: "Culto de Domingo" });

    await expect(service.create(programmer, { agendaEventId: "agenda-1" })).rejects.toMatchObject({ statusCode: 409 });
    await expect(
      service.create(
        programmer,
        standalone("Jovens", "2026-12-13T22:00:00.000Z", "2026-12-13T23:30:00.000Z", {
          returnScreenId: "screen-templo",
        }),
      ),
    ).rejects.toMatchObject({ statusCode: 409 });
    await expect(
      service.create(
        programmer,
        standalone("Jovens", "2026-12-13T23:30:00.000Z", "2026-12-14T00:30:00.000Z", {
          returnScreenId: "screen-templo",
          screenLeadMinutes: 60,
        }),
      ),
    ).rejects.toMatchObject({ statusCode: 409 });

    const after = await service.create(
      programmer,
      standalone("Jovens", "2026-12-13T23:00:00.000Z", "2026-12-14T00:30:00.000Z", { returnScreenId: "screen-templo" }),
    );
    expect(after.program.returnScreen).toMatchObject({ id: "screen-templo", inUse: false });

    const { items } = await screensService.list(programmer);
    const templo = items.find((s) => s.id === "screen-templo");
    expect(templo).toMatchObject({ status: "IN_USE", program: { id: program.id }, connectedDisplays: 2 });
    expect(templo.reservations.map((r) => r.name)).toEqual(["Culto de Domingo", "Jovens"]);
    expect(items.find((s) => s.id === "screen-anexo")).toMatchObject({
      status: "FREE",
      program: null,
      reservations: [],
    });
  });

  test("a tela só passa a exibir a programação quando o período reservado começa", async () => {
    const { service, screensService, advanceTo, lastScreenFeed } = setupFixture();
    await service.create(
      programmer,
      standalone("Vigília", "2026-12-14T02:00:00.000Z", "2026-12-14T04:00:00.000Z", {
        returnScreenId: "screen-anexo",
        screenLeadMinutes: 30,
      }),
    );

    expect(lastScreenFeed("screen-anexo")).toMatchObject({
      program: null,
      nextReservation: { name: "Vigília", from: new Date("2026-12-14T01:30:00.000Z") },
    });
    let { items } = await screensService.list(programmer);
    expect(items.find((s) => s.id === "screen-anexo")).toMatchObject({
      status: "FREE",
      reservations: [{ name: "Vigília" }],
    });

    await service.refreshScreenFeeds();
    advanceTo("2026-12-14T01:31:00.000Z");
    expect(await service.refreshScreenFeeds()).toBe(1);
    expect(lastScreenFeed("screen-anexo").program).toMatchObject({ name: "Vigília" });
    expect(await service.refreshScreenFeeds()).toBe(0);

    advanceTo("2026-12-14T04:01:00.000Z");
    await service.refreshScreenFeeds();
    expect(lastScreenFeed("screen-anexo").program).toBeNull();
    ({ items } = await screensService.list(programmer));
    expect(items.find((s) => s.id === "screen-anexo")).toMatchObject({ status: "FREE", reservations: [] });
  });

  test("culto avulso pode ser renomeado, trocar de tela e liberar a anterior", async () => {
    const { service, lastScreenFeed } = setupFixture();
    const { program } = await service.create(
      programmer,
      standalone("Vigília", "2026-12-13T21:30:00.000Z", "2026-12-13T22:30:00.000Z", {
        returnScreenId: "screen-templo",
        screenLeadMinutes: 60,
      }),
    );
    expect(lastScreenFeed("screen-templo").program).toMatchObject({ name: "Vigília" });

    const moved = await service.update(programmer, program.id, {
      name: "Vigília de Natal",
      returnScreenId: "screen-anexo",
    });
    expect(moved.program).toMatchObject({ name: "Vigília de Natal", returnScreen: { id: "screen-anexo" } });
    expect(lastScreenFeed("screen-templo").program).toBeNull();
    expect(lastScreenFeed("screen-anexo").program).toMatchObject({ name: "Vigília de Natal" });

    await expect(
      service.update(programmer, program.id, { startsAt: "2026-12-13T23:00:00.000Z" }),
    ).rejects.toMatchObject({ statusCode: 400 });

    const released = await service.update(programmer, program.id, { returnScreenId: null });
    expect(released.program).toMatchObject({ returnScreen: null, screenLeadMinutes: 0 });
    expect(lastScreenFeed("screen-anexo").program).toBeNull();
  });

  test("controle ao vivo: inicia, ajusta, reinicia o bloco, avança e encerra", async () => {
    const { service, advanceSeconds } = setupFixture();
    const { program } = await service.create(programmer, {
      agendaEventId: "agenda-1",
      returnScreenId: "screen-templo",
    });
    await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 1200 });
    const withBlocks = await service.createBlock(programmer, program.id, { title: "Palavra", durationSeconds: 2400 });
    const [louvor, palavra] = withBlocks.program.blocks;

    let res = await service.controlTimer(programmer, program.id, { action: "START" });
    expect(res.program).toMatchObject({
      status: "LIVE",
      timerStatus: "PAUSED",
      activeBlockId: louvor.id,
      blockElapsedSeconds: 0,
    });

    advanceSeconds(30);
    expect((await service.getById(programmer, program.id)).program.blockElapsedSeconds).toBe(0);

    res = await service.controlTimer(programmer, program.id, { action: "RESUME" });
    expect(res.program).toMatchObject({ status: "LIVE", timerStatus: "RUNNING", activeBlockId: louvor.id });

    advanceSeconds(100);
    res = await service.controlTimer(programmer, program.id, { action: "PAUSE" });
    expect(res.program.blockElapsedSeconds).toBe(100);

    res = await service.controlTimer(programmer, program.id, { action: "ADJUST", deltaSeconds: 60 });
    expect(res.program.blockElapsedSeconds).toBe(40);

    res = await service.controlTimer(programmer, program.id, { action: "RESTART_BLOCK" });
    expect(res.program).toMatchObject({ timerStatus: "PAUSED", blockElapsedSeconds: 0, activeBlockId: louvor.id });

    res = await service.controlTimer(programmer, program.id, { action: "NEXT" });
    expect(res.program.activeBlockId).toBe(palavra.id);

    res = await service.controlTimer(programmer, program.id, { action: "NEXT" });
    expect(res.program).toMatchObject({ status: "RESERVED", activeBlockId: null, blocks: [], runCount: 1 });
    expect(res.program.screenReleaseAt).toEqual(new Date("2026-12-13T23:00:00.000Z"));
    expect(res.program.returnScreen).toMatchObject({ id: "screen-templo", inUse: true });
  });

  test("dois controladores na mesma revisão: só a primeira ação vale", async () => {
    const { service, repository } = setupFixture();
    const { program } = await service.create(
      programmer,
      standalone("Culto", "2026-12-13T21:00:00.000Z", "2026-12-13T23:00:00.000Z"),
    );
    await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 600 });
    await service.createBlock(programmer, program.id, { title: "Palavra", durationSeconds: 600 });
    const withThird = await service.createBlock(programmer, program.id, { title: "Ceia", durationSeconds: 600 });
    const [louvor, palavra] = withThird.program.blocks;

    const started = await service.controlTimer(programmer, program.id, { action: "START" });
    const seen = started.program.controlRevision;
    expect(started.program.activeBlockId).toBe(louvor.id);

    const first = await service.controlTimer(programmer, program.id, { action: "NEXT", expectedRevision: seen });
    expect(first.program).toMatchObject({ activeBlockId: palavra.id, controlRevision: seen + 1 });
    await expect(
      service.controlTimer(programmer, program.id, { action: "NEXT", expectedRevision: seen }),
    ).rejects.toMatchObject({ statusCode: 409, details: { reason: "CONTROL_REVISION_CHANGED" } });
    await expect(
      service.controlTimer(programmer, program.id, { action: "ADJUST", deltaSeconds: 60, expectedRevision: seen }),
    ).rejects.toMatchObject({ statusCode: 409 });

    const racing = repository.updateProgramTimer;
    repository.updateProgramTimer = async (id, data, options) => {
      await racing(id, { blockElapsedSeconds: 5 }, { expectedRevision: options.expectedRevision });
      return racing(id, data, options);
    };
    await expect(service.controlTimer(programmer, program.id, { action: "NEXT" })).rejects.toMatchObject({
      statusCode: 409,
    });
    repository.updateProgramTimer = racing;

    const current = await service.getById(programmer, program.id);
    expect(current.program.activeBlockId).toBe(palavra.id);
  });

  test("registra atraso e adiantamento de cada bloco concluído", async () => {
    const { service, advanceSeconds } = setupFixture();
    const { program } = await service.create(
      programmer,
      standalone("Culto", "2026-12-13T21:00:00.000Z", "2026-12-13T23:00:00.000Z"),
    );
    await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 600 });
    await service.createBlock(programmer, program.id, { title: "Palavra", durationSeconds: 1200 });
    const variances = (res) => res.program.blocks.map((block) => block.varianceSeconds);

    await service.controlTimer(programmer, program.id, { action: "START" });
    await service.controlTimer(programmer, program.id, { action: "RESUME" });
    advanceSeconds(660);
    let res = await service.controlTimer(programmer, program.id, { action: "NEXT" });
    expect(variances(res)).toEqual([60, null]);

    advanceSeconds(300);
    res = await service.controlTimer(programmer, program.id, { action: "PREVIOUS" });
    expect(variances(res)).toEqual([null, null]);
    expect(res.program.blockElapsedSeconds).toBe(960);

    await service.controlTimer(programmer, program.id, { action: "RESTART_BLOCK" });
    advanceSeconds(500);
    res = await service.controlTimer(programmer, program.id, { action: "NEXT" });
    expect(variances(res)).toEqual([-100, null]);

    advanceSeconds(1300);
    await service.controlTimer(programmer, program.id, { action: "FINISH" });
    const { items } = await service.listHistory(programmer, program.id);
    expect(items[0].blocks.map((block) => block.varianceSeconds)).toEqual([-100, 100]);
    expect(items[0]).toMatchObject({ plannedSeconds: 1800, varianceSeconds: 0 });
  });

  test("voltar ao bloco anterior soma o tempo passado no bloco da frente e só zera com RESTART_BLOCK", async () => {
    const { service, advanceSeconds } = setupFixture();
    const { program } = await service.create(
      programmer,
      standalone("Culto", "2026-12-13T21:00:00.000Z", "2026-12-13T23:00:00.000Z"),
    );
    await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 900 });
    await service.createBlock(programmer, program.id, { title: "Oferta", durationSeconds: 600 });
    const [louvor, oferta] = (await service.getById(programmer, program.id)).program.blocks;

    await service.controlTimer(programmer, program.id, { action: "START" });
    await service.controlTimer(programmer, program.id, { action: "RESUME" });
    advanceSeconds(120);
    await service.controlTimer(programmer, program.id, { action: "NEXT" });

    advanceSeconds(60);
    let res = await service.controlTimer(programmer, program.id, { action: "PREVIOUS" });
    expect(res.program).toMatchObject({ activeBlockId: louvor.id, blockElapsedSeconds: 180 });

    res = await service.controlTimer(programmer, program.id, { action: "PREVIOUS" });
    expect(res.program).toMatchObject({ activeBlockId: louvor.id, blockElapsedSeconds: 180 });

    res = await service.controlTimer(programmer, program.id, { action: "SELECT", blockId: louvor.id });
    expect(res.program).toMatchObject({ activeBlockId: louvor.id, blockElapsedSeconds: 180 });

    advanceSeconds(20);
    res = await service.controlTimer(programmer, program.id, { action: "NEXT" });
    expect(res.program).toMatchObject({ activeBlockId: oferta.id, blockElapsedSeconds: 0 });

    advanceSeconds(60);
    res = await service.controlTimer(programmer, program.id, { action: "PREVIOUS" });
    expect(res.program).toMatchObject({ activeBlockId: louvor.id, blockElapsedSeconds: 260 });

    res = await service.controlTimer(programmer, program.id, { action: "RESTART_BLOCK" });
    expect(res.program).toMatchObject({ activeBlockId: louvor.id, blockElapsedSeconds: 0 });
  });

  test("missclick de volta (< 15s) restaura bloco anterior e retoma o atual sem perder tempo", async () => {
    const { service, advanceSeconds } = setupFixture();
    const { program } = await service.create(
      programmer,
      standalone("Culto", "2026-12-13T21:00:00.000Z", "2026-12-13T23:00:00.000Z"),
    );
    await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 900 });
    await service.createBlock(programmer, program.id, { title: "Oferta", durationSeconds: 600 });
    const [louvor, oferta] = (await service.getById(programmer, program.id)).program.blocks;

    await service.controlTimer(programmer, program.id, { action: "START" });
    await service.controlTimer(programmer, program.id, { action: "RESUME" });
    advanceSeconds(900);
    let res = await service.controlTimer(programmer, program.id, { action: "NEXT" });
    expect(res.program.blocks[0]).toMatchObject({ elapsedSeconds: 900, varianceSeconds: 0 });
    expect(res.program.hasTransitionSnapshot).toBe(true);

    advanceSeconds(240);
    res = await service.controlTimer(programmer, program.id, { action: "PREVIOUS" });
    expect(res.program).toMatchObject({
      activeBlockId: louvor.id,
      blockElapsedSeconds: 1140,
      hasTransitionSnapshot: true,
    });

    advanceSeconds(2);
    res = await service.controlTimer(programmer, program.id, { action: "NEXT" });
    expect(res.program).toMatchObject({
      activeBlockId: oferta.id,
      blockElapsedSeconds: 242,
      hasTransitionSnapshot: false,
    });
    expect(res.program.blocks[0]).toMatchObject({ elapsedSeconds: 900, varianceSeconds: 0 });
  });

  test("interagir com o bloco (PAUSE/ADJUST) limpa o snapshot de missclick", async () => {
    const { service, advanceSeconds } = setupFixture();
    const { program } = await service.create(
      programmer,
      standalone("Culto", "2026-12-13T21:00:00.000Z", "2026-12-13T23:00:00.000Z"),
    );
    await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 900 });
    await service.createBlock(programmer, program.id, { title: "Oferta", durationSeconds: 600 });
    const [louvor, oferta] = (await service.getById(programmer, program.id)).program.blocks;

    await service.controlTimer(programmer, program.id, { action: "START" });
    await service.controlTimer(programmer, program.id, { action: "RESUME" });
    advanceSeconds(900);
    await service.controlTimer(programmer, program.id, { action: "NEXT" });
    advanceSeconds(120);
    await service.controlTimer(programmer, program.id, { action: "PREVIOUS" });

    await service.controlTimer(programmer, program.id, { action: "PAUSE" });
    await service.controlTimer(programmer, program.id, { action: "RESUME" });
    const res = await service.controlTimer(programmer, program.id, { action: "NEXT" });
    expect(res.program).toMatchObject({ activeBlockId: oferta.id, blockElapsedSeconds: 0 });
    expect(res.program.blocks.find((b) => b.id === louvor.id)).toMatchObject({
      elapsedSeconds: 1020,
      varianceSeconds: 120,
    });
  });

  test("editar a duração de um bloco concluído atualiza variância sem distorcer elapsedSeconds ao voltar", async () => {
    const { service, advanceSeconds } = setupFixture();
    const { program } = await service.create(
      programmer,
      standalone("Culto", "2026-12-13T21:00:00.000Z", "2026-12-13T23:00:00.000Z"),
    );
    await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 900 });
    await service.createBlock(programmer, program.id, { title: "Oferta", durationSeconds: 600 });
    const [louvor] = (await service.getById(programmer, program.id)).program.blocks;

    await service.controlTimer(programmer, program.id, { action: "START" });
    await service.controlTimer(programmer, program.id, { action: "RESUME" });
    advanceSeconds(600);
    await service.controlTimer(programmer, program.id, { action: "NEXT" });

    let res = await service.updateBlock(programmer, program.id, louvor.id, { durationSeconds: 1200 });
    expect(res.program.blocks[0]).toMatchObject({ elapsedSeconds: 600, varianceSeconds: -600 });

    advanceSeconds(30);
    res = await service.controlTimer(programmer, program.id, { action: "PREVIOUS" });
    expect(res.program).toMatchObject({ activeBlockId: louvor.id, blockElapsedSeconds: 630 });
  });

  test("ir e voltar rapidamente entre blocos preserva os milissegundos e continua contando o tempo", async () => {
    const { service, advanceMs } = setupFixture();
    const { program } = await service.create(
      programmer,
      standalone("Culto", "2026-12-13T21:00:00.000Z", "2026-12-13T23:00:00.000Z"),
    );
    await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 900 });
    await service.createBlock(programmer, program.id, { title: "Oferta", durationSeconds: 600 });
    const [louvor] = (await service.getById(programmer, program.id)).program.blocks;

    await service.controlTimer(programmer, program.id, { action: "START" });
    await service.controlTimer(programmer, program.id, { action: "RESUME" });

    for (let i = 0; i < 3; i += 1) {
      advanceMs(400);
      await service.controlTimer(programmer, program.id, { action: "NEXT" });
      advanceMs(400);
      await service.controlTimer(programmer, program.id, { action: "PREVIOUS" });
    }

    advanceMs(600);
    const paused = await service.controlTimer(programmer, program.id, { action: "PAUSE" });
    expect(paused.program).toMatchObject({ activeBlockId: louvor.id, blockElapsedSeconds: 3 });
  });

  test("não inicia uma programação enquanto outra está ao vivo na mesma tela", async () => {
    const { service } = setupFixture();
    const { program } = await service.create(programmer, {
      agendaEventId: "agenda-1",
      returnScreenId: "screen-templo",
    });
    await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 600 });
    await service.controlTimer(programmer, program.id, { action: "START" });

    const later = await service.create(
      programmer,
      standalone("Ensaio", "2026-12-14T12:00:00.000Z", "2026-12-14T13:00:00.000Z", { returnScreenId: "screen-templo" }),
    );
    await service.createBlock(programmer, later.program.id, { title: "Ensaio", durationSeconds: 600 });
    await expect(service.controlTimer(programmer, later.program.id, { action: "START" })).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  test("aviso e foco no relógio chegam à tela de retorno", async () => {
    const { service, lastScreenFeed } = setupFixture();
    const { program } = await service.create(programmer, {
      agendaEventId: "agenda-1",
      returnScreenId: "screen-templo",
    });

    await service.sendNotice(programmer, program.id, { text: "Encerrar em 2 minutos" });
    expect(lastScreenFeed("screen-templo").program.notice).toMatchObject({ text: "Encerrar em 2 minutos" });

    await service.update(programmer, program.id, { displayFocus: "CLOCK" });
    expect(lastScreenFeed("screen-templo").program.displayFocus).toBe("CLOCK");

    await service.clearNotice(programmer, program.id);
    expect(lastScreenFeed("screen-templo").program.notice).toBeNull();
  });

  test("encerrada antes do fim previsto, a tela fica reservada até o horário final, sem liberação manual", async () => {
    const { service, advanceTo, lastScreenFeed } = setupFixture();
    const { program } = await service.create(programmer, {
      agendaEventId: "agenda-1",
      returnScreenId: "screen-templo",
    });
    await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 600 });
    await service.controlTimer(programmer, program.id, { action: "START" });
    const finished = await service.controlTimer(programmer, program.id, { action: "FINISH" });
    expect(finished.program.screenReleaseAt).toEqual(new Date("2026-12-13T23:00:00.000Z"));

    advanceTo("2026-12-13T22:59:00.000Z");
    await expect(service.update(programmer, program.id, { returnScreenId: null })).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(
      service.create(
        programmer,
        standalone("Culto extra", "2026-12-13T22:00:00.000Z", "2026-12-13T23:30:00.000Z", {
          returnScreenId: "screen-templo",
        }),
      ),
    ).rejects.toMatchObject({ statusCode: 409 });

    advanceTo("2026-12-13T23:00:00.000Z");
    await service.refreshScreenFeeds();
    expect(lastScreenFeed("screen-templo").program).toBeNull();
  });

  async function setupOverrun() {
    const fixture = setupFixture();
    const { service, advanceTo } = fixture;
    const late = await service.create(programmer, { agendaEventId: "agenda-1", returnScreenId: "screen-templo" });
    const next = await service.create(
      programmer,
      standalone("Jovens", "2026-12-13T23:00:00.000Z", "2026-12-14T01:00:00.000Z", { returnScreenId: "screen-templo" }),
    );
    for (const { program } of [late, next]) {
      await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 600 });
    }
    await service.controlTimer(programmer, late.program.id, { action: "START" });
    advanceTo("2026-12-13T23:10:00.000Z");
    return { ...fixture, lateId: late.program.id, nextId: next.program.id };
  }

  test("culto que passa do horário segura a tela até encerrar e por mais 30 minutos", async () => {
    const { service, advanceTo, lastScreenFeed, lateId, nextId } = await setupOverrun();
    const startNext = () => service.controlTimer(programmer, nextId, { action: "START" });

    await service.refreshScreenFeeds();
    expect(lastScreenFeed("screen-templo").program).toMatchObject({ name: "Culto de Domingo", status: "LIVE" });
    await expect(startNext()).rejects.toMatchObject({ statusCode: 409 });

    const finished = await service.controlTimer(programmer, lateId, { action: "FINISH" });
    expect(finished.program.screenReleaseAt).toEqual(new Date("2026-12-13T23:40:00.000Z"));
    expect(lastScreenFeed("screen-templo").program).toMatchObject({ name: "Culto de Domingo", status: "FINISHED" });
    await expect(startNext()).rejects.toMatchObject({ statusCode: 409 });

    advanceTo("2026-12-13T23:40:00.000Z");
    await service.refreshScreenFeeds();
    expect(lastScreenFeed("screen-templo").program).toMatchObject({ name: "Jovens" });
    expect((await startNext()).program.status).toBe("LIVE");
  });

  test("culto encerrado depois do horário pode liberar a tela manualmente para o próximo", async () => {
    const { service, lastScreenFeed, lateId, nextId } = await setupOverrun();
    await service.controlTimer(programmer, lateId, { action: "FINISH" });

    const released = await service.update(programmer, lateId, { returnScreenId: null });
    expect(released.program.returnScreen).toBeNull();
    expect(lastScreenFeed("screen-templo").program).toMatchObject({ name: "Jovens" });
    expect((await service.controlTimer(programmer, nextId, { action: "START" })).program.status).toBe("LIVE");
  });

  test("ao vivo, só os blocos que ainda não aconteceram podem ser reordenados", async () => {
    const { service } = setupFixture();
    const { program } = await service.create(
      programmer,
      standalone("Culto", "2026-12-13T21:00:00.000Z", "2026-12-13T23:00:00.000Z"),
    );
    let res;
    for (const title of ["A", "B", "C", "D"]) {
      res = await service.createBlock(programmer, program.id, { title, durationSeconds: 600 });
    }
    const [a, b, c, d] = res.program.blocks.map((block) => block.id);
    const reorder = (blockIds) => service.reorderBlocks(programmer, program.id, { blockIds });

    await reorder([b, a, c, d]);
    await reorder([a, b, c, d]);
    await service.controlTimer(programmer, program.id, { action: "START" });
    await service.controlTimer(programmer, program.id, { action: "NEXT" });

    await expect(reorder([b, a, c, d])).rejects.toMatchObject({ statusCode: 409 });
    await expect(reorder([a, c, b, d])).rejects.toMatchObject({ statusCode: 409 });
    expect((await reorder([a, b, d, c])).program.blocks.map((block) => block.id)).toEqual([a, b, d, c]);

    await service.controlTimer(programmer, program.id, { action: "PREVIOUS" });
    expect((await reorder([a, d, b, c])).program.blocks.map((block) => block.id)).toEqual([a, d, b, c]);
  });

  test("encerrada antes do fim previsto, pode trocar para outra tela livre no restante do período", async () => {
    const { service, advanceTo, lastScreenFeed } = setupFixture();
    await service.create(
      programmer,
      standalone("Ensaio", "2026-12-13T21:00:00.000Z", "2026-12-13T21:30:00.000Z", { returnScreenId: "screen-anexo" }),
    );
    const { program } = await service.create(programmer, {
      agendaEventId: "agenda-1",
      returnScreenId: "screen-templo",
    });
    await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 600 });
    await service.controlTimer(programmer, program.id, { action: "START" });
    await service.controlTimer(programmer, program.id, { action: "FINISH" });
    const moveToAnexo = () => service.update(programmer, program.id, { returnScreenId: "screen-anexo" });

    await expect(moveToAnexo()).rejects.toMatchObject({ statusCode: 409 });
    advanceTo("2026-12-13T21:40:00.000Z");
    expect((await moveToAnexo()).program.returnScreen).toMatchObject({ id: "screen-anexo", inUse: true });
    expect(lastScreenFeed("screen-templo").program).toBeNull();
    await expect(service.update(programmer, program.id, { returnScreenId: null })).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  test("ao encerrar, os blocos vão para o histórico e podem ser copiados de volta para o planejamento", async () => {
    const { service, advanceSeconds } = setupFixture();
    const { program } = await service.create(programmer, {
      agendaEventId: "agenda-1",
      returnScreenId: "screen-templo",
    });
    await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 600, responsible: "Banda" });
    await service.createBlock(programmer, program.id, { title: "Palavra", durationSeconds: 1200 });
    await service.createBlock(programmer, program.id, { title: "Avisos", durationSeconds: 300 });
    await expect(service.controlTimer(programmer, program.id, { action: "FINISH" })).rejects.toMatchObject({
      statusCode: 409,
    });

    await service.controlTimer(programmer, program.id, { action: "START" });
    await service.controlTimer(programmer, program.id, { action: "RESUME" });
    advanceSeconds(660);
    await service.controlTimer(programmer, program.id, { action: "NEXT" });
    advanceSeconds(900);
    const finished = await service.controlTimer(programmer, program.id, { action: "FINISH" });
    expect(finished.program).toMatchObject({ status: "RESERVED", blocks: [], runCount: 1 });

    const history = await service.listHistory(programmer, program.id);
    expect(history.items).toHaveLength(1);
    const [run] = history.items;
    expect(run).toMatchObject({
      startedAt: new Date("2026-12-13T21:00:00.000Z"),
      finishedAt: new Date("2026-12-13T21:26:00.000Z"),
      plannedSeconds: 2100,
      varianceSeconds: -240,
    });
    expect(run.blocks.map((block) => block.varianceSeconds)).toEqual([60, -300, null]);
    await expect(service.listHistory(outsider, program.id)).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.copyRun(outsider, program.id, run.id)).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.copyRun(programmer, program.id, "run-x")).rejects.toMatchObject({ statusCode: 404 });

    await service.createBlock(programmer, program.id, { title: "Rascunho", durationSeconds: 60 });
    const copied = await service.copyRun(programmer, program.id, run.id);
    expect(copied.program.blocks).toMatchObject([
      { title: "Louvor", durationSeconds: 600, responsible: "Banda", varianceSeconds: null },
      { title: "Palavra", varianceSeconds: null },
      { title: "Avisos", varianceSeconds: null },
    ]);

    await service.controlTimer(programmer, program.id, { action: "START" });
    await expect(service.copyRun(programmer, program.id, run.id)).rejects.toMatchObject({ statusCode: 409 });
    await service.controlTimer(programmer, program.id, { action: "FINISH" });
    expect((await service.listHistory(programmer, program.id)).items.map((item) => item.id)).toHaveLength(2);
  });

  test("apaga a programação e avisa quem acompanha 24 horas depois do fim do culto", async () => {
    const { service, events, advanceTo } = setupFixture();
    const { program } = await service.create(programmer, {
      agendaEventId: "agenda-1",
      returnScreenId: "screen-templo",
    });
    expect(program.expiresAt).toEqual(new Date("2026-12-14T23:00:00.000Z"));

    advanceTo("2026-12-14T22:59:00.000Z");
    expect(await service.purgeEndedPrograms()).toBe(0);
    expect((await service.list(programmer)).items.map((item) => item.id)).toContain(program.id);

    advanceTo("2026-12-14T23:00:00.000Z");
    expect(await service.purgeEndedPrograms()).toBe(1);
    expect(events).toContainEqual(expect.objectContaining({ channel: `program:${program.id}`, event: "removed" }));
    await expect(service.getById(programmer, program.id)).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.create(programmer, { agendaEventId: "agenda-1" })).rejects.toMatchObject({ statusCode: 400 });
  });

  test("culto que passou do horário libera a tela em 30 min e só apaga 24 horas após o encerramento", async () => {
    const { service, advanceTo, lateId } = await setupOverrun();
    advanceTo("2026-12-13T23:50:00.000Z");
    expect(await service.purgeEndedPrograms()).toBe(0);

    const finished = await service.controlTimer(programmer, lateId, { action: "FINISH" });
    expect(finished.program).toMatchObject({ status: "FINISHED", blocks: [], runCount: 1 });
    expect(finished.program.screenReleaseAt).toEqual(new Date("2026-12-14T00:20:00.000Z"));
    expect(finished.program.expiresAt).toEqual(new Date("2026-12-14T23:50:00.000Z"));

    advanceTo("2026-12-14T00:20:00.000Z");
    expect(await service.purgeEndedPrograms()).toBe(0);
    advanceTo("2026-12-14T23:49:00.000Z");
    expect(await service.purgeEndedPrograms()).toBe(0);
    advanceTo("2026-12-14T23:50:00.000Z");
    expect(await service.purgeEndedPrograms()).toBe(1);
  });

  test("copia blocos específicos ou todos de outra programação e do histórico", async () => {
    const { service, advanceTo } = setupFixture();
    const { program: source } = await service.create(
      programmer,
      standalone("Culto Base", "2026-12-13T20:00:00.000Z", "2026-12-13T22:00:00.000Z"),
    );
    const { program: target } = await service.create(
      programmer,
      standalone("Culto Jovens", "2026-12-14T20:00:00.000Z", "2026-12-14T22:00:00.000Z"),
    );

    await service.createBlock(programmer, source.id, {
      title: "Abertura",
      durationSeconds: 300,
      responsible: "Equipe",
      notes: "Subir luz",
    });
    const sourceAfter = await service.createBlock(programmer, source.id, {
      title: "Palavra",
      durationSeconds: 1800,
    });
    const [opening, sermon] = sourceAfter.program.blocks;
    await service.createBlock(programmer, target.id, { title: "Louvor", durationSeconds: 900 });

    const appended = await service.copyBlocks(programmer, target.id, {
      sourceProgramId: source.id,
      blockIds: [opening.id],
      mode: "APPEND",
    });
    expect(appended.program.blocks.map((block) => block.title)).toEqual(["Louvor", "Abertura"]);
    expect(appended.program.blocks[1]).toMatchObject({
      durationSeconds: 300,
      responsible: "Equipe",
      notes: "Subir luz",
      position: 1,
      varianceSeconds: null,
    });

    const replaced = await service.copyBlocks(programmer, target.id, {
      sourceProgramId: source.id,
      mode: "REPLACE",
    });
    expect(replaced.program.blocks.map((block) => block.title)).toEqual(["Abertura", "Palavra"]);

    await service.controlTimer(programmer, source.id, { action: "START" });
    advanceTo("2026-12-13T20:06:00.000Z");
    await service.controlTimer(programmer, source.id, { action: "NEXT" });
    await service.controlTimer(programmer, source.id, { action: "FINISH" });
    const [run] = (await service.listHistory(programmer, source.id)).items;

    advanceTo("2026-12-14T12:00:00.000Z");
    const fromHistory = await service.copyBlocks(programmer, target.id, {
      sourceProgramId: source.id,
      sourceRunId: run.id,
      blockIds: [run.blocks[0].id],
      mode: "APPEND",
    });
    expect(fromHistory.program.blocks.map((block) => block.title)).toEqual(["Abertura", "Palavra", "Abertura"]);
    expect(fromHistory.program.blocks[2].varianceSeconds).toBeNull();

    await expect(
      service.copyBlocks(programmer, target.id, {
        sourceProgramId: source.id,
        blockIds: [sermon.id],
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  test("copyBlocks respeita permissões, destino ao vivo e destino encerrado", async () => {
    const { service, advanceTo } = setupFixture();
    const { program: source } = await service.create(
      programmer,
      standalone("Origem", "2026-12-13T20:00:00.000Z", "2026-12-13T22:00:00.000Z"),
    );
    const { program: target } = await service.create(
      programmer,
      standalone("Destino", "2026-12-14T20:00:00.000Z", "2026-12-14T22:00:00.000Z"),
    );
    const { program: empty } = await service.create(
      programmer,
      standalone("Vazia", "2026-12-15T20:00:00.000Z", "2026-12-15T22:00:00.000Z"),
    );

    await expect(service.copyBlocks(outsider, target.id, { sourceProgramId: source.id })).rejects.toMatchObject({
      statusCode: 403,
    });
    await expect(service.copyBlocks(programmer, target.id, { sourceProgramId: empty.id })).rejects.toMatchObject({
      statusCode: 400,
    });

    await service.createBlock(programmer, source.id, { title: "Avisos", durationSeconds: 300 });
    await service.createBlock(programmer, target.id, { title: "Louvor", durationSeconds: 600 });
    await service.controlTimer(programmer, target.id, { action: "START" });

    await expect(
      service.copyBlocks(programmer, target.id, { sourceProgramId: source.id, mode: "REPLACE" }),
    ).rejects.toMatchObject({ statusCode: 409 });
    const liveAppend = await service.copyBlocks(programmer, target.id, {
      sourceProgramId: source.id,
      mode: "APPEND",
    });
    expect(liveAppend.program.blocks.map((block) => block.title)).toEqual(["Louvor", "Avisos"]);

    advanceTo("2026-12-14T22:30:00.000Z");
    await service.controlTimer(programmer, target.id, { action: "FINISH" });
    await expect(service.copyBlocks(programmer, target.id, { sourceProgramId: source.id })).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  test("ao vivo, a troca de tela considera o período a partir de agora", async () => {
    const { service, advanceTo } = setupFixture();
    const earlier = await service.create(programmer, { agendaEventId: "agenda-1", returnScreenId: "screen-templo" });
    const live = await service.create(
      programmer,
      standalone("Conferência", "2026-12-13T20:30:00.000Z", "2026-12-14T01:00:00.000Z", {
        returnScreenId: "screen-anexo",
      }),
    );
    for (const { program } of [earlier, live]) {
      await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 600 });
      await service.controlTimer(programmer, program.id, { action: "START" });
    }

    await expect(
      service.update(programmer, live.program.id, { returnScreenId: "screen-templo" }),
    ).rejects.toMatchObject({ statusCode: 409 });

    await service.controlTimer(programmer, earlier.program.id, { action: "FINISH" });
    advanceTo("2026-12-13T23:00:00.000Z");

    const moved = await service.update(programmer, live.program.id, { returnScreenId: "screen-templo" });
    expect(moved.program).toMatchObject({ status: "LIVE", returnScreen: { id: "screen-templo", inUse: true } });
  });

  test("espectadores são definidos por programação", async () => {
    const { service } = setupFixture();
    const { program } = await service.create(programmer, { agendaEventId: "agenda-1" });
    const other = await service.create(
      programmer,
      standalone("Ensaio", "2026-12-14T12:00:00.000Z", "2026-12-14T13:00:00.000Z"),
    );

    await expect(service.getById(outsider, program.id)).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.listViewers(outsider, program.id)).rejects.toMatchObject({ statusCode: 403 });

    expect(await service.setViewerAccess(programmer, program.id, "vol", { canView: true })).toMatchObject({
      isViewer: true,
    });
    const viewers = await service.listViewers(programmer, program.id);
    expect(viewers.find((v) => v.id === "vol")).toMatchObject({ isViewer: true, managesByDepartment: false });

    const seen = await service.getById(outsider, program.id);
    expect(seen.canManage).toBe(false);
    expect((await service.list(outsider)).items.map((p) => p.id)).toEqual([program.id]);
    await expect(service.getById(outsider, other.program.id)).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.controlTimer(outsider, program.id, { action: "PAUSE" })).rejects.toMatchObject({
      statusCode: 403,
    });

    await service.setViewerAccess(programmer, program.id, "vol", { canView: false });
    await expect(service.getById(outsider, program.id)).rejects.toMatchObject({ statusCode: 403 });
  });

  test("só inicia quando a reserva da tela começa; sem tela, inicia a qualquer hora", async () => {
    const { service, advanceTo } = setupFixture();
    const reserved = await service.create(
      programmer,
      standalone("Vigília", "2026-12-14T02:00:00.000Z", "2026-12-14T04:00:00.000Z", {
        returnScreenId: "screen-anexo",
        screenLeadMinutes: 30,
      }),
    );
    const free = await service.create(
      programmer,
      standalone("Ensaio", "2026-12-14T02:00:00.000Z", "2026-12-14T04:00:00.000Z"),
    );
    for (const { program } of [reserved, free]) {
      await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 600 });
    }

    await expect(service.controlTimer(programmer, reserved.program.id, { action: "START" })).rejects.toMatchObject({
      statusCode: 409,
    });
    expect((await service.controlTimer(programmer, free.program.id, { action: "START" })).program.status).toBe("LIVE");

    advanceTo("2026-12-14T01:30:00.000Z");
    expect((await service.controlTimer(programmer, reserved.program.id, { action: "START" })).program.status).toBe(
      "LIVE",
    );
  });

  test("não exclui programação ao vivo", async () => {
    const { service } = setupFixture();
    const { program } = await service.create(programmer, { agendaEventId: "agenda-1" });
    await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 600 });
    await service.controlTimer(programmer, program.id, { action: "START" });

    await expect(service.remove(programmer, program.id)).rejects.toMatchObject({ statusCode: 409 });
    await service.controlTimer(programmer, program.id, { action: "FINISH" });
    await service.remove(programmer, program.id);
    await expect(service.getById(programmer, program.id)).rejects.toMatchObject({ statusCode: 404 });
  });

  test("programação encerrada bloqueia edições, cópia e início, mantendo leitura e histórico", async () => {
    const { service, advanceTo } = setupFixture();
    const { program } = await service.create(
      programmer,
      standalone("Culto da Noite", "2026-12-13T21:00:00.000Z", "2026-12-13T23:00:00.000Z", {
        returnScreenId: "screen-templo",
      }),
    );
    await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 600 });
    await service.controlTimer(programmer, program.id, { action: "START" });
    await service.controlTimer(programmer, program.id, { action: "FINISH" });
    const [run] = (await service.listHistory(programmer, program.id)).items;
    const copied = await service.copyRun(programmer, program.id, run.id);
    const secondBlock = await service.createBlock(programmer, program.id, { title: "Palavra", durationSeconds: 900 });
    const [louvor, palavra] = secondBlock.program.blocks;
    expect(copied.program.blocks).toHaveLength(1);

    // Após o horário previsto de fim (endsAt <= now), entra em modo somente visualização
    advanceTo("2026-12-13T23:00:00.000Z");

    await expect(
      service.createBlock(programmer, program.id, { title: "Extra", durationSeconds: 120 }),
    ).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(service.updateBlock(programmer, program.id, louvor.id, { title: "Abertura" })).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(service.deleteBlock(programmer, program.id, louvor.id)).rejects.toMatchObject({ statusCode: 409 });
    await expect(
      service.reorderBlocks(programmer, program.id, { blockIds: [palavra.id, louvor.id] }),
    ).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(service.copyRun(programmer, program.id, run.id)).rejects.toMatchObject({ statusCode: 409 });
    await expect(service.setViewerAccess(programmer, program.id, "vol", { canView: true })).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(service.update(programmer, program.id, { name: "Outro nome" })).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(service.update(programmer, program.id, { displayFocus: "CLOCK" })).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(service.controlTimer(programmer, program.id, { action: "START" })).rejects.toMatchObject({
      statusCode: 409,
    });

    await expect(service.getById(programmer, program.id)).resolves.toMatchObject({
      program: { id: program.id, blocks: expect.arrayContaining([expect.objectContaining({ id: louvor.id })]) },
    });
    await expect(service.listHistory(programmer, program.id)).resolves.toMatchObject({
      items: [expect.objectContaining({ id: run.id })],
    });
  });

  test("programação encerrada após passar do horário bloqueia edições, mas permite liberar a tela manualmente", async () => {
    const { service, lateId } = await setupOverrun();
    await service.controlTimer(programmer, lateId, { action: "FINISH" });
    const [run] = (await service.listHistory(programmer, lateId)).items;

    await expect(
      service.createBlock(programmer, lateId, { title: "Extra", durationSeconds: 120 }),
    ).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(service.copyRun(programmer, lateId, run.id)).rejects.toMatchObject({ statusCode: 409 });
    await expect(service.setViewerAccess(programmer, lateId, "vol", { canView: true })).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(service.update(programmer, lateId, { returnScreenId: "screen-anexo" })).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(service.controlTimer(programmer, lateId, { action: "START" })).rejects.toMatchObject({
      statusCode: 409,
    });

    await expect(service.getById(programmer, lateId)).resolves.toMatchObject({
      program: { id: lateId, status: "FINISHED" },
    });
    await expect(service.listHistory(programmer, lateId)).resolves.toMatchObject({
      items: [expect.objectContaining({ id: run.id })],
    });

    const released = await service.update(programmer, lateId, { returnScreenId: null });
    expect(released.program.returnScreen).toBeNull();
  });
});

describe("telas de retorno", () => {
  const manager = makeActor(ROLES.DEPARTMENT_MANAGER, "mgr-prod", [producao.id]);

  test("gerente cria e renomeia; nome repetido e voluntário são barrados", async () => {
    const { screensService, lastScreenFeed } = setupFixture();

    const created = await screensService.create(manager, { name: "Retorno Galeria" });
    expect(created).toMatchObject({ name: "Retorno Galeria", status: "FREE", reservations: [] });
    expect(created.token).toMatch(/^token-/);

    await expect(screensService.create(manager, { name: "Retorno Templo" })).rejects.toMatchObject({ statusCode: 409 });
    await expect(screensService.create(programmer, { name: "Outra" })).rejects.toMatchObject({ statusCode: 403 });

    await screensService.update(manager, created.id, { name: "Retorno Galeria Alta" });
    expect(lastScreenFeed(created.id).screen.name).toBe("Retorno Galeria Alta");
  });

  test("tela em uso não pode ser excluída; tela só com reserva futura pode", async () => {
    const { service, screensService } = setupFixture();
    await service.create(programmer, { agendaEventId: "agenda-1", returnScreenId: "screen-templo" });
    const future = await service.create(
      programmer,
      standalone("Ensaio", "2026-12-14T12:00:00.000Z", "2026-12-14T13:00:00.000Z", { returnScreenId: "screen-anexo" }),
    );

    await expect(screensService.remove(manager, "screen-templo")).rejects.toMatchObject({ statusCode: 409 });
    await screensService.remove(manager, "screen-anexo");
    expect((await service.getById(programmer, future.program.id)).program.returnScreen).toBeNull();

    const { feed } = await screensService.getFeedByToken("token-templo-0000000");
    expect(feed.program).toMatchObject({ name: "Culto de Domingo", status: "RESERVED", blocks: [] });
    await expect(screensService.getFeedByToken("inexistente-000000000")).rejects.toMatchObject({ statusCode: 404 });
  });

  test("ministério com permissão de visualização lista as telas, mas não gerencia", async () => {
    const { screensService } = setupFixture();
    const telaoMember = makeActor(ROLES.DEPARTMENT_MANAGER, "mgr-telao", [telao.id]);

    const list = await screensService.list(telaoMember);
    expect(list.canManage).toBe(false);
    expect(list.items).toHaveLength(2);

    await expect(screensService.list(makeActor(ROLES.VOLUNTEER, "vol-louvor", ["dept-louvor"]))).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  test("evento de vários dias reserva a tela durante todo o período do evento", async () => {
    const { service, screensService, advanceTo } = setupFixture();

    const { program } = await service.create(
      programmer,
      standalone("Congresso de jovens", "2026-12-18T19:00:00.000Z", "2026-12-20T21:00:00.000Z", {
        returnScreenId: "screen-templo",
        screenLeadMinutes: 60,
      }),
    );

    expect(program.returnScreen.reservation).toEqual({
      from: new Date("2026-12-18T18:00:00.000Z"),
      until: new Date("2026-12-20T21:00:00.000Z"),
    });

    // Um culto no sábado no meio do congresso não pode usar a mesma tela
    await expect(
      service.create(
        programmer,
        standalone("Culto de Sábado", "2026-12-19T22:00:00.000Z", "2026-12-20T00:00:00.000Z", {
          returnScreenId: "screen-templo",
        }),
      ),
    ).rejects.toMatchObject({ statusCode: 409 });

    // Mesmo encerrando uma sessão na sexta-feira, a tela segue reservada e em uso no sábado
    await service.createBlock(programmer, program.id, { title: "Abertura", durationSeconds: 600 });
    advanceTo("2026-12-18T19:00:00.000Z");
    await service.controlTimer(programmer, program.id, { action: "START" });
    await service.controlTimer(programmer, program.id, { action: "FINISH" });

    advanceTo("2026-12-19T15:00:00.000Z");
    const { items } = await screensService.list(programmer);
    const templo = items.find((s) => s.id === "screen-templo");
    expect(templo).toMatchObject({
      status: "IN_USE",
      program: { id: program.id, name: "Congresso de jovens" },
    });
    expect(templo.reservations).toHaveLength(1);
    expect(templo.reservations[0]).toMatchObject({
      programId: program.id,
      inUse: true,
      from: new Date("2026-12-18T18:00:00.000Z"),
      until: new Date("2026-12-20T21:00:00.000Z"),
    });
  });

  test("líder geral fora de Produção/Telão não acessa programação nem telas; no Telão só visualiza telas; admin vê mesmo sem ministério configurado", async () => {
    const { service, screensService, repository } = setupFixture();
    const admin = makeActor(ROLES.ADMINISTRATOR, "adm");
    const gmTelao = makeActor(ROLES.GENERAL_MANAGER, "gm-telao", [telao.id]);
    const gmFora = makeActor(ROLES.GENERAL_MANAGER, "gm-fora", ["dept-louvor"]);

    await expect(service.create(gmFora, { agendaEventId: "agenda-1" })).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.create(gmTelao, { agendaEventId: "agenda-1" })).rejects.toMatchObject({ statusCode: 403 });
    await expect(screensService.list(gmFora)).rejects.toMatchObject({ statusCode: 403 });

    const telaoList = await screensService.list(gmTelao);
    expect(telaoList.canManage).toBe(false);
    expect(telaoList.hasLiturgyDepartment).toBe(true);

    const adminProgramsWithDept = await service.list(admin);
    expect(adminProgramsWithDept).toMatchObject({
      canManage: true,
      canViewReturnScreens: true,
      hasLiturgyDepartment: true,
    });

    repository.findAccessDepartments = async () => [];
    const adminProgramsWithoutDept = await service.list(admin);
    const adminScreensWithoutDept = await screensService.list(admin);
    expect(adminProgramsWithoutDept).toMatchObject({
      canManage: true,
      canViewReturnScreens: true,
      hasLiturgyDepartment: false,
    });
    expect(adminScreensWithoutDept).toMatchObject({
      canManage: true,
      hasLiturgyDepartment: false,
    });
  });

  test("visualizar telas de retorno em ministérios exige um ministério gerenciando a programação e é limpo quando desativado ou excluído", async () => {
    const depts = new Map([
      [
        "dept-prod",
        {
          id: "dept-prod",
          name: "Produção",
          description: null,
          hasDemands: false,
          hasSongs: false,
          hasLiturgy: false,
          hasReturnScreens: false,
          membersCount: 0,
        },
      ],
      [
        "dept-telao",
        {
          id: "dept-telao",
          name: "Telão",
          description: null,
          hasDemands: false,
          hasSongs: false,
          hasLiturgy: false,
          hasReturnScreens: false,
          membersCount: 0,
        },
      ],
    ]);
    let nextDeptId = 1;
    const deptRepo = {
      async findById(id) {
        return depts.get(id) ?? null;
      },
      async findSongsDepartment() {
        const match = [...depts.values()].find((d) => d.hasSongs);
        return match ? { id: match.id, name: match.name } : null;
      },
      async findLiturgyDepartment() {
        const match = [...depts.values()].find((d) => d.hasLiturgy);
        return match ? { id: match.id, name: match.name } : null;
      },
      async create(data) {
        const created = {
          id: `dept-new-${nextDeptId++}`,
          hasDemands: false,
          hasSongs: false,
          hasLiturgy: false,
          hasReturnScreens: false,
          membersCount: 0,
          ...data,
        };
        depts.set(created.id, created);
        return created;
      },
      async update(id, data) {
        const next = { ...depts.get(id), ...data };
        depts.set(id, next);
        return next;
      },
      async delete(id) {
        depts.delete(id);
      },
      async clearAllReturnScreens() {
        for (const dept of depts.values()) {
          if (dept.hasReturnScreens) dept.hasReturnScreens = false;
        }
      },
    };
    const deptService = createDepartmentsService({ repository: deptRepo });
    const admin = makeActor(ROLES.ADMINISTRATOR, "admin-1");

    await expect(deptService.create(admin, { name: "Telão Novo", hasReturnScreens: true })).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(deptService.update(admin, "dept-telao", { hasReturnScreens: true })).rejects.toMatchObject({
      statusCode: 409,
    });

    const prod = await deptService.update(admin, "dept-prod", { hasLiturgy: true });
    expect(prod).toMatchObject({ hasLiturgy: true, hasReturnScreens: true });

    const prodKept = await deptService.update(admin, "dept-prod", { hasReturnScreens: false });
    expect(prodKept).toMatchObject({ hasLiturgy: true, hasReturnScreens: true });

    const telaoUpdated = await deptService.update(admin, "dept-telao", { hasReturnScreens: true });
    expect(telaoUpdated.hasReturnScreens).toBe(true);

    const { screensService } = setupFixture();
    const mgrTelao = makeActor(ROLES.DEPARTMENT_MANAGER, "mgr-telao", [telao.id]);
    const telaoView = await screensService.list(mgrTelao);
    expect(telaoView.canManage).toBe(false);
    await expect(screensService.create(mgrTelao, { name: "Retorno Palco" })).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      deptService.update(admin, "dept-prod", { hasLiturgy: false, hasReturnScreens: true }),
    ).rejects.toMatchObject({ statusCode: 409 });

    const prodDisabled = await deptService.update(admin, "dept-prod", { hasLiturgy: false });
    expect(prodDisabled).toMatchObject({ hasLiturgy: false, hasReturnScreens: false });
    expect(depts.get("dept-telao").hasReturnScreens).toBe(false);

    const createdSelfAuto = await deptService.create(admin, {
      name: "Mídia",
      hasLiturgy: true,
      hasReturnScreens: false,
    });
    expect(createdSelfAuto).toMatchObject({ hasLiturgy: true, hasReturnScreens: true });
    await deptService.update(admin, "dept-telao", { hasReturnScreens: true });
    expect(depts.get("dept-telao").hasReturnScreens).toBe(true);

    await deptService.delete(admin, createdSelfAuto.id);
    expect(depts.get("dept-telao").hasReturnScreens).toBe(false);
  });

  test("lista de espectadores omite quem já organiza a programação e resumo da tela expõe isLive", async () => {
    const { service, screensService, repository } = setupFixture();
    const origCandidates = repository.listViewerCandidates;
    repository.listViewerCandidates = async () => [
      ...(await origCandidates()),
      {
        id: "vol-prod",
        name: "Produtor",
        username: "prod",
        role: ROLES.VOLUNTEER,
        departments: [{ id: producao.id, name: producao.name, hasLiturgy: true }],
      },
    ];

    const { program } = await service.create(programmer, {
      agendaEventId: "agenda-1",
      returnScreenId: "screen-templo",
    });
    const viewers = await service.listViewers(programmer, program.id);
    expect(viewers.map((v) => v.id)).toEqual(["vol"]);

    let screens = (await screensService.list(programmer)).items;
    expect(screens.find((s) => s.id === "screen-templo")).toMatchObject({ status: "IN_USE", isLive: false });

    await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 600 });
    await service.controlTimer(programmer, program.id, { action: "START" });
    screens = (await screensService.list(programmer)).items;
    expect(screens.find((s) => s.id === "screen-templo")).toMatchObject({ status: "IN_USE", isLive: true });

    await service.controlTimer(programmer, program.id, { action: "FINISH" });
    screens = (await screensService.list(programmer)).items;
    expect(screens.find((s) => s.id === "screen-templo")).toMatchObject({ status: "IN_USE", isLive: false });
  });
});

function openFakeStream(auth, params = {}) {
  const chunks = [];
  const closeHandlers = [];
  const req = { auth, params, socket: {}, on: (event, handler) => event === "close" && closeHandlers.push(handler) };
  const res = {
    setHeader() {},
    flushHeaders() {},
    on() {},
    write: (chunk) => chunks.push(chunk),
    end() {
      res.writableEnded = true;
    },
  };
  return {
    req,
    res,
    received: () =>
      chunks
        .join("")
        .split("\n\n")
        .filter(Boolean)
        .map((block) => {
          const [, event] = block.match(/^event: (.+)$/m);
          const [, data] = block.match(/^data: (.+)$/m);
          return { event, data: JSON.parse(data) };
        }),
    close: () => closeHandlers.forEach((handler) => handler()),
  };
}

describe("avanço automático", () => {
  async function setupLive({ durations = [60, 120, 90] } = {}) {
    const fixture = setupFixture();
    const { service } = fixture;
    const { program } = await service.create(programmer, {
      agendaEventId: "agenda-1",
      returnScreenId: "screen-templo",
    });
    for (const [index, durationSeconds] of durations.entries()) {
      await service.createBlock(programmer, program.id, { title: `Bloco ${index + 1}`, durationSeconds });
    }
    const send = async (action, extra = {}) =>
      (await service.controlTimer(programmer, program.id, { action, ...extra })).program;
    const read = async () => (await service.getById(programmer, program.id)).program;
    const activeTitle = async () => {
      const current = await read();
      return current.blocks.find((block) => block.id === current.activeBlockId)?.title;
    };
    await send("START");
    await send("RESUME");
    return { ...fixture, id: program.id, send, read, activeTitle };
  }

  test("começa desligado e não avança sozinho", async () => {
    const { read, activeTitle, scheduled, advanceSeconds, runScheduled } = await setupLive();
    expect((await read()).autoAdvance).toBe(false);
    expect(scheduled).toHaveLength(0);
    advanceSeconds(90);
    await runScheduled();
    expect(await activeTitle()).toBe("Bloco 1");
  });

  test("ligado, avança exatamente no zero, sem atraso, e se desliga", async () => {
    const { send, read, activeTitle, advanceSeconds, advanceMs, runScheduled, lastScreenFeed } = await setupLive();
    expect((await send("AUTO_ADVANCE", { enabled: true })).autoAdvance).toBe(true);

    advanceMs(59_999);
    await runScheduled();
    expect(await activeTitle()).toBe("Bloco 1");

    advanceMs(1);
    await runScheduled();
    expect(await activeTitle()).toBe("Bloco 2");
    const advanced = await read();
    expect(advanced).toMatchObject({ autoAdvance: false, timerStatus: "RUNNING", blockElapsedSeconds: 0 });
    expect(advanced.blocks[0].varianceSeconds).toBe(0);
    expect(lastScreenFeed("screen-templo").program.activeBlockId).toBe(advanced.activeBlockId);

    advanceSeconds(300);
    await runScheduled();
    expect(await activeTitle()).toBe("Bloco 2");
  });

  test("todos os operadores recebem em tempo real quando liga, desliga e avança; espectadores não veem o estado", async () => {
    const { send, events, id, service, repository, advanceSeconds, runScheduled } = await setupLive();
    const lastState = () => events.filter((e) => e.channel === programChannel(id)).at(-1).payload.program;
    await send("AUTO_ADVANCE", { enabled: true });
    expect(lastState().autoAdvance).toBe(true);
    await repository.addViewer(id, outsider.id);
    expect((await service.getById(outsider, id)).program.autoAdvance).toBe(false);
    await send("AUTO_ADVANCE", { enabled: false });
    expect(lastState().autoAdvance).toBe(false);
    await send("AUTO_ADVANCE", { enabled: true });
    advanceSeconds(60);
    await runScheduled();
    expect(lastState()).toMatchObject({ autoAdvance: false, blocks: [{ varianceSeconds: 0 }, {}, {}] });
  });

  test("acompanha pausa, retomada, ajustes, zerar e mudança de duração", async () => {
    const { send, read, activeTitle, scheduled, advanceSeconds, runScheduled, service, id } = await setupLive();
    await send("AUTO_ADVANCE", { enabled: true });
    advanceSeconds(30);
    await send("PAUSE");
    expect(scheduled).toHaveLength(0);
    advanceSeconds(600);
    expect((await send("RESUME")).autoAdvance).toBe(true);
    await send("ADJUST", { deltaSeconds: 60 });
    advanceSeconds(89);
    await runScheduled();
    expect(await activeTitle()).toBe("Bloco 1");

    await send("RESTART_BLOCK");
    const { activeBlockId } = await read();
    await service.updateBlock(programmer, id, activeBlockId, { durationSeconds: 45 });
    expect(scheduled).toHaveLength(1);
    advanceSeconds(44);
    await runScheduled();
    expect(await activeTitle()).toBe("Bloco 1");
    advanceSeconds(1);
    await runScheduled();
    expect(await activeTitle()).toBe("Bloco 2");
  });

  test.each([
    ["avançar manualmente", "NEXT"],
    ["encerrar", "FINISH"],
    ["reiniciar a programação", "START"],
  ])("%s desliga o avanço", async (_name, action) => {
    const { send, scheduled } = await setupLive();
    await send("AUTO_ADVANCE", { enabled: true });
    expect((await send(action)).autoAdvance).toBe(false);
    expect(scheduled).toHaveLength(0);
  });

  test("voltar de bloco ou excluir o bloco atual também desliga", async () => {
    const { send, service, id, scheduled, advanceSeconds } = await setupLive();
    await send("NEXT");
    advanceSeconds(20);
    await send("AUTO_ADVANCE", { enabled: true });
    expect((await send("PREVIOUS")).autoAdvance).toBe(false);
    await send("NEXT");
    const armed = await send("AUTO_ADVANCE", { enabled: true });
    const { program } = await service.deleteBlock(programmer, id, armed.activeBlockId);
    expect(program.autoAdvance).toBe(false);
    expect(scheduled).toHaveLength(0);
  });

  test("não liga no último bloco nem depois do tempo acabar", async () => {
    const { send, advanceSeconds } = await setupLive({ durations: [60, 60] });
    advanceSeconds(60);
    await expect(send("AUTO_ADVANCE", { enabled: true })).rejects.toMatchObject({ statusCode: 409 });
    await send("ADJUST", { deltaSeconds: 60 });
    expect((await send("AUTO_ADVANCE", { enabled: true })).autoAdvance).toBe(true);
    await send("NEXT");
    await expect(send("AUTO_ADVANCE", { enabled: true })).rejects.toMatchObject({ statusCode: 409 });
  });

  test("se o bloco virar o último, o zero só desliga o avanço, sem encerrar a programação", async () => {
    const { send, read, service, id, advanceSeconds, runScheduled } = await setupLive({ durations: [60, 60] });
    const armed = await send("AUTO_ADVANCE", { enabled: true });
    await service.deleteBlock(programmer, id, armed.blocks[1].id);
    advanceSeconds(60);
    await runScheduled();
    expect(await read()).toMatchObject({ status: "LIVE", autoAdvance: false, activeBlockId: armed.activeBlockId });
  });

  test("toque em avançar junto com o avanço automático não pula dois blocos", async () => {
    const { send, activeTitle, advanceSeconds, runScheduled } = await setupLive();
    const seen = await send("AUTO_ADVANCE", { enabled: true });
    advanceSeconds(60);
    await runScheduled();
    await expect(send("NEXT", { expectedRevision: seen.controlRevision })).rejects.toMatchObject({ statusCode: 409 });
    expect(await activeTitle()).toBe("Bloco 2");
  });

  test("retoma depois de a API reiniciar, sem avançar duas vezes", async () => {
    const { send, activeTitle, advanceSeconds, runScheduled, scheduled, createService } = await setupLive();
    await send("AUTO_ADVANCE", { enabled: true });
    const restarted = createService();
    expect(await restarted.resumeAutoAdvances()).toBe(1);
    expect(await restarted.resumeAutoAdvances()).toBe(1);
    expect(scheduled).toHaveLength(2);
    advanceSeconds(60);
    await runScheduled();
    expect(await activeTitle()).toBe("Bloco 2");
  });

  test("quem não organiza a programação não pode ligar", async () => {
    const { service, id } = await setupLive();
    await expect(service.controlTimer(outsider, id, { action: "AUTO_ADVANCE", enabled: true })).rejects.toMatchObject({
      statusCode: 403,
    });
  });
});

describe("notificações de espectador", () => {
  test("avisa quem ganha e quem perde a autorização, sem repetir quando nada muda", async () => {
    const { service, notifications } = setupFixture();
    const { program } = await service.create(programmer, { agendaEventId: "agenda-1" });

    await service.setViewerAccess(programmer, program.id, "vol", { canView: false });
    expect(notifications).toEqual([]);

    await service.setViewerAccess(programmer, program.id, "vol", { canView: true });
    await service.setViewerAccess(programmer, program.id, "vol", { canView: true });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      credentialIds: ["vol"],
      message: { type: "PROGRAM_VIEW_GRANTED", link: `/liturgy?programacao=${program.id}` },
      options: { except: programmer.id },
    });
    expect(notifications[0].message.body).toContain("Culto de Domingo — domingo, 13/12 às 18:00");

    await service.setViewerAccess(programmer, program.id, "vol", { canView: false });
    await service.setViewerAccess(programmer, program.id, "vol", { canView: false });
    expect(notifications).toHaveLength(2);
    expect(notifications[1]).toMatchObject({
      credentialIds: ["vol"],
      message: { type: "PROGRAM_VIEW_REVOKED", link: "/schedule" },
    });
  });
});

describe("espectadores ao vivo", () => {
  async function setupWatchedProgram() {
    const fixture = setupFixture();
    const { service } = fixture;
    const { program } = await service.create(programmer, { agendaEventId: "agenda-1" });
    await service.createBlock(programmer, program.id, { title: "Louvor", durationSeconds: 600 });
    await service.createBlock(programmer, program.id, { title: "Palavra", durationSeconds: 1200 });
    await service.setViewerAccess(programmer, program.id, "vol", { canView: true });
    await service.controlTimer(programmer, program.id, { action: "START" });
    await service.controlTimer(programmer, program.id, { action: "RESUME" });
    fixture.advanceSeconds(660);
    await service.controlTimer(programmer, program.id, { action: "NEXT" });
    await service.sendNotice(programmer, program.id, { text: "Encerrar em 2 minutos" });
    return { ...fixture, programId: program.id };
  }

  test("espectador não recebe avisos, atrasos, foco no relógio nem o histórico; quem organiza recebe tudo", async () => {
    const { service, programId } = await setupWatchedProgram();
    await service.update(programmer, programId, { displayFocus: "CLOCK" });

    const managed = await service.getById(programmer, programId);
    expect(managed.program.notice).toMatchObject({ text: "Encerrar em 2 minutos" });
    expect(managed.program.displayFocus).toBe("CLOCK");
    expect(managed.program.blocks.map((block) => block.varianceSeconds)).toEqual([60, null]);

    for (const program of [
      (await service.getById(outsider, programId)).program,
      (await service.list(outsider)).items[0],
    ]) {
      expect(program.notice).toBeNull();
      expect(program.displayFocus).toBe("TIMER");
      expect(program.blocks.map((block) => block.varianceSeconds)).toEqual([null, null]);
      expect(program.blocks.map((block) => block.title)).toEqual(["Louvor", "Palavra"]);
    }

    await expect(service.listHistory(outsider, programId)).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.listHistory(programmer, programId)).resolves.toMatchObject({ canManage: true });
  });

  test("lista ao vivo traz ao espectador só as programações em que foi incluído e a quem organiza todas", async () => {
    const { service, programId } = await setupWatchedProgram();
    const other = await service.create(
      programmer,
      standalone("Ensaio", "2026-12-13T21:00:00.000Z", "2026-12-13T22:00:00.000Z"),
    );
    await service.setViewerAccess(programmer, other.program.id, "vol", { canView: true });

    const watching = await service.listWatching(outsider);
    expect(watching.canManage).toBe(false);
    expect(watching.items.map((program) => program.id)).toEqual([programId]);
    expect(watching.items[0]).toMatchObject({ status: "LIVE", notice: null });

    const managed = await service.listWatching(programmer);
    expect(managed.canManage).toBe(true);
    expect(managed.items.map((program) => program.id)).toEqual([programId]);
    expect(managed.items[0].notice).toMatchObject({ text: "Encerrar em 2 minutos" });

    await service.setViewerAccess(programmer, programId, "vol", { canView: false });
    expect((await service.listWatching(outsider)).items).toEqual([]);
    expect((await service.listWatching(programmer)).items).toHaveLength(1);

    await service.controlTimer(programmer, programId, { action: "FINISH" });
    expect((await service.listWatching(programmer)).items).toEqual([]);
  });

  test("toda mudança chega ao canal de acompanhamento com os espectadores atuais", async () => {
    const { service, events, programId } = await setupWatchedProgram();
    const watchEvents = () => events.filter((e) => e.channel === WATCH_CHANNEL);

    expect(watchEvents().at(-1)).toMatchObject({
      event: "update",
      payload: { viewerIds: ["vol"], program: { id: programId, notice: { text: "Encerrar em 2 minutos" } } },
    });

    await service.setViewerAccess(programmer, programId, "vol", { canView: false });
    expect(watchEvents().at(-1)).toMatchObject({ event: "update", payload: { viewerIds: [] } });

    await service.controlTimer(programmer, programId, { action: "PAUSE" });
    expect(watchEvents().at(-1)).toMatchObject({
      event: "update",
      payload: { viewerIds: [], program: { timerStatus: "PAUSED" } },
    });
  });

  test("fluxo de acompanhamento filtra o espectador e entrega tudo ao vivo para quem organiza", async () => {
    const liveProgram = { id: "prog-live", status: "LIVE", notice: null, blocks: [] };
    const controller = createLiturgyController({
      listWatching: async (auth) => ({
        canManage: auth.id !== "vol",
        items: auth.id === "vol" ? [liveProgram] : [],
        serverNow: "2026-12-13T21:00:00.000Z",
      }),
    });
    const viewer = openFakeStream(outsider);
    const manager = openFakeStream(programmer);
    await controller.watch(viewer.req, viewer.res);
    await controller.watch(manager.req, manager.res);

    const publishWatch = (event, payload) =>
      publishLive(WATCH_CHANNEL, event, { serverNow: "2026-12-13T21:01:00.000Z", ...payload });
    publishWatch("update", { program: { id: "prog-other", status: "LIVE" }, viewerIds: ["someone"] });
    const newProgram = {
      id: "prog-new",
      status: "LIVE",
      displayFocus: "CLOCK",
      notice: { text: "Aviso" },
      blocks: [{ id: "b1", varianceSeconds: 45 }],
    };
    publishWatch("update", { program: newProgram, viewerIds: ["vol"] });
    publishWatch("update", { program: { ...liveProgram, status: "RESERVED" }, viewerIds: ["vol"] });
    publishWatch("removed", { id: "prog-new" });
    publishWatch("removed", { id: "prog-new" });

    expect(viewer.received().map(({ event, data }) => `${event}:${data.program?.id ?? data.id ?? ""}`)).toEqual([
      "snapshot:",
      "update:prog-new",
      "removed:prog-live",
      "removed:prog-new",
    ]);
    const viewerNew = viewer.received()[1].data;
    expect(viewerNew).not.toHaveProperty("viewerIds");
    expect(viewerNew.program).toMatchObject({
      notice: null,
      displayFocus: "TIMER",
      blocks: [{ varianceSeconds: null }],
    });

    const managerEvents = manager.received();
    expect(managerEvents.map(({ event, data }) => `${event}:${data.program?.id ?? data.id ?? ""}`)).toEqual([
      "snapshot:",
      "update:prog-other",
      "update:prog-new",
      "removed:prog-new",
    ]);
    expect(managerEvents[2].data.program).toMatchObject({ notice: { text: "Aviso" }, displayFocus: "CLOCK" });
    viewer.close();
    manager.close();
  });

  test("fluxo da programação esconde aviso e atraso do espectador e o desconecta quando o acesso é retirado", async () => {
    const program = {
      id: "prog-stream",
      notice: { text: "Aviso", sentAt: "2026-12-13T21:00:00.000Z" },
      blocks: [{ id: "b1", varianceSeconds: 30 }],
    };
    const controller = createLiturgyController({
      getById: async (auth) => ({ canManage: auth.id !== "vol", program, serverNow: "2026-12-13T21:00:00.000Z" }),
    });
    const viewer = openFakeStream(outsider, { id: program.id });
    const manager = openFakeStream(programmer, { id: program.id });
    await controller.stream(viewer.req, viewer.res);
    await controller.stream(manager.req, manager.res);

    publishLive(programChannel(program.id), "update", {
      program,
      viewerIds: ["vol"],
      serverNow: "2026-12-13T21:01:00.000Z",
    });
    publishLive(programChannel(program.id), "update", {
      program,
      viewerIds: [],
      serverNow: "2026-12-13T21:02:00.000Z",
    });

    const [, viewerUpdate, forbidden] = viewer.received();
    expect(viewerUpdate.data.program).toMatchObject({ notice: null, blocks: [{ id: "b1", varianceSeconds: null }] });
    expect(viewerUpdate.data).not.toHaveProperty("viewerIds");
    expect(forbidden.event).toBe("forbidden");
    expect(viewer.res.writableEnded).toBe(true);

    const managerUpdates = manager.received().filter(({ event }) => event === "update");
    expect(managerUpdates).toHaveLength(2);
    expect(managerUpdates[0].data.program.notice).toMatchObject({ text: "Aviso" });
    expect(managerUpdates[0].data).not.toHaveProperty("viewerIds");
    manager.close();
  });
});

describe("presença no modo de controle", () => {
  const makeProfile = (id, name, role, departments = []) => ({
    id,
    name,
    username: id,
    role,
    departments,
  });

  function setupPresenceTest(profiles = {}) {
    const presence = createControlPresenceRegistry();
    const program = { id: "prog-presence", status: "LIVE", notice: null, blocks: [] };
    const controller = createLiturgyController(
      {
        getById: async (auth) => ({
          canManage: auth.id !== "vol",
          program,
          serverNow: "2026-12-13T21:00:00.000Z",
        }),
        getPresenceProfile: async (auth) => profiles[auth.id] ?? makeProfile(auth.id, auth.id, auth.role),
      },
      { presence, now: () => new Date("2026-12-13T21:01:00.000Z") },
    );
    return { controller, presence, programId: program.id };
  }

  test("operadores recebem activeControllers no snapshot e eventos presence em tempo real", async () => {
    const { controller, programId } = setupPresenceTest({
      "op-ana": makeProfile("op-ana", "Ana Souza", ROLES.VOLUNTEER, [producao]),
      "op-bruno": makeProfile("op-bruno", "Bruno Lima", ROLES.DEPARTMENT_MANAGER, [producao]),
    });
    const ana = openFakeStream(makeActor(ROLES.VOLUNTEER, "op-ana", [producao.id]), { id: programId });
    const bruno = openFakeStream(makeActor(ROLES.DEPARTMENT_MANAGER, "op-bruno", [producao.id]), { id: programId });

    await controller.stream(ana.req, ana.res);
    expect(ana.received()[0].event).toBe("snapshot");
    expect(ana.received()[0].data.activeControllers.map((m) => m.id)).toEqual(["op-ana"]);

    await controller.stream(bruno.req, bruno.res);
    expect(bruno.received()[0].data.activeControllers.map((m) => m.id)).toEqual(["op-ana", "op-bruno"]);
    expect(ana.received().at(-1)).toMatchObject({
      event: "presence",
      data: { controllers: [{ id: "op-ana" }, { id: "op-bruno" }] },
    });

    bruno.close();
    expect(ana.received().at(-1)).toMatchObject({
      event: "presence",
      data: { controllers: [{ id: "op-ana" }] },
    });
    ana.close();
  });

  test("deduplica múltiplas conexões simultâneas do mesmo operador", async () => {
    const { controller, programId } = setupPresenceTest({
      "op-ana": makeProfile("op-ana", "Ana Souza", ROLES.VOLUNTEER, [producao]),
      "op-bruno": makeProfile("op-bruno", "Bruno Lima", ROLES.DEPARTMENT_MANAGER, [producao]),
    });
    const anaTab1 = openFakeStream(makeActor(ROLES.VOLUNTEER, "op-ana", [producao.id]), { id: programId });
    const anaTab2 = openFakeStream(makeActor(ROLES.VOLUNTEER, "op-ana", [producao.id]), { id: programId });
    const bruno = openFakeStream(makeActor(ROLES.DEPARTMENT_MANAGER, "op-bruno", [producao.id]), { id: programId });

    await controller.stream(bruno.req, bruno.res);
    await controller.stream(anaTab1.req, anaTab1.res);
    await controller.stream(anaTab2.req, anaTab2.res);

    const presenceEventsAfterJoin = bruno.received().filter((e) => e.event === "presence");
    expect(presenceEventsAfterJoin).toHaveLength(1);
    expect(anaTab2.received()[0].data.activeControllers).toHaveLength(2);

    anaTab1.close();
    expect(bruno.received().filter((e) => e.event === "presence")).toHaveLength(1);

    anaTab2.close();
    const presenceEventsAfterLeave = bruno.received().filter((e) => e.event === "presence");
    expect(presenceEventsAfterLeave).toHaveLength(2);
    expect(presenceEventsAfterLeave.at(-1).data.controllers.map((m) => m.id)).toEqual(["op-bruno"]);
    bruno.close();
  });

  test("espectadores não entram na lista nem recebem eventos de presença", async () => {
    const { controller, programId } = setupPresenceTest({
      "op-ana": makeProfile("op-ana", "Ana Souza", ROLES.VOLUNTEER, [producao]),
      vol: makeProfile("vol", "Voluntário Espectador", ROLES.VOLUNTEER, []),
    });
    const viewer = openFakeStream(outsider, { id: programId });
    const ana = openFakeStream(makeActor(ROLES.VOLUNTEER, "op-ana", [producao.id]), { id: programId });

    await controller.stream(viewer.req, viewer.res);
    expect(viewer.received()[0].data).not.toHaveProperty("activeControllers");

    await controller.stream(ana.req, ana.res);
    expect(ana.received()[0].data.activeControllers.map((m) => m.id)).toEqual(["op-ana"]);
    expect(viewer.received().filter((e) => e.event === "presence")).toEqual([]);

    ana.close();
    expect(viewer.received().filter((e) => e.event === "presence")).toEqual([]);
    viewer.close();
  });

  test("DEVELOPER nunca aparece na lista nem dispara eventos de presença, mas vê os demais inclusive ADMINISTRATOR", async () => {
    const { controller, programId } = setupPresenceTest({
      admin: makeProfile("admin", "Admin Igreja", ROLES.ADMINISTRATOR, []),
      "op-ana": makeProfile("op-ana", "Ana Souza", ROLES.VOLUNTEER, [producao]),
      dev: makeProfile("dev", "Dev Oculto", ROLES.DEVELOPER, []),
    });
    const dev = openFakeStream(makeActor(ROLES.DEVELOPER, "dev"), { id: programId });
    const admin = openFakeStream(makeActor(ROLES.ADMINISTRATOR, "admin"), { id: programId });
    const ana = openFakeStream(makeActor(ROLES.VOLUNTEER, "op-ana", [producao.id]), { id: programId });

    await controller.stream(dev.req, dev.res);
    expect(dev.received()[0].data.activeControllers).toEqual([]);

    await controller.stream(admin.req, admin.res);
    expect(admin.received()[0].data.activeControllers.map((m) => m.id)).toEqual(["admin"]);

    await controller.stream(ana.req, ana.res);
    expect(ana.received()[0].data.activeControllers.map((m) => m.id)).toEqual(["admin", "op-ana"]);
    expect(
      dev
        .received()
        .filter((e) => e.event === "presence")
        .at(-1)
        .data.controllers.map((m) => m.id),
    ).toEqual(["admin", "op-ana"]);

    const adminPresenceBeforeDevClose = admin.received().filter((e) => e.event === "presence").length;
    const anaPresenceBeforeDevClose = ana.received().filter((e) => e.event === "presence").length;

    dev.close();
    expect(admin.received().filter((e) => e.event === "presence")).toHaveLength(adminPresenceBeforeDevClose);
    expect(ana.received().filter((e) => e.event === "presence")).toHaveLength(anaPresenceBeforeDevClose);

    admin.close();
    ana.close();
  });
});
