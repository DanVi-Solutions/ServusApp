export const SCREEN_RELEASE_AFTER_FINISH_MS = 30 * 60 * 1000;
export const PROGRAM_EXPIRY_AFTER_END_MS = 24 * 60 * 60 * 1000;
export const MAX_SCREEN_LEAD_MINUTES = 720;
const ONE_MINUTE_MS = 60 * 1000;

export const PROGRAM_STATUS = Object.freeze({
  RESERVED: "RESERVED",
  LIVE: "LIVE",
  FINISHED: "FINISHED",
});

export const SCREEN_STATUS = Object.freeze({
  FREE: "FREE",
  IN_USE: "IN_USE",
});

const HOLDING_PRIORITY = { LIVE: 0, FINISHED: 1, RESERVED: 2 };

export const programNameOf = (liturgy) => liturgy.agendaEvent?.name ?? liturgy.name;
export const programStartOf = (liturgy) => new Date(liturgy.agendaEvent?.startsAt ?? liturgy.startsAt);
export const programEndOf = (liturgy) => new Date(liturgy.agendaEvent?.endsAt ?? liturgy.endsAt);

const finishedWithinPlan = (liturgy) =>
  Boolean(liturgy.finishedAt) && new Date(liturgy.finishedAt) < programEndOf(liturgy);

export function programStatusOf(liturgy) {
  if (liturgy.timerStatus === "RUNNING" || liturgy.timerStatus === "PAUSED") return PROGRAM_STATUS.LIVE;
  if (liturgy.timerStatus === "FINISHED" && !finishedWithinPlan(liturgy)) return PROGRAM_STATUS.FINISHED;
  return PROGRAM_STATUS.RESERVED;
}

export function isProgramEnded(liturgy, nowDate) {
  const status = programStatusOf(liturgy);
  if (status === PROGRAM_STATUS.LIVE) return false;
  return status === PROGRAM_STATUS.FINISHED || programEndOf(liturgy) <= nowDate;
}

export function screenReleaseAtOf(liturgy) {
  if (!liturgy.finishedAt) return null;
  if (finishedWithinPlan(liturgy)) return programEndOf(liturgy);
  return new Date(new Date(liturgy.finishedAt).getTime() + SCREEN_RELEASE_AFTER_FINISH_MS);
}

export function programExpiresAtOf(liturgy) {
  const plannedEnd = programEndOf(liturgy).getTime();
  const finishedAt = liturgy.finishedAt ? new Date(liturgy.finishedAt).getTime() : plannedEnd;
  return new Date(Math.max(plannedEnd, finishedAt) + PROGRAM_EXPIRY_AFTER_END_MS);
}

export const isBeforePlannedEnd = (liturgy, nowDate) => nowDate < programEndOf(liturgy);

export function reservationOf(liturgy, nowDate) {
  const from = new Date(programStartOf(liturgy).getTime() - (liturgy.screenLeadMinutes ?? 0) * ONE_MINUTE_MS);
  const status = programStatusOf(liturgy);
  if (status === PROGRAM_STATUS.FINISHED) {
    return { from, until: screenReleaseAtOf(liturgy) ?? programEndOf(liturgy) };
  }
  const end = programEndOf(liturgy);
  if (status === PROGRAM_STATUS.LIVE && nowDate > end) {
    return { from, until: nowDate };
  }
  return { from, until: end };
}

export const reservationsOverlap = (a, b) => a.from < b.until && b.from < a.until;

export function claimedWindowOf(liturgy, nowDate) {
  const reservation = reservationOf(liturgy, nowDate);
  if (programStatusOf(liturgy) !== PROGRAM_STATUS.LIVE) {
    const { from, until } = reservation;
    return { from: from < nowDate && nowDate < until ? nowDate : from, until };
  }
  const until = new Date(Math.max(reservation.until.getTime(), nowDate.getTime() + ONE_MINUTE_MS));
  return { from: nowDate, until };
}

export function isHoldingScreen(liturgy, nowDate) {
  if (!liturgy?.returnScreenId) return false;
  if (programStatusOf(liturgy) === PROGRAM_STATUS.LIVE) return true;
  const { from, until } = reservationOf(liturgy, nowDate);
  return from <= nowDate && nowDate < until;
}

export function currentProgramOf(programs = [], nowDate) {
  const holders = programs.filter((program) => isHoldingScreen(program, nowDate));
  holders.sort(
    (a, b) =>
      HOLDING_PRIORITY[programStatusOf(a)] - HOLDING_PRIORITY[programStatusOf(b)] ||
      reservationOf(a, nowDate).from - reservationOf(b, nowDate).from,
  );
  return holders[0] ?? null;
}

export function computeRunningElapsed(liturgy, nowDate) {
  const base = liturgy.blockElapsedSeconds ?? 0;
  if (liturgy.timerStatus !== "RUNNING" || !liturgy.blockStartedAt) {
    return base;
  }
  const diffSeconds = Math.max(0, Math.floor((nowDate.getTime() - new Date(liturgy.blockStartedAt).getTime()) / 1000));
  return base + diffSeconds;
}

export function hasNextBlock(liturgy) {
  const activeIndex = liturgy.blocks.findIndex((block) => block.id === liturgy.activeBlockId);
  return activeIndex >= 0 && activeIndex < liturgy.blocks.length - 1;
}

