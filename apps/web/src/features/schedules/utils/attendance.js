import { APP_TIME_ZONE } from "@/features/schedules/utils/scheduleDates";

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

const attendanceDeadlineMsOf = (scheduleAt, checkIn) =>
  Date.parse(checkIn?.closesAt ?? scheduleAt);

export function attendancePhaseOf({ assignment, scheduleAt, checkIn, nowMs }) {
  if (assignment.checkedInAt) return ATTENDANCE_PHASE.CHECKED_IN;
  if (assignment.changeStatus === "REQUESTED") {
    return ATTENDANCE_PHASE.SUBSTITUTION_REQUESTED;
  }
  if (assignment.changeStatus === "DECLINED") {
    return nowMs < Date.parse(scheduleAt)
      ? ATTENDANCE_PHASE.DECLINED
      : ATTENDANCE_PHASE.CONFIRMATION_MISSED;
  }
  if (!assignment.confirmedAt) {
    return nowMs <= attendanceDeadlineMsOf(scheduleAt, checkIn)
      ? ATTENDANCE_PHASE.NEEDS_CONFIRMATION
      : ATTENDANCE_PHASE.CONFIRMATION_MISSED;
  }
  if (!checkIn || nowMs < Date.parse(checkIn.opensAt)) {
    return ATTENDANCE_PHASE.WAITING_CHECK_IN;
  }
  if (nowMs <= Date.parse(checkIn.closesAt)) {
    return ATTENDANCE_PHASE.CHECK_IN_OPEN;
  }
  return ATTENDANCE_PHASE.CHECK_IN_CLOSED;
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
