import { AppError } from "../../shared/errors/AppError.js";
import { isPrismaError } from "../../shared/errors/prismaErrors.js";
import { messages } from "../notifications/notifications.messages.js";
import { notifier as defaultNotifier } from "../notifications/notifications.notifier.js";
import {
  WATCH_CHANNEL,
  programChannel,
  publish as publishEvent,
  screenChannel,
  subscriberCount,
} from "./liturgy.events.js";
import {
  assertCanManageLiturgy,
  assertCanViewProgram,
  canManageLiturgy,
  canViewReturnScreens,
  liturgyDepartmentOf,
} from "./liturgy.policy.js";
import { liturgyRepository } from "./liturgy.repository.js";
import {
  PROGRAM_EXPIRY_AFTER_END_MS,
  PROGRAM_STATUS,
  autoAdvanceDueAtOf,
  claimedWindowOf,
  computeRunningElapsed,
  currentProgramOf,
  hasNextBlock,
  isBeforePlannedEnd,
  isHoldingScreen,
  isProgramEnded,
  programEndOf,
  programExpiresAtOf,
  programNameOf,
  programStartOf,
  programStatusOf,
  reservationOf,
  reservationsOverlap,
  screenReleaseAtOf,
  toProgram,
  toRun,
  toScreenFeed,
  toViewerProgram,
  viewerIdsOf,
} from "./liturgy.state.js";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const PROGRAM_LIST_LOOKBACK_MS = PROGRAM_EXPIRY_AFTER_END_MS;
const AGENDA_OPTIONS_LOOKBACK_MS = 3 * 60 * 60 * 1000;
const AGENDA_OPTIONS_LIMIT = 20;
const MISSCLICK_WINDOW_MS = 15 * 1000;

const cleanOptionalText = (value) => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
};

const violatesUniqueOn = (error, ...columns) =>
  isPrismaError(error, "P2002") && columns.some((column) => JSON.stringify(error.meta ?? {}).includes(column));

