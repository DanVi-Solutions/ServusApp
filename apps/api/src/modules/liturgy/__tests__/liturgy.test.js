import { describe, expect, jest, test } from "@jest/globals";
import { ROLES } from "../../../shared/auth/roles.js";
import { canAuthorizeLiturgyViewers, canManageLiturgy, canViewLiturgy } from "../liturgy.policy.js";
import { createLiturgyService } from "../liturgy.service.js";

const makeActor = (role, id, departmentIds = [], { canViewLiturgy: allowed = false } = {}) => ({
  id,
  name: id,
  username: id,
  role,
  status: "ACTIVE",
  canViewLiturgy: allowed,
  departmentIds,
});

function setupLiturgyFixture() {
  const producao = { id: "dept-prod", name: "Produção", hasLiturgy: true };
  const louvor = { id: "dept-louvor", name: "Louvor", hasLiturgy: false };

  let currentTime = new Date("2026-12-13T18:00:00.000Z");
  let nextId = 1;
  const publishedEvents = [];

  const schedules = new Map([
    [
      "sched-1",
      {
        id: "sched-1",
        name: "Culto de Domingo 18h",
        description: "Culto da noite",
        scheduleAt: new Date("2026-12-13T18:00:00.000Z"),
        departmentId: producao.id,
        department: producao,
        liturgy: null,
      },
    ],
    [
      "sched-louvor",
      {
        id: "sched-louvor",
        name: "Escala Louvor",
        description: null,
        scheduleAt: new Date("2026-12-13T18:00:00.000Z"),
        departmentId: louvor.id,
        department: louvor,
        liturgy: null,
      },
    ],
  ]);

  const cloneLiturgy = (lit) =>
    lit
      ? {
          ...lit,
          blocks: [...lit.blocks].sort((a, b) => a.position - b.position).map((b) => ({ ...b })),
        }
      : null;

  const findLiturgyById = (liturgyId) => {
    for (const s of schedules.values()) {
      if (s.liturgy?.id === liturgyId) return s.liturgy;
    }
    return null;
  };

  const repository = {
    async findLiturgyDepartment() {
      return producao;
    },
    async listSchedulesForLiturgy({ onlyPublished = false } = {}) {
      return [...schedules.values()]
        .filter((s) => (!onlyPublished ? true : Boolean(s.liturgy?.published)))
        .map((s) => ({ ...s, liturgy: cloneLiturgy(s.liturgy) }));
    },
    async listPublicLiturgies() {
      return [...schedules.values()]
        .filter((s) => Boolean(s.liturgy?.published))
        .map((s) => ({
          id: s.id,
          name: s.name,
          description: s.description,
          scheduleAt: s.scheduleAt,
          liturgy: cloneLiturgy(s.liturgy),
        }));
    },
    async findScheduleWithLiturgy(scheduleId) {
      const s = schedules.get(scheduleId);
      if (!s) return null;
      return { ...s, liturgy: cloneLiturgy(s.liturgy) };
    },
    async ensureLiturgy(scheduleId) {
      const s = schedules.get(scheduleId);
      if (!s.liturgy) {
        s.liturgy = {
          id: `lit-${nextId++}`,
          scheduleId,
          published: false,
          timerStatus: "IDLE",
          activeBlockId: null,
          blockStartedAt: null,
          blockElapsedSeconds: 0,
          createdAt: currentTime,
          updatedAt: currentTime,
          blocks: [],
        };
      }
      return cloneLiturgy(s.liturgy);
    },
    async updateLiturgy(liturgyId, data) {
      const lit = findLiturgyById(liturgyId);
      Object.assign(lit, data, { updatedAt: currentTime });
      return cloneLiturgy(lit);
    },
    async createBlock(liturgyId, data) {
      const lit = findLiturgyById(liturgyId);
      const maxPos = lit.blocks.reduce((acc, b) => Math.max(acc, b.position), -1);
      lit.blocks.push({
        id: `block-${nextId++}`,
        liturgyId,
        position: maxPos + 1,
        ...data,
        createdAt: currentTime,
        updatedAt: currentTime,
      });
      return cloneLiturgy(lit);
    },
    async findBlockById(blockId) {
      for (const s of schedules.values()) {
        const found = s.liturgy?.blocks.find((b) => b.id === blockId);
        if (found) return { ...found };
      }
      return null;
    },
    async updateBlock(liturgyId, blockId, data) {
      const lit = findLiturgyById(liturgyId);
      const block = lit.blocks.find((b) => b.id === blockId);
      Object.assign(block, data, { updatedAt: currentTime });
      return cloneLiturgy(lit);
    },
    async deleteBlock(liturgyId, blockId) {
      const lit = findLiturgyById(liturgyId);
      lit.blocks = lit.blocks.filter((b) => b.id !== blockId);
      return cloneLiturgy(lit);
    },
    async reorderBlocks(liturgyId, blockIds) {
      const lit = findLiturgyById(liturgyId);
      blockIds.forEach((id, idx) => {
        const block = lit.blocks.find((b) => b.id === id);
        if (block) block.position = idx;
      });
      return cloneLiturgy(lit);
    },
  };

  const publish = jest.fn((scheduleId, payload) => {
    publishedEvents.push({ scheduleId, payload });
  });

  const service = createLiturgyService({
    repository,
    now: () => currentTime,
    publish,
  });

  return {
    producao,
    louvor,
    service,
    publish,
    publishedEvents,
    advanceSeconds(seconds) {
      currentTime = new Date(currentTime.getTime() + seconds * 1000);
    },
  };
}

