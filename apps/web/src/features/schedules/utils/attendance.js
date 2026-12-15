import {
  APP_TIME_ZONE,
  buildIsoDateTimeInZone,
} from "@/features/schedules/utils/scheduleDates";

export const ATTENDANCE_PHASE = Object.freeze({
  SUBSTITUTION_REQUESTED: "substitution-requested",
  DECLINED: "declined",
  NEEDS_CONFIRMATION: "needs-confirmation",
  CONFIRMATION_MISSED: "confirmation-missed",
  WAITING_CHECK_IN: "waiting-check-in",
  CHECK_IN_OPEN: "check-in-open",
  CHECK_IN_CLOSED: "check-in-closed",
  CHECKED_IN: "checked-in",
});

const clock = new Intl.DateTimeFormat("pt-BR", {
  timeZone: APP_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

export const formatClock = (isoDate) => clock.format(new Date(isoDate));

const localDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const dayAndMonth = new Intl.DateTimeFormat("pt-BR", {
  timeZone: APP_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
});

export function formatDeadline(isoDate, nowMs) {
  const deadline = new Date(isoDate);
  const isToday = localDay.format(deadline) === localDay.format(nowMs);
  return isToday
    ? `as ${clock.format(deadline)}`
    : `${dayAndMonth.format(deadline)}, às ${clock.format(deadline)}`;
}

const CHECK_IN_OPENS_BEFORE_MS = 10 * 60 * 1000;

export const checkInOpensAtOf = (scheduleAt) =>
  new Date(Date.parse(scheduleAt) - CHECK_IN_OPENS_BEFORE_MS).toISOString();

const DAY_MS = 24 * 60 * 60 * 1000;

function endOfLocalDayMs(instantMs) {
  const nextDayIso = new Date(
    Date.parse(`${localDay.format(instantMs)}T00:00:00Z`) + DAY_MS,
  )
    .toISOString()
    .slice(0, 10);
  return Date.parse(buildIsoDateTimeInZone(nextDayIso, "00:00")) - 1;
}

function lastMomentMsOf(scheduleAt, endsAt) {
  const startMs = Date.parse(scheduleAt);
  const endMs = endsAt ? Date.parse(endsAt) : NaN;
  return endMs > startMs ? endMs - 1 : startMs;
}

const attendanceDeadlineMsOf = (scheduleAt, endsAt, checkIn) =>
  checkIn?.closesAt
    ? Date.parse(checkIn.closesAt)
    : endOfLocalDayMs(lastMomentMsOf(scheduleAt, endsAt));

export function attendancePhaseOf({
  assignment,
  scheduleAt,
  endsAt,
  checkIn,
  nowMs,
}) {
  if (assignment.checkedInAt) return ATTENDANCE_PHASE.CHECKED_IN;
  if (assignment.changeStatus === "REQUESTED") {
    return ATTENDANCE_PHASE.SUBSTITUTION_REQUESTED;
  }
  if (assignment.changeStatus === "DECLINED") {
    return nowMs < Date.parse(scheduleAt)
      ? ATTENDANCE_PHASE.DECLINED
      : ATTENDANCE_PHASE.CONFIRMATION_MISSED;
  }
  const deadlineMs = attendanceDeadlineMsOf(scheduleAt, endsAt, checkIn);
  if (!assignment.confirmedAt) {
    return nowMs <= deadlineMs
      ? ATTENDANCE_PHASE.NEEDS_CONFIRMATION
      : ATTENDANCE_PHASE.CONFIRMATION_MISSED;
  }
  if (nowMs > deadlineMs) return ATTENDANCE_PHASE.CHECK_IN_CLOSED;
  if (!checkIn || nowMs < Date.parse(checkIn.opensAt)) {
    return ATTENDANCE_PHASE.WAITING_CHECK_IN;
  }
  return ATTENDANCE_PHASE.CHECK_IN_OPEN;
}

const PENDING_PHASES = new Set([
  ATTENDANCE_PHASE.NEEDS_CONFIRMATION,
  ATTENDANCE_PHASE.WAITING_CHECK_IN,
  ATTENDANCE_PHASE.CHECK_IN_OPEN,
]);

export const isAttendancePending = (phase) => PENDING_PHASES.has(phase);

export function isAttendanceOver(phase) {
  return (
    phase === ATTENDANCE_PHASE.CHECK_IN_CLOSED ||
    phase === ATTENDANCE_PHASE.CONFIRMATION_MISSED
  );
}