export function autoAdvanceDueAtOf(liturgy) {
  if (!liturgy.autoAdvance || liturgy.timerStatus !== "RUNNING" || !liturgy.blockStartedAt) return null;
  const activeBlock = liturgy.blocks.find((block) => block.id === liturgy.activeBlockId);
  if (!activeBlock) return null;
  const secondsLeftAtStart = activeBlock.durationSeconds - (liturgy.blockElapsedSeconds ?? 0);
  return new Date(new Date(liturgy.blockStartedAt).getTime() + secondsLeftAtStart * 1000);
}

function noticeOf(liturgy) {
  if (!liturgy.noticeText) return null;
  return { text: liturgy.noticeText, sentAt: liturgy.noticeSentAt };
}

function timerStateOf(liturgy) {
  return {
    timerStatus: liturgy.timerStatus,
    activeBlockId: liturgy.activeBlockId,
    blockStartedAt: liturgy.blockStartedAt,
    blockElapsedSeconds: liturgy.blockElapsedSeconds,
    finishedAt: liturgy.finishedAt,
    screenReleaseAt: screenReleaseAtOf(liturgy),
    displayFocus: liturgy.displayFocus,
  };
}

export function toProgram(liturgy, nowDate, { connectedDisplays = 0 } = {}) {
  const screen = liturgy.returnScreenId ? liturgy.returnScreen : null;
  return {
    id: liturgy.id,
    name: programNameOf(liturgy),
    startsAt: programStartOf(liturgy),
    endsAt: programEndOf(liturgy),
    agendaEventId: liturgy.agendaEventId,
    isStandalone: !liturgy.agendaEventId,
    status: programStatusOf(liturgy),
    ...timerStateOf(liturgy),
    autoAdvance: Boolean(liturgy.autoAdvance),
    controlRevision: liturgy.controlRevision ?? 0,
    hasTransitionSnapshot: Boolean(liturgy.lastTransition),
    notice: noticeOf(liturgy),
    screenLeadMinutes: liturgy.screenLeadMinutes ?? 0,
    returnScreen: screen
      ? {
          id: screen.id,
          name: screen.name,
          inUse: isHoldingScreen(liturgy, nowDate),
          connectedDisplays,
          reservation: reservationOf(liturgy, nowDate),
        }
      : null,
    viewerCount: liturgy.viewers?.length ?? 0,
    runCount: liturgy._count?.runs ?? 0,
    expiresAt: programExpiresAtOf(liturgy),
    blocks: liturgy.blocks,
    createdAt: liturgy.createdAt,
    updatedAt: liturgy.updatedAt,
  };
}

export function toViewerProgram(program) {
  return {
    ...program,
    notice: null,
    autoAdvance: false,
    displayFocus: "TIMER",
    blocks: program.blocks.map((block) => ({ ...block, varianceSeconds: null })),
  };
}

export const viewerIdsOf = (liturgy) => (liturgy?.viewers ?? []).map((viewer) => viewer.credentialId);

export function toRun(run) {
  return {
    id: run.id,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    plannedSeconds: run.blocks.reduce((sum, block) => sum + block.durationSeconds, 0),
    varianceSeconds: run.blocks.reduce((sum, block) => sum + (block.varianceSeconds ?? 0), 0),
    blocks: run.blocks,
  };
}

export function toScreenFeed(screen, nowDate) {
  const liturgy = currentProgramOf(screen.liturgies, nowDate);
  const next = toScreenReservations(screen, nowDate).find(
    (reservation) => !reservation.inUse && reservation.programId !== liturgy?.id,
  );
  return {
    screen: { name: screen.name },
    program: liturgy
      ? {
          name: programNameOf(liturgy),
          startsAt: programStartOf(liturgy),
          endsAt: programEndOf(liturgy),
          status: programStatusOf(liturgy),
          ...timerStateOf(liturgy),
          notice: noticeOf(liturgy),
          blocks: liturgy.blocks.map(({ id, title, durationSeconds }) => ({ id, title, durationSeconds })),
        }
      : null,
    nextReservation: next ? { name: next.name, startsAt: next.startsAt, endsAt: next.endsAt, from: next.from } : null,
    serverNow: nowDate.toISOString(),
  };
}

export function toScreenReservations(screen, nowDate) {
  return (screen.liturgies ?? [])
    .map((liturgy) => ({ liturgy, reservation: reservationOf(liturgy, nowDate) }))
    .filter(({ reservation }) => reservation.until > nowDate && reservation.from < reservation.until)
    .sort((a, b) => a.reservation.from - b.reservation.from)
    .map(({ liturgy, reservation }) => ({
      programId: liturgy.id,
      name: programNameOf(liturgy),
      status: programStatusOf(liturgy),
      startsAt: programStartOf(liturgy),
      endsAt: programEndOf(liturgy),
      leadMinutes: liturgy.screenLeadMinutes ?? 0,
      from: reservation.from,
      until: reservation.until,
      inUse: isHoldingScreen(liturgy, nowDate),
    }));
}

export function toScreenSummary(screen, nowDate) {
  const current = currentProgramOf(screen.liturgies, nowDate);
  return {
    id: screen.id,
    name: screen.name,
    token: screen.token,
    status: current ? SCREEN_STATUS.IN_USE : SCREEN_STATUS.FREE,
    isLive: Boolean(current && programStatusOf(current) === PROGRAM_STATUS.LIVE),
    program: current ? { id: current.id, name: programNameOf(current) } : null,
    reservations: toScreenReservations(screen, nowDate),
    createdAt: screen.createdAt,
    updatedAt: screen.updatedAt,
  };
}