describe("liturgy.policy", () => {
  const producao = { id: "dept-prod", name: "Produção", hasLiturgy: true };

  test("permite DEVELOPER, ADMINISTRATOR, GENERAL_MANAGER e membros de Produção", () => {
    expect(canManageLiturgy(makeActor(ROLES.DEVELOPER, "dev"), producao)).toBe(true);
    expect(canManageLiturgy(makeActor(ROLES.ADMINISTRATOR, "adm"), producao)).toBe(true);
    expect(canManageLiturgy(makeActor(ROLES.GENERAL_MANAGER, "gm"), producao)).toBe(true);
    expect(canManageLiturgy(makeActor(ROLES.VOLUNTEER, "vol-prod", ["dept-prod"]), producao)).toBe(true);
  });

  test("bloqueia voluntários e gerentes de outros ministérios", () => {
    expect(canManageLiturgy(makeActor(ROLES.VOLUNTEER, "vol-outro", ["dept-louvor"]), producao)).toBe(false);
    expect(canManageLiturgy(makeActor(ROLES.DEPARTMENT_MANAGER, "mgr-outro", ["dept-louvor"]), producao)).toBe(false);
    expect(canManageLiturgy(makeActor(ROLES.SCHEDULER_MANAGER, "sch-outro", ["dept-louvor"]), producao)).toBe(false);
  });

  test("modo espectador exige autorização (ou ser programador) e só devs/admins/líder geral autorizam", () => {
    expect(canViewLiturgy(makeActor(ROLES.VOLUNTEER, "vol-sem", ["dept-louvor"]), producao)).toBe(false);
    expect(
      canViewLiturgy(makeActor(ROLES.VOLUNTEER, "vol-com", ["dept-louvor"], { canViewLiturgy: true }), producao),
    ).toBe(true);
    expect(canViewLiturgy(makeActor(ROLES.VOLUNTEER, "vol-prod", ["dept-prod"]), producao)).toBe(true);

    expect(canAuthorizeLiturgyViewers(makeActor(ROLES.DEVELOPER, "dev"))).toBe(true);
    expect(canAuthorizeLiturgyViewers(makeActor(ROLES.ADMINISTRATOR, "adm"))).toBe(true);
    expect(canAuthorizeLiturgyViewers(makeActor(ROLES.GENERAL_MANAGER, "gm"))).toBe(true);
    expect(canAuthorizeLiturgyViewers(makeActor(ROLES.DEPARTMENT_MANAGER, "mgr"))).toBe(false);
    expect(canAuthorizeLiturgyViewers(makeActor(ROLES.VOLUNTEER, "vol-prod", ["dept-prod"]))).toBe(false);
  });
});

