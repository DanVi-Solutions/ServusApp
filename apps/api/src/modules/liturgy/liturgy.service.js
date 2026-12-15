import { AppError } from "../../shared/errors/AppError.js";
import { publishLiturgyUpdate } from "./liturgy.events.js";
import {
  assertCanAuthorizeLiturgyViewers,
  assertCanManageLiturgy,
  assertCanViewLiturgy,
  canAuthorizeLiturgyViewers,
  canManageLiturgy,
} from "./liturgy.policy.js";
import { liturgyRepository } from "./liturgy.repository.js";

const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

const cleanOptionalText = (value) => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
};

function toPublicSchedule(schedule) {
  return {
    id: schedule.id,
    name: schedule.name,
    description: schedule.description ?? null,
    scheduleAt: schedule.scheduleAt,
  };
}

function toPrivateSchedule(schedule) {
  return {
    ...toPublicSchedule(schedule),
    department: schedule.department,
  };
}

function computeRunningElapsed(liturgy, nowDate) {
  const base = liturgy.blockElapsedSeconds ?? 0;
  if (liturgy.timerStatus !== "RUNNING" || !liturgy.blockStartedAt) {
    return base;
  }
  const diffSeconds = Math.max(0, Math.floor((nowDate.getTime() - new Date(liturgy.blockStartedAt).getTime()) / 1000));
  return base + diffSeconds;
}

