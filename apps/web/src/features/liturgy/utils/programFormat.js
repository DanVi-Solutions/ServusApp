import {
  APP_TIME_ZONE,
  extractDateAndTimeInZone,
  formatScheduleDateDisplay,
  formatWeekdayShortTitle,
} from "@/features/schedules/utils/scheduleDates";

export const DEFAULT_SCREEN_LEAD_MINUTES = 60;
export const MAX_SCREEN_LEAD_MINUTES = 720;

const ONE_MINUTE_MS = 60 * 1000;

export const PROGRAM_STATUS_LABELS = Object.freeze({
  LIVE: "Ao vivo",
  FINISHED: "Encerrado",
});

export function programTagOf({ status, endsAt }, nowMs) {
  if (status === "LIVE") return "LIVE";
  return status === "FINISHED" || Date.parse(endsAt) <= nowMs
    ? "FINISHED"
    : null;
}

export function describeStart(startsAt) {
  const { dateIso, time } = extractDateAndTimeInZone(startsAt, APP_TIME_ZONE);
  const display = formatScheduleDateDisplay(dateIso);
  return {
    dateIso,
    time,
    display,
    label: `${display.fullDateLabel} · ${time}`,
  };
}

export function formatShortDayMonth(display) {
  return `${display.day} de ${display.monthShort.toLowerCase()}`;
}

export function formatShortDate(display) {
  return `${formatWeekdayShortTitle(display.weekdayFull)}, ${formatShortDayMonth(display)}`;
}

export function describePeriod(startsAt, endsAt) {
  const start = describeStart(startsAt);
  if (!endsAt) return start.label;
  const end = describeStart(endsAt);
  if (end.dateIso === start.dateIso) {
    return `${start.display.fullDateLabel} · ${start.time} às ${end.time}`;
  }
  return `${formatShortDate(start.display)}, ${start.time} até ${formatShortDate(end.display)}, ${end.time}`;
}

export function formatTimeOfDay(value) {
  return extractDateAndTimeInZone(value, APP_TIME_ZONE).time;
}

export function describeMoment(value, referenceValue) {
  const moment = describeStart(value);
  const isSameDay =
    moment.dateIso ===
    extractDateAndTimeInZone(referenceValue, APP_TIME_ZONE).dateIso;
  if (isSameDay) return `às ${moment.time}`;
  return `em ${formatShortDayMonth(moment.display)} às ${moment.time}`;
}

export const programHref = (id) =>
  `/liturgy?programacao=${encodeURIComponent(id)}`;

export const programHistoryHref = (id) => `${programHref(id)}&historico=1`;

export function splitDuration(totalSeconds) {
  const safe = Math.max(0, Math.round(Number(totalSeconds) || 0));
  return { minutes: Math.floor(safe / 60), seconds: safe % 60 };
}

export function joinDuration(minutes, seconds) {
  return (Number(minutes) || 0) * 60 + (Number(seconds) || 0);
}

export function reservationWindowOf({ startsAt, endsAt, leadMinutes = 0 }) {
  const startMs = new Date(startsAt).getTime();
  const endMs = new Date(endsAt).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null;
  return {
    from: startMs - (Number(leadMinutes) || 0) * ONE_MINUTE_MS,
    until: endMs,
  };
}

export function liveWindowOf(endsAt, nowMs) {
  const endMs = new Date(endsAt).getTime();
  return {
    from: nowMs,
    until: Math.max(Number.isFinite(endMs) ? endMs : 0, nowMs + ONE_MINUTE_MS),
  };
}

function heldUntilOf(reservation) {
  const until = new Date(reservation.until).getTime();
  if (reservation.status !== "LIVE") return until;
  return Math.max(until, Date.now() + ONE_MINUTE_MS);
}

export function findScreenConflict(screen, wanted, programId = null) {
  if (!wanted) return null;
  return (
    (screen.reservations ?? []).find((reservation) => {
      if (programId && reservation.programId === programId) return false;
      const from = new Date(reservation.from).getTime();
      return from < wanted.until && wanted.from < heldUntilOf(reservation);
    }) ?? null
  );
}