describe("liturgy.service", () => {
  test("programador cria blocos, publica e espectador público passa a enxergar", async () => {
    const { service, publish } = setupLiturgyFixture();
    const prodVolunteer = makeActor(ROLES.VOLUNTEER, "vol-prod", ["dept-prod"]);
    const otherVolunteer = makeActor(ROLES.VOLUNTEER, "vol-louvor", ["dept-louvor"]);

    await expect(service.getPublicByScheduleId("sched-1")).rejects.toThrow(/não encontrada/i);

    const created = await service.createBlock(prodVolunteer, "sched-1", {
      title: "Abertura e Oração",
      durationSeconds: 300,
      responsible: "Pr. João",
    });
    expect(created.liturgy.blocks).toHaveLength(1);
    expect(publish).toHaveBeenCalledTimes(1);

    await expect(
      service.createBlock(otherVolunteer, "sched-1", { title: "Invasão", durationSeconds: 120 }),
    ).rejects.toThrow(/Produção/);

    await service.updateSettings(prodVolunteer, "sched-1", { published: true });

    const pubList = await service.listPublic();
    expect(pubList.items).toHaveLength(1);
    expect(pubList.items[0].liturgy.blocks[0].title).toBe("Abertura e Oração");

    // Produção também pode programar cultos em que não está escalada (ex.: sched-louvor)
    const otherServiceBlock = await service.createBlock(prodVolunteer, "sched-louvor", {
      title: "Boas-vindas",
      durationSeconds: 180,
    });
    expect(otherServiceBlock.liturgy.blocks).toHaveLength(1);
  });

  test("controla timer em tempo real (START, PAUSE, RESUME, ADJUST, NEXT, FINISH)", async () => {
    const { service, advanceSeconds } = setupLiturgyFixture();
    const admin = makeActor(ROLES.ADMINISTRATOR, "adm");

    await service.createBlock(admin, "sched-1", { title: "Louvor", durationSeconds: 600 });
    await service.createBlock(admin, "sched-1", { title: "Palavra", durationSeconds: 1800 });

    const started = await service.controlTimer(admin, "sched-1", { action: "START" });
    expect(started.liturgy.timerStatus).toBe("RUNNING");
    expect(started.liturgy.activeBlockId).toBe(started.liturgy.blocks[0].id);

    advanceSeconds(45);
    const paused = await service.controlTimer(admin, "sched-1", { action: "PAUSE" });
    expect(paused.liturgy.timerStatus).toBe("PAUSED");
    expect(paused.liturgy.blockElapsedSeconds).toBe(45);
    expect(paused.liturgy.blockStartedAt).toBeNull();

    const adjusted = await service.controlTimer(admin, "sched-1", { action: "ADJUST", deltaSeconds: 60 });
    expect(adjusted.liturgy.blocks[0].durationSeconds).toBe(600);
    expect(adjusted.liturgy.blockElapsedSeconds).toBe(-15);

    const resumed = await service.controlTimer(admin, "sched-1", { action: "RESUME" });
    expect(resumed.liturgy.timerStatus).toBe("RUNNING");

    const next = await service.controlTimer(admin, "sched-1", { action: "NEXT" });
    expect(next.liturgy.activeBlockId).toBe(next.liturgy.blocks[1].id);
    expect(next.liturgy.blockElapsedSeconds).toBe(0);
    expect(next.liturgy.timerStatus).toBe("RUNNING");

    const finished = await service.controlTimer(admin, "sched-1", { action: "NEXT" });
    expect(finished.liturgy.timerStatus).toBe("FINISHED");
    expect(finished.liturgy.activeBlockId).toBeNull();
  });
});