function deduplicateSchedulesByService(schedules) {
  const byKey = new Map();
  for (const schedule of schedules) {
    const timeKey = new Date(schedule.scheduleAt).toISOString();
    const key = `${timeKey}::${String(schedule.name ?? "").trim().toLowerCase()}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, schedule);
      continue;
    }
    const existingHasLiturgy = Boolean(existing.liturgy);
    const currentHasLiturgy = Boolean(schedule.liturgy);
    if (currentHasLiturgy && !existingHasLiturgy) {
      byKey.set(key, schedule);
    } else if (
      currentHasLiturgy === existingHasLiturgy &&
      schedule.department?.hasLiturgy &&
      !existing.department?.hasLiturgy
    ) {
      byKey.set(key, schedule);
    }
  }
  return [...byKey.values()];
}

export function createLiturgyService({
  repository = liturgyRepository,
  now = () => new Date(),
  publish = publishLiturgyUpdate,
} = {}) {
  function recentCutoff() {
    return new Date(now().getTime() - TWELVE_HOURS_MS);
  }

  function broadcast(schedule, liturgy) {
    const serverNow = now().toISOString();
    publish(schedule.id, {
      schedule: toPublicSchedule(schedule),
      liturgy,
      serverNow,
    });
    return serverNow;
  }

  async function findLiturgyScheduleOrThrow(scheduleId) {
    const schedule = await repository.findScheduleWithLiturgy(scheduleId);
    if (!schedule) {
      throw AppError.notFound("Culto (escala) não encontrado");
    }
    return schedule;
  }

  async function findAuthorizedForManageOrThrow(auth, scheduleId) {
    const [schedule, liturgyDepartment] = await Promise.all([
      findLiturgyScheduleOrThrow(scheduleId),
      repository.findLiturgyDepartment(),
    ]);
    assertCanManageLiturgy(auth, liturgyDepartment);
    return schedule;
  }

  return {
    async listPublic() {
      const rows = await repository.listPublicLiturgies({ from: recentCutoff() });
      return {
        items: rows
          .filter((row) => Boolean(row.liturgy))
          .map((row) => ({
            schedule: toPublicSchedule(row),
            liturgy: row.liturgy,
          })),
        serverNow: now().toISOString(),
      };
    },

    async getPublicByScheduleId(scheduleId) {
      const schedule = await repository.findScheduleWithLiturgy(scheduleId);
      if (!schedule || !schedule.liturgy?.published) {
        throw AppError.notFound("Liturgia não encontrada ou ainda não publicada");
      }
      return {
        schedule: toPublicSchedule(schedule),
        liturgy: schedule.liturgy,
        serverNow: now().toISOString(),
      };
    },

    async list(auth) {
      const department = await repository.findLiturgyDepartment();
      assertCanViewLiturgy(auth, department);
      const canManage = canManageLiturgy(auth, department);
      const canAuthorizeViewers = canAuthorizeLiturgyViewers(auth);

      const rawSchedules = await repository.listSchedulesForLiturgy({
        from: recentCutoff(),
        onlyPublished: !canManage,
      });
      const schedules = deduplicateSchedulesByService(rawSchedules);

      return {
        canManage,
        canAuthorizeViewers,
        department,
        schedules,
        serverNow: now().toISOString(),
      };
    },

    async listViewers(auth) {
      assertCanAuthorizeLiturgyViewers(auth);
      const rows = await repository.listViewerCandidates();
      return rows.map((row) => ({
        ...row,
        isProgrammerByDepartment: row.departments.some((d) => Boolean(d.hasLiturgy)),
      }));
    },

    async setViewerAccess(auth, credentialId, { canViewLiturgy: allowed }) {
      assertCanAuthorizeLiturgyViewers(auth);
      const target = await repository.findCredentialForViewerAccess(credentialId);
      if (!target || target.status === "INACTIVE") {
        throw AppError.notFound("Credencial não encontrada");
      }
      return repository.setCredentialLiturgyAccess(credentialId, allowed);
    },

    async getByScheduleId(auth, scheduleId) {
      const [schedule, liturgyDepartment] = await Promise.all([
        findLiturgyScheduleOrThrow(scheduleId),
        repository.findLiturgyDepartment(),
      ]);
      assertCanViewLiturgy(auth, liturgyDepartment);
      const canManage = canManageLiturgy(auth, liturgyDepartment);

      if (!canManage && !schedule.liturgy?.published) {
        throw AppError.notFound("Liturgia ainda não publicada para este culto");
      }

      return {
        canManage,
        schedule: toPrivateSchedule(schedule),
        liturgy: schedule.liturgy ?? null,
        serverNow: now().toISOString(),
      };
    },

    async updateSettings(auth, scheduleId, { published }) {
      const schedule = await findAuthorizedForManageOrThrow(auth, scheduleId);
      const existing = schedule.liturgy ?? (await repository.ensureLiturgy(scheduleId));
      const updated = await repository.updateLiturgy(existing.id, { published });
      const serverNow = broadcast(schedule, updated);

      return {
        canManage: true,
        schedule: toPrivateSchedule(schedule),
        liturgy: updated,
        serverNow,
      };
    },

    async createBlock(auth, scheduleId, data) {
      const schedule = await findAuthorizedForManageOrThrow(auth, scheduleId);
      const existing = schedule.liturgy ?? (await repository.ensureLiturgy(scheduleId));
      const updated = await repository.createBlock(existing.id, {
        title: data.title,
        durationSeconds: data.durationSeconds,
        responsible: cleanOptionalText(data.responsible) ?? null,
        notes: cleanOptionalText(data.notes) ?? null,
      });
      const serverNow = broadcast(schedule, updated);

      return {
        canManage: true,
        schedule: toPrivateSchedule(schedule),
        liturgy: updated,
        serverNow,
      };
    },

    async updateBlock(auth, scheduleId, blockId, data) {
      const schedule = await findAuthorizedForManageOrThrow(auth, scheduleId);
      const liturgy = schedule.liturgy;
      if (!liturgy) throw AppError.notFound("Liturgia não encontrada");

      const block = await repository.findBlockById(blockId);
      if (!block || block.liturgyId !== liturgy.id) {
        throw AppError.notFound("Bloco não encontrado nesta liturgia");
      }

      const patch = {};
      if (data.title !== undefined) patch.title = data.title;
      if (data.durationSeconds !== undefined) patch.durationSeconds = data.durationSeconds;
      if (data.responsible !== undefined) patch.responsible = cleanOptionalText(data.responsible);
      if (data.notes !== undefined) patch.notes = cleanOptionalText(data.notes);

      const updated = await repository.updateBlock(liturgy.id, blockId, patch);
      const serverNow = broadcast(schedule, updated);

      return {
        canManage: true,
        schedule: toPrivateSchedule(schedule),
        liturgy: updated,
        serverNow,
      };
    },

    async deleteBlock(auth, scheduleId, blockId) {
      const schedule = await findAuthorizedForManageOrThrow(auth, scheduleId);
      const liturgy = schedule.liturgy;
      if (!liturgy) throw AppError.notFound("Liturgia não encontrada");

      const block = await repository.findBlockById(blockId);
      if (!block || block.liturgyId !== liturgy.id) {
        throw AppError.notFound("Bloco não encontrado nesta liturgia");
      }

      let updated = await repository.deleteBlock(liturgy.id, blockId);

      if (liturgy.activeBlockId === blockId) {
        const nextBlock = updated.blocks[0] ?? null;
        updated = await repository.updateLiturgy(liturgy.id, {
          timerStatus: nextBlock ? "PAUSED" : "IDLE",
          activeBlockId: nextBlock ? nextBlock.id : null,
          blockStartedAt: null,
          blockElapsedSeconds: 0,
        });
      }

      const serverNow = broadcast(schedule, updated);

      return {
        canManage: true,
        schedule: toPrivateSchedule(schedule),
        liturgy: updated,
        serverNow,
      };
    },

    async reorderBlocks(auth, scheduleId, { blockIds }) {
      const schedule = await findAuthorizedForManageOrThrow(auth, scheduleId);
      const liturgy = schedule.liturgy;
      if (!liturgy) throw AppError.notFound("Liturgia não encontrada");

      const existingIds = new Set(liturgy.blocks.map((b) => b.id));
      const uniqueInput = new Set(blockIds);
      if (uniqueInput.size !== existingIds.size || blockIds.some((id) => !existingIds.has(id))) {
        throw AppError.badRequest("A lista de blocos deve conter todos os blocos atuais da liturgia");
      }

      const updated = await repository.reorderBlocks(liturgy.id, blockIds);
      const serverNow = broadcast(schedule, updated);

      return {
        canManage: true,
        schedule: toPrivateSchedule(schedule),
        liturgy: updated,
        serverNow,
      };
    },

    async controlTimer(auth, scheduleId, { action, blockId, deltaSeconds }) {
      const schedule = await findAuthorizedForManageOrThrow(auth, scheduleId);
      const liturgy = schedule.liturgy;
      if (!liturgy || liturgy.blocks.length === 0) {
        throw AppError.badRequest("Adicione ao menos um bloco antes de controlar o timer");
      }

      const nowDate = now();
      const blocks = liturgy.blocks;
      const currentIndex = blocks.findIndex((b) => b.id === liturgy.activeBlockId);
      let updated = liturgy;

      if (action === "START") {
        const target = blockId ? blocks.find((b) => b.id === blockId) : blocks[0];
        if (!target) throw AppError.notFound("Bloco não encontrado nesta liturgia");
        updated = await repository.updateLiturgy(liturgy.id, {
          timerStatus: "RUNNING",
          activeBlockId: target.id,
          blockStartedAt: nowDate,
          blockElapsedSeconds: 0,
        });
      } else if (action === "PAUSE") {
        if (liturgy.timerStatus === "RUNNING") {
          const elapsed = computeRunningElapsed(liturgy, nowDate);
          updated = await repository.updateLiturgy(liturgy.id, {
            timerStatus: "PAUSED",
            blockStartedAt: null,
            blockElapsedSeconds: elapsed,
          });
        }
      } else if (action === "RESUME") {
        const targetId = liturgy.activeBlockId ?? blocks[0]?.id ?? null;
        if (!targetId) throw AppError.badRequest("Nenhum bloco disponível para retomar");
        if (liturgy.timerStatus !== "RUNNING") {
          updated = await repository.updateLiturgy(liturgy.id, {
            timerStatus: "RUNNING",
            activeBlockId: targetId,
            blockStartedAt: nowDate,
          });
        }
      } else if (action === "SELECT") {
        const target = blocks.find((b) => b.id === blockId);
        if (!target) throw AppError.notFound("Bloco não encontrado nesta liturgia");
        const keepRunning = liturgy.timerStatus === "RUNNING";
        updated = await repository.updateLiturgy(liturgy.id, {
          timerStatus: keepRunning ? "RUNNING" : "PAUSED",
          activeBlockId: target.id,
          blockStartedAt: keepRunning ? nowDate : null,
          blockElapsedSeconds: 0,
        });
      } else if (action === "NEXT") {
        const nextBlock = currentIndex >= 0 ? blocks[currentIndex + 1] : blocks[0];
        if (!nextBlock) {
          updated = await repository.updateLiturgy(liturgy.id, {
            timerStatus: "FINISHED",
            activeBlockId: null,
            blockStartedAt: null,
            blockElapsedSeconds: 0,
          });
        } else {
          const keepRunning = liturgy.timerStatus === "RUNNING";
          updated = await repository.updateLiturgy(liturgy.id, {
            timerStatus: keepRunning ? "RUNNING" : "PAUSED",
            activeBlockId: nextBlock.id,
            blockStartedAt: keepRunning ? nowDate : null,
            blockElapsedSeconds: 0,
          });
        }
      } else if (action === "PREVIOUS") {
        const prevBlock = currentIndex > 0 ? blocks[currentIndex - 1] : blocks[0];
        const keepRunning = liturgy.timerStatus === "RUNNING";
        updated = await repository.updateLiturgy(liturgy.id, {
          timerStatus: keepRunning ? "RUNNING" : "PAUSED",
          activeBlockId: prevBlock.id,
          blockStartedAt: keepRunning ? nowDate : null,
          blockElapsedSeconds: 0,
        });
      } else if (action === "ADJUST") {
        const target = blocks[currentIndex] ?? blocks[0];
        if (!target) throw AppError.badRequest("Nenhum bloco ativo para ajustar o tempo");
        const nextElapsed = (liturgy.blockElapsedSeconds ?? 0) - deltaSeconds;
        updated = await repository.updateLiturgy(liturgy.id, {
          blockElapsedSeconds: nextElapsed,
        });
      } else if (action === "RESET") {
        updated = await repository.updateLiturgy(liturgy.id, {
          timerStatus: "IDLE",
          activeBlockId: null,
          blockStartedAt: null,
          blockElapsedSeconds: 0,
        });
      } else if (action === "FINISH") {
        updated = await repository.updateLiturgy(liturgy.id, {
          timerStatus: "FINISHED",
          activeBlockId: null,
          blockStartedAt: null,
          blockElapsedSeconds: 0,
        });
      }

      const serverNow = broadcast(schedule, updated);

      return {
        canManage: true,
        schedule: toPrivateSchedule(schedule),
        liturgy: updated,
        serverNow,
      };
    },
  };
}

export const liturgyService = createLiturgyService();