const byStartTime = (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();

const timeFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

const plannedBlockOf = ({ title, durationSeconds, responsible, notes }, position) => ({
  position,
  title,
  durationSeconds,
  responsible,
  notes,
});

function scheduleTimeout(work, delayMs) {
  const timeout = setTimeout(work, delayMs);
  timeout.unref();
  return () => clearTimeout(timeout);
}

const describeReservation = ({ from, until }) => `${timeFormatter.format(from)} até ${timeFormatter.format(until)}`;

export function createLiturgyService({
  repository = liturgyRepository,
  now = () => new Date(),
  publish = publishEvent,
  countDisplays = subscriberCount,
  notifier = defaultNotifier,
  scheduleOnce = scheduleTimeout,
} = {}) {
  const lastProgramByScreen = new Map();
  const cancelAutoAdvance = new Map();

  const relevantSince = (nowDate) => new Date(nowDate.getTime() - ONE_DAY_MS);

  async function loadAccess() {
    const accessDepartments = await repository.findAccessDepartments();
    return { accessDepartments, liturgyDepartment: liturgyDepartmentOf(accessDepartments) };
  }

  async function assertManage(auth) {
    const { liturgyDepartment } = await loadAccess();
    assertCanManageLiturgy(auth, liturgyDepartment);
  }

  async function findProgramOrThrow(id) {
    const program = await repository.findProgram(id);
    if (!program) {
      throw AppError.notFound("Programação não encontrada");
    }
    return program;
  }

  function present(liturgy, nowDate) {
    const connectedDisplays = liturgy.returnScreenId ? countDisplays(screenChannel(liturgy.returnScreenId)) : 0;
    return toProgram(liturgy, nowDate, { connectedDisplays });
  }

  function presentFor(canManage, liturgy, nowDate) {
    const program = present(liturgy, nowDate);
    return canManage ? program : toViewerProgram(program);
  }

  function assertScreenAvailable(screen, candidate, nowDate) {
    const wanted = claimedWindowOf(candidate, nowDate);
    const conflict = screen.liturgies
      .filter((other) => other.id !== candidate.id)
      .map((other) => ({ other, reservation: claimedWindowOf(other, nowDate) }))
      .find(({ reservation }) => reservation.from < reservation.until && reservationsOverlap(wanted, reservation));

    if (conflict) {
      throw AppError.conflict(
        `A tela "${screen.name}" já está reservada para "${programNameOf(conflict.other)}" ` +
          `(${describeReservation(conflict.reservation)}). Escolha outra tela ou outro período.`,
      );
    }
  }

  async function translateAgendaConflict(operation) {
    try {
      return await operation();
    } catch (error) {
      if (violatesUniqueOn(error, "agenda_event_id", "agendaEventId")) {
        throw AppError.conflict("Este culto da agenda já possui uma programação");
      }
      throw error;
    }
  }

  function saveReservingScreen(screenId, candidate, write) {
    if (!screenId) {
      return translateAgendaConflict(() => write(repository));
    }
    return translateAgendaConflict(() =>
      repository.withScreenLock(screenId, async (scoped) => {
        const nowDate = now();
        const screen = await scoped.findScreenWithPrograms(screenId, relevantSince(nowDate));
        if (!screen) {
          throw AppError.notFound("Tela de retorno não encontrada");
        }
        assertScreenAvailable(screen, candidate, nowDate);
        return write(scoped);
      }),
    );
  }

  async function publishScreenFeed(screenId, nowDate) {
    if (countDisplays(screenChannel(screenId)) === 0) return;
    const screen = await repository.findScreenWithPrograms(screenId, relevantSince(nowDate));
    if (!screen) return;
    lastProgramByScreen.set(screenId, currentProgramOf(screen.liturgies, nowDate)?.id ?? null);
    publish(screenChannel(screenId), "update", toScreenFeed(screen, nowDate));
  }

  async function broadcast(previous, updated) {
    const nowDate = now();
    const serverNow = nowDate.toISOString();

    if (updated) {
      scheduleAutoAdvance(updated);
      const program = present(updated, nowDate);
      const viewerIds = viewerIdsOf(updated);
      publish(programChannel(updated.id), "update", { program, viewerIds, serverNow });
      publish(WATCH_CHANNEL, "update", { program, viewerIds, serverNow });
    } else if (previous) {
      cancelAutoAdvance.get(previous.id)?.();
      cancelAutoAdvance.delete(previous.id);
      publish(programChannel(previous.id), "removed", { id: previous.id, serverNow });
      publish(WATCH_CHANNEL, "removed", { id: previous.id, serverNow });
    }

    const screenIds = new Set([previous?.returnScreenId, updated?.returnScreenId].filter(Boolean));
    for (const screenId of screenIds) {
      await publishScreenFeed(screenId, nowDate);
    }

    return nowDate;
  }

  function notifyViewerAccess(program, credentialId, { canView, changedBy }) {
    const buildMessage = canView ? messages.programViewGranted : messages.programViewRevoked;
    const about = { id: program.id, name: programNameOf(program), startsAt: programStartOf(program) };
    return notifier.to([credentialId], buildMessage(about), { except: changedBy });
  }

  async function commit(previous, updated) {
    const nowDate = await broadcast(previous, updated);
    return {
      canManage: true,
      program: present(updated, nowDate),
      serverNow: nowDate.toISOString(),
    };
  }

  function controlledByOtherConflict() {
    return AppError.conflict(
      "A programação acabou de mudar, por outra pessoa ou pelo avanço automático. A tela foi atualizada; confira e tente de novo.",
      { reason: "CONTROL_REVISION_CHANGED" },
    );
  }

  function assertReservationStarted(program) {
    if (!program.returnScreenId) return;
    const { from } = reservationOf(program, now());
    if (now() < from) {
      throw AppError.conflict(
        `A tela "${program.returnScreen.name}" só fica reservada para este culto a partir de ${timeFormatter.format(from)}. ` +
          "Inicie a programação a partir desse horário.",
      );
    }
  }

  async function assertScreenReleasedByOthers(program) {
    if (!program.returnScreenId) return;
    const nowDate = now();
    const screen = await repository.findScreenWithPrograms(program.returnScreenId, relevantSince(nowDate));
    const holders = (screen?.liturgies ?? []).filter(
      (other) =>
        other.id !== program.id &&
        programStatusOf(other) !== PROGRAM_STATUS.RESERVED &&
        isHoldingScreen(other, nowDate),
    );
    const holder = currentProgramOf(holders, nowDate);
    if (!holder) return;

    if (programStatusOf(holder) === PROGRAM_STATUS.LIVE) {
      throw AppError.conflict(
        `A tela "${screen.name}" está ao vivo com "${programNameOf(holder)}". Encerre aquela programação antes de iniciar esta.`,
      );
    }
    throw AppError.conflict(
      `A tela "${screen.name}" ainda está com "${programNameOf(holder)}" e será liberada em ` +
        `${timeFormatter.format(screenReleaseAtOf(holder))}. Aguarde ou peça para liberarem a tela.`,
    );
  }

  function assertCanReleaseScreen(program) {
    if (!program.returnScreenId || !program.finishedAt) return;
    if (programStatusOf(program) === PROGRAM_STATUS.LIVE || !isBeforePlannedEnd(program, now())) return;
    throw AppError.conflict(
      "A tela continua reservada até o fim previsto do culto " +
        `(${timeFormatter.format(programEndOf(program))}) e será liberada automaticamente.`,
    );
  }

  function assertKeepsPastBlocks(program, blockIds) {
    if (programStatusOf(program) !== PROGRAM_STATUS.LIVE) return;
    const activeIndex = program.blocks.findIndex((block) => block.id === program.activeBlockId);
    const isLockedBlockMoved = program.blocks
      .slice(0, activeIndex + 1)
      .some((block, index) => block.id !== blockIds[index]);
    if (isLockedBlockMoved) {
      throw AppError.conflict("Só é possível reordenar os blocos que ainda não aconteceram.");
    }
  }

  function assertPeriodNotExpired(candidate) {
    if (programExpiresAtOf(candidate) <= now()) {
      throw AppError.badRequest("O período deste culto já terminou");
    }
  }

  function assertCanEnableAutoAdvance(program) {
    if (!hasNextBlock(program)) {
      throw AppError.conflict("Este é o último bloco: não há próximo bloco para avançar.");
    }
    const activeBlock = program.blocks.find((block) => block.id === program.activeBlockId);
    if (computeRunningElapsed(program, now()) >= activeBlock.durationSeconds) {
      throw AppError.conflict("O tempo deste bloco já acabou. Adicione tempo ou avance para o próximo bloco.");
    }
  }

  function assertProgramEditable(program) {
    if (isProgramEnded(program, now())) {
      throw AppError.conflict("Esta programação já foi encerrada e não pode mais ser editada");
    }
  }

  async function runTimerCommand(program, { action, blockId, deltaSeconds, enabled, expectedRevision }) {
    const currentRevision = program.controlRevision ?? 0;
    if (expectedRevision !== undefined && expectedRevision !== currentRevision) {
      throw controlledByOtherConflict();
    }
    const isLive = programStatusOf(program) === PROGRAM_STATUS.LIVE;
    if (action !== "START" && !isLive) {
      throw AppError.conflict("A programação não está ao vivo");
    }
    if (action === "START" && !isLive && isProgramEnded(program, now())) {
      throw AppError.conflict("Esta programação já foi encerrada");
    }
    const blocks = program.blocks;
    if (blocks.length === 0) {
      throw AppError.badRequest("Adicione ao menos um bloco antes de iniciar a programação");
    }
    if (action === "START" && !isLive) {
      await assertScreenReleasedByOthers(program);
      assertReservationStarted(program);
    }

    const nowDate = now();
    const currentIndex = blocks.findIndex((b) => b.id === program.activeBlockId);
    const currentBlock = blocks[currentIndex] ?? null;
    const keepRunning = program.timerStatus === "RUNNING";
    const currentTiming = () => {
      const elapsedSeconds = computeRunningElapsed(program, nowDate);
      const remainderMs =
        keepRunning && program.blockStartedAt
          ? Math.max(0, nowDate.getTime() - new Date(program.blockStartedAt).getTime()) % 1000
          : 0;
      return { elapsedSeconds, remainderMs };
    };
    const elapsedOfRecordedBlock = (block) => {
      if (Number.isFinite(block.elapsedSeconds)) return block.elapsedSeconds;
      return Number.isFinite(block.varianceSeconds) ? block.durationSeconds + block.varianceSeconds : 0;
    };
    const elapsedReturningTo = (targetIndex) =>
      blocks.slice(targetIndex, currentIndex).reduce((sum, block) => sum + elapsedOfRecordedBlock(block), 0) +
      currentTiming().elapsedSeconds;
    const recordCurrent = () => {
      if (!currentBlock) return [];
      const { elapsedSeconds } = currentTiming();
      return [
        {
          blockId: currentBlock.id,
          elapsedSeconds,
          varianceSeconds: elapsedSeconds - currentBlock.durationSeconds,
        },
      ];
    };
    const clearBlockProgress = (fromIndex = 0, toIndex = blocks.length - 1) =>
      blocks
        .slice(Math.max(0, fromIndex), toIndex + 1)
        .filter(
          (block) =>
            (block.varianceSeconds !== null && block.varianceSeconds !== undefined) ||
            (block.elapsedSeconds !== null && block.elapsedSeconds !== undefined),
        )
        .map((block) => ({ blockId: block.id, elapsedSeconds: null, varianceSeconds: null }));
    const isMissclickReversal = (snapshot, fromId, toId) => {
      if (!snapshot || snapshot.toBlockId !== fromId || snapshot.fromBlockId !== toId) return false;
      const atMs = Date.parse(snapshot.at);
      return Number.isFinite(atMs) && nowDate.getTime() - atMs <= MISSCLICK_WINDOW_MS;
    };
    const transitionTo = (targetIndex) => {
      const target = blocks[targetIndex];
      const snapshot = program.lastTransition;
      if (currentBlock && isMissclickReversal(snapshot, currentBlock.id, target.id)) {
        const extraMs =
          keepRunning && snapshot.wasRunning ? Math.max(0, nowDate.getTime() - Date.parse(snapshot.at)) : 0;
        const totalMs = (snapshot.fromElapsedSeconds ?? 0) * 1000 + (snapshot.fromRemainderMs ?? 0) + extraMs;
        const validIds = new Set(blocks.map((block) => block.id));
        return {
          patch: {
            timerStatus: keepRunning ? "RUNNING" : "PAUSED",
            activeBlockId: target.id,
            blockStartedAt: keepRunning ? new Date(nowDate.getTime() - (totalMs % 1000)) : null,
            blockElapsedSeconds: Math.floor(totalMs / 1000),
            autoAdvance: false,
            lastTransition: null,
          },
          changes: (snapshot.previousBlocks ?? []).filter((entry) => validIds.has(entry.blockId)),
        };
      }

      const changes = targetIndex > currentIndex ? recordCurrent() : clearBlockProgress(targetIndex, currentIndex);
      const byId = new Map(blocks.map((block) => [block.id, block]));
      const previousBlocks = changes.map(({ blockId: changedId }) => {
        const prev = byId.get(changedId);
        return {
          blockId: changedId,
          elapsedSeconds: prev?.elapsedSeconds ?? null,
          varianceSeconds: prev?.varianceSeconds ?? null,
        };
      });
      const { elapsedSeconds: currentElapsed, remainderMs } = currentTiming();
      const nextElapsed = targetIndex < currentIndex ? elapsedReturningTo(targetIndex) : 0;
      const nextSnapshot = currentBlock
        ? {
            fromBlockId: currentBlock.id,
            toBlockId: target.id,
            at: nowDate.toISOString(),
            wasRunning: keepRunning,
            fromElapsedSeconds: currentElapsed,
            fromRemainderMs: remainderMs,
            previousBlocks,
          }
        : null;

      return {
        patch: {
          timerStatus: keepRunning ? "RUNNING" : "PAUSED",
          activeBlockId: target.id,
          blockStartedAt: keepRunning ? new Date(nowDate.getTime() - remainderMs) : null,
          blockElapsedSeconds: nextElapsed,
          autoAdvance: false,
          lastTransition: nextSnapshot,
        },
        changes,
      };
    };
    const isFinishing = action === "FINISH" || (action === "NEXT" && currentIndex === blocks.length - 1);

    if (isFinishing) {
      const recorded = new Map(recordCurrent().map((change) => [change.blockId, change.varianceSeconds]));
      const finished = await repository.finishProgram(program.id, {
        data: {
          timerStatus: "FINISHED",
          activeBlockId: null,
          blockStartedAt: null,
          blockElapsedSeconds: 0,
          autoAdvance: false,
          lastTransition: null,
          controlStartedAt: null,
          finishedAt: nowDate,
        },
        run: {
          startedAt: program.controlStartedAt ?? nowDate,
          finishedAt: nowDate,
          blocks: blocks.map((block, position) => ({
            ...plannedBlockOf(block, position),
            varianceSeconds: recorded.get(block.id) ?? block.varianceSeconds ?? null,
          })),
        },
        expectedRevision: currentRevision,
      });
      if (!finished) throw controlledByOtherConflict();
      return commit(program, finished);
    }

    let patch = null;
    let blockChanges = [];

    if (action === "START") {
      const target = blockId ? blocks.find((b) => b.id === blockId) : blocks[0];
      if (!target) throw AppError.notFound("Bloco não encontrado nesta programação");
      patch = {
        timerStatus: "PAUSED",
        activeBlockId: target.id,
        blockStartedAt: null,
        blockElapsedSeconds: 0,
        autoAdvance: false,
        lastTransition: null,
        controlStartedAt: isLive ? program.controlStartedAt : nowDate,
        finishedAt: null,
      };
      blockChanges = clearBlockProgress();
    } else if (action === "PAUSE") {
      if (keepRunning) {
        patch = {
          timerStatus: "PAUSED",
          blockStartedAt: null,
          blockElapsedSeconds: currentTiming().elapsedSeconds,
          lastTransition: null,
        };
      }
    } else if (action === "RESUME") {
      if (!keepRunning) {
        patch = {
          timerStatus: "RUNNING",
          activeBlockId: program.activeBlockId ?? blocks[0].id,
          blockStartedAt: nowDate,
          lastTransition: null,
        };
      }
    } else if (action === "SELECT") {
      const target = blocks.find((b) => b.id === blockId);
      if (!target) throw AppError.notFound("Bloco não encontrado nesta programação");
      const targetIndex = blocks.indexOf(target);
      if (targetIndex !== currentIndex) {
        ({ patch, changes: blockChanges } = transitionTo(targetIndex));
      }
    } else if (action === "NEXT") {
      ({ patch, changes: blockChanges } = transitionTo(currentIndex + 1));
    } else if (action === "PREVIOUS") {
      const targetIndex = Math.max(0, currentIndex - 1);
      if (targetIndex !== currentIndex) {
        ({ patch, changes: blockChanges } = transitionTo(targetIndex));
      }
    } else if (action === "ADJUST") {
      if (currentIndex < 0) throw AppError.badRequest("Nenhum bloco ativo para ajustar o tempo");
      patch = {
        blockElapsedSeconds: (program.blockElapsedSeconds ?? 0) - deltaSeconds,
        lastTransition: null,
      };
    } else if (action === "AUTO_ADVANCE") {
      if (enabled !== program.autoAdvance) {
        if (enabled) assertCanEnableAutoAdvance(program);
        patch = { autoAdvance: enabled, lastTransition: null };
      }
    } else if (action === "RESTART_BLOCK") {
      if (currentIndex < 0) throw AppError.badRequest("Nenhum bloco ativo para reiniciar o tempo");
      patch = {
        blockStartedAt: keepRunning ? nowDate : null,
        blockElapsedSeconds: 0,
        lastTransition: null,
      };
    }

    if (!patch) return commit(program, program);
    const updated = await repository.updateProgramTimer(program.id, patch, {
      blockChanges,
      expectedRevision: currentRevision,
    });
    if (!updated) throw controlledByOtherConflict();
    return commit(program, updated);
  }

  async function advanceWhenDue(id) {
    cancelAutoAdvance.delete(id);
    const program = await repository.findProgram(id);
    const dueAt = program && autoAdvanceDueAtOf(program);
    if (!dueAt) return;
    if (dueAt > now()) {
      scheduleAutoAdvance(program);
      return;
    }
    const command = hasNextBlock(program) ? { action: "NEXT" } : { action: "AUTO_ADVANCE", enabled: false };
    await runTimerCommand(program, command);
  }

  function scheduleAutoAdvance(program) {
    cancelAutoAdvance.get(program.id)?.();
    cancelAutoAdvance.delete(program.id);
    const dueAt = autoAdvanceDueAtOf(program);
    if (!dueAt) return;
    const advance = () =>
      advanceWhenDue(program.id).catch((error) => {
        if (error instanceof AppError) return;
        console.error("Falha no avanço automático da programação", error);
      });
    cancelAutoAdvance.set(program.id, scheduleOnce(advance, Math.max(0, dueAt.getTime() - now().getTime())));
  }

  return {
    async list(auth) {
      const { accessDepartments, liturgyDepartment } = await loadAccess();
      const canManage = canManageLiturgy(auth, liturgyDepartment);
      const nowDate = now();
      const rows = await repository.listPrograms({
        since: new Date(nowDate.getTime() - PROGRAM_LIST_LOOKBACK_MS),
        viewerId: canManage ? null : auth.id,
      });

      return {
        canManage,
        canViewReturnScreens: canViewReturnScreens(auth, accessDepartments),
        hasLiturgyDepartment: Boolean(liturgyDepartment),
        items: rows.map((row) => presentFor(canManage, row, nowDate)).sort(byStartTime),
        serverNow: nowDate.toISOString(),
      };
    },

    async listWatching(auth) {
      const { liturgyDepartment } = await loadAccess();
      const nowDate = now();
      const canManage = canManageLiturgy(auth, liturgyDepartment);
      const rows = await repository.listPrograms({
        since: new Date(nowDate.getTime() - PROGRAM_LIST_LOOKBACK_MS),
        viewerId: canManage ? null : auth.id,
      });
      return {
        canManage,
        items: rows
          .filter((row) => programStatusOf(row) === PROGRAM_STATUS.LIVE)
          .map((row) => presentFor(canManage, row, nowDate))
          .sort(byStartTime),
        serverNow: nowDate.toISOString(),
      };
    },

    async listAgendaOptions(auth) {
      await assertManage(auth);
      const nowDate = now();
      return repository.listAgendaOptions({
        from: new Date(nowDate.getTime() - AGENDA_OPTIONS_LOOKBACK_MS),
        endsAfter: nowDate,
        limit: AGENDA_OPTIONS_LIMIT,
      });
    },

    async getById(auth, id) {
      const { liturgyDepartment } = await loadAccess();
      const program = await findProgramOrThrow(id);
      assertCanViewProgram(auth, liturgyDepartment, program);
      const nowDate = now();
      const canManage = canManageLiturgy(auth, liturgyDepartment);
      return {
        canManage,
        program: presentFor(canManage, program, nowDate),
        serverNow: nowDate.toISOString(),
      };
    },

    async getPresenceProfile(auth) {
      return repository.findPresenceProfile(auth.id);
    },

    async create(auth, { agendaEventId, name, startsAt, endsAt, returnScreenId, screenLeadMinutes = 0 }) {
      await assertManage(auth);

      let data;
      if (agendaEventId) {
        const agendaEvent = await repository.findAgendaEvent(agendaEventId);
        if (!agendaEvent) {
          throw AppError.notFound("Culto da agenda não encontrado");
        }
        if (agendaEvent.liturgy) {
          throw AppError.conflict("Este culto da agenda já possui uma programação");
        }
        data = {
          agendaEventId,
          name: agendaEvent.name,
          startsAt: agendaEvent.startsAt,
          endsAt: agendaEvent.endsAt,
        };
      } else {
        data = { name, startsAt: new Date(startsAt), endsAt: new Date(endsAt) };
      }
      assertPeriodNotExpired(data);

      data.screenLeadMinutes = returnScreenId ? screenLeadMinutes : 0;
      if (returnScreenId) data.returnScreenId = returnScreenId;

      const created = await saveReservingScreen(returnScreenId, { ...data, timerStatus: "IDLE" }, (scoped) =>
        scoped.createProgram(data),
      );
      return commit(null, created);
    },

    async update(auth, id, { name, startsAt, endsAt, returnScreenId, screenLeadMinutes, displayFocus }) {
      await assertManage(auth);
      const program = await findProgramOrThrow(id);
      const isReleaseOnly =
        returnScreenId === null &&
        name === undefined &&
        startsAt === undefined &&
        endsAt === undefined &&
        screenLeadMinutes === undefined &&
        displayFocus === undefined;
      if (!isReleaseOnly) {
        assertProgramEditable(program);
      }
      const patch = {};

      const changesPeriod = startsAt !== undefined || endsAt !== undefined;
      if (name !== undefined || changesPeriod) {
        if (program.agendaEventId) {
          throw AppError.badRequest("O nome e o horário de cultos da agenda são definidos na própria Agenda");
        }
        if (name !== undefined) patch.name = name;
        if (startsAt !== undefined) patch.startsAt = new Date(startsAt);
        if (endsAt !== undefined) patch.endsAt = new Date(endsAt);
        const nextStart = patch.startsAt ?? program.startsAt;
        const nextEnd = patch.endsAt ?? program.endsAt;
        if (nextEnd <= nextStart) {
          throw AppError.badRequest("O fim do culto precisa ser depois do início");
        }
        if (changesPeriod) assertPeriodNotExpired({ ...program, ...patch });
      }

      if (displayFocus !== undefined) patch.displayFocus = displayFocus;
      if (screenLeadMinutes !== undefined) patch.screenLeadMinutes = screenLeadMinutes;
      if (returnScreenId !== undefined) patch.returnScreenId = returnScreenId;
      if (returnScreenId === null) {
        assertCanReleaseScreen(program);
        patch.screenLeadMinutes = 0;
      }

      const targetScreenId = returnScreenId !== undefined ? returnScreenId : program.returnScreenId;
      const changesReservation =
        Boolean(targetScreenId) && (returnScreenId !== undefined || changesPeriod || screenLeadMinutes !== undefined);

      const updated = await saveReservingScreen(
        changesReservation ? targetScreenId : null,
        { ...program, ...patch },
        (scoped) => scoped.updateProgram(id, patch),
      );
      return commit(program, updated);
    },

    async remove(auth, id) {
      await assertManage(auth);
      const program = await findProgramOrThrow(id);
      if (programStatusOf(program) === PROGRAM_STATUS.LIVE) {
        throw AppError.conflict("Encerre a programação ao vivo antes de excluí-la");
      }
      await repository.deleteProgram(id);
      await broadcast(program, null);
    },

    async listViewers(auth, id) {
      const { liturgyDepartment } = await loadAccess();
      assertCanManageLiturgy(auth, liturgyDepartment);
      const program = await findProgramOrThrow(id);
      const viewerIds = new Set(program.viewers.map((viewer) => viewer.credentialId));
      const rows = await repository.listViewerCandidates();
      return rows
        .filter(
          (row) => !canManageLiturgy({ ...row, departmentIds: row.departments.map((d) => d.id) }, liturgyDepartment),
        )
        .map((row) => ({
          ...row,
          isViewer: viewerIds.has(row.id),
          managesByDepartment: false,
        }));
    },

    async setViewerAccess(auth, id, credentialId, { canView }) {
      await assertManage(auth);
      const program = await findProgramOrThrow(id);
      assertProgramEditable(program);
      const target = await repository.findActiveCredential(credentialId);
      if (!target) {
        throw AppError.notFound("Credencial não encontrada");
      }
      if (canView) {
        await repository.addViewer(program.id, credentialId);
      } else {
        await repository.removeViewer(program.id, credentialId);
      }
      await broadcast(program, await findProgramOrThrow(program.id));
      if (viewerIdsOf(program).includes(credentialId) !== Boolean(canView)) {
        await notifyViewerAccess(program, credentialId, { canView, changedBy: auth.id });
      }
      return { ...target, isViewer: Boolean(canView) };
    },

    async createBlock(auth, id, data) {
      await assertManage(auth);
      const program = await findProgramOrThrow(id);
      assertProgramEditable(program);
      const updated = await repository.createBlock(program.id, {
        title: data.title,
        durationSeconds: data.durationSeconds,
        responsible: cleanOptionalText(data.responsible) ?? null,
        notes: cleanOptionalText(data.notes) ?? null,
      });
      return commit(program, updated);
    },

    async updateBlock(auth, id, blockId, data) {
      await assertManage(auth);
      const program = await findProgramOrThrow(id);
      assertProgramEditable(program);

      const block = await repository.findBlockById(blockId);
      if (!block || block.liturgyId !== program.id) {
        throw AppError.notFound("Bloco não encontrado nesta programação");
      }

      const patch = {};
      if (data.title !== undefined) patch.title = data.title;
      if (data.durationSeconds !== undefined) {
        patch.durationSeconds = data.durationSeconds;
        if (Number.isFinite(block.elapsedSeconds)) {
          patch.varianceSeconds = block.elapsedSeconds - data.durationSeconds;
        }
      }
      if (data.responsible !== undefined) patch.responsible = cleanOptionalText(data.responsible);
      if (data.notes !== undefined) patch.notes = cleanOptionalText(data.notes);

      const updated = await repository.updateBlock(program.id, blockId, patch);
      return commit(program, updated);
    },

    async deleteBlock(auth, id, blockId) {
      await assertManage(auth);
      const program = await findProgramOrThrow(id);
      assertProgramEditable(program);

      const block = await repository.findBlockById(blockId);
      if (!block || block.liturgyId !== program.id) {
        throw AppError.notFound("Bloco não encontrado nesta programação");
      }

      const removedIndex = program.blocks.findIndex((b) => b.id === blockId);
      let updated = await repository.deleteBlock(program.id, blockId);

      if (program.activeBlockId === blockId) {
        const fallback = updated.blocks[removedIndex] ?? updated.blocks[removedIndex - 1] ?? null;
        updated = await repository.updateProgram(program.id, {
          timerStatus: fallback ? "PAUSED" : "IDLE",
          activeBlockId: fallback ? fallback.id : null,
          blockStartedAt: null,
          blockElapsedSeconds: 0,
          autoAdvance: false,
          lastTransition: null,
          controlRevision: { increment: 1 },
        });
      }

      return commit(program, updated);
    },

    async reorderBlocks(auth, id, { blockIds }) {
      await assertManage(auth);
      const program = await findProgramOrThrow(id);
      assertProgramEditable(program);

      const existingIds = new Set(program.blocks.map((b) => b.id));
      const uniqueInput = new Set(blockIds);
      if (uniqueInput.size !== existingIds.size || blockIds.some((blockId) => !existingIds.has(blockId))) {
        throw AppError.badRequest("A lista de blocos deve conter todos os blocos atuais da programação");
      }

      assertKeepsPastBlocks(program, blockIds);

      const updated = await repository.reorderBlocks(program.id, blockIds, {
        expectedRevision: program.controlRevision ?? 0,
      });
      if (!updated) throw controlledByOtherConflict();
      return commit(program, updated);
    },

    async controlTimer(auth, id, command) {
      await assertManage(auth);
      return runTimerCommand(await findProgramOrThrow(id), command);
    },

    async resumeAutoAdvances() {
      const programs = await repository.listAutoAdvancing();
      programs.forEach(scheduleAutoAdvance);
      return programs.length;
    },

    async listHistory(auth, id) {
      await assertManage(auth);
      const program = await findProgramOrThrow(id);
      const runs = await repository.listRuns(program.id);
      const nowDate = now();
      return {
        canManage: true,
        program: present(program, nowDate),
        items: runs.map(toRun),
        serverNow: nowDate.toISOString(),
      };
    },

    async copyRun(auth, id, runId) {
      await assertManage(auth);
      const program = await findProgramOrThrow(id);
      if (programStatusOf(program) === PROGRAM_STATUS.LIVE) {
        throw AppError.conflict("Encerre a programação ao vivo antes de copiar um planejamento");
      }
      assertProgramEditable(program);
      const run = await repository.findRun(program.id, runId);
      if (!run) {
        throw AppError.notFound("Programação não encontrada no histórico");
      }
      const updated = await repository.replaceBlocks(program.id, run.blocks.map(plannedBlockOf), {
        expectedRevision: program.controlRevision ?? 0,
      });
      if (!updated) throw controlledByOtherConflict();
      return commit(program, updated);
    },

    async copyBlocks(auth, id, { sourceProgramId, sourceRunId, blockIds, mode = "APPEND" }) {
      await assertManage(auth);
      const target = await findProgramOrThrow(id);
      assertProgramEditable(target);
      if (mode === "REPLACE" && programStatusOf(target) === PROGRAM_STATUS.LIVE) {
        throw AppError.conflict("Encerre a programação ao vivo antes de substituir os blocos");
      }

      const source = sourceProgramId === target.id ? target : await findProgramOrThrow(sourceProgramId);
      let sourceBlocks = source.blocks;
      if (sourceRunId) {
        const run = await repository.findRun(source.id, sourceRunId);
        if (!run) {
          throw AppError.notFound("Programação não encontrada no histórico");
        }
        sourceBlocks = run.blocks;
      }

      let selected = sourceBlocks;
      if (blockIds) {
        const byId = new Map(sourceBlocks.map((block) => [block.id, block]));
        const seen = new Set();
        selected = [];
        for (const blockId of blockIds) {
          if (seen.has(blockId)) continue;
          const found = byId.get(blockId);
          if (!found) {
            throw AppError.notFound("Bloco não encontrado na programação de origem");
          }
          seen.add(blockId);
          selected.push(found);
        }
      }

      if (selected.length === 0) {
        throw AppError.badRequest("A programação de origem não possui blocos para copiar");
      }

      const payload = selected.map(plannedBlockOf);
      const expectedRevision = target.controlRevision ?? 0;
      const updated =
        mode === "REPLACE"
          ? await repository.replaceBlocks(target.id, payload, { expectedRevision })
          : await repository.appendBlocks(target.id, payload, { expectedRevision });
      if (!updated) throw controlledByOtherConflict();
      return commit(target, updated);
    },

    async purgeEndedPrograms() {
      const nowDate = now();
      const candidates = await repository.listEndedPrograms(new Date(nowDate.getTime() - PROGRAM_EXPIRY_AFTER_END_MS));
      let deleted = 0;

      for (const program of candidates) {
        if (programExpiresAtOf(program) > nowDate) continue;
        const wasDeleted = await repository.deleteEndedProgram(program.id, {
          expectedRevision: program.controlRevision ?? 0,
        });
        if (!wasDeleted) continue;
        await broadcast(program, null);
        deleted += 1;
      }

      return deleted;
    },

    async sendNotice(auth, id, { text }) {
      await assertManage(auth);
      const program = await findProgramOrThrow(id);
      const updated = await repository.updateProgram(program.id, { noticeText: text, noticeSentAt: now() });
      return commit(program, updated);
    },

    async clearNotice(auth, id) {
      await assertManage(auth);
      const program = await findProgramOrThrow(id);
      const updated = await repository.updateProgram(program.id, { noticeText: null, noticeSentAt: null });
      return commit(program, updated);
    },

    async refreshScreenFeeds() {
      const nowDate = now();
      const screens = await repository.listScreensWithPrograms(relevantSince(nowDate));
      let changed = 0;

      for (const screen of screens) {
        const currentId = currentProgramOf(screen.liturgies, nowDate)?.id ?? null;
        const knownId = lastProgramByScreen.has(screen.id) ? lastProgramByScreen.get(screen.id) : undefined;
        lastProgramByScreen.set(screen.id, currentId);
        if (knownId === currentId || countDisplays(screenChannel(screen.id)) === 0) continue;
        publish(screenChannel(screen.id), "update", toScreenFeed(screen, nowDate));
        changed += 1;
      }

      return changed;
    },
  };
}

export const liturgyService = createLiturgyService();
