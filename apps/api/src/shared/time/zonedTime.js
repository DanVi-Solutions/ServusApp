import { env } from "../../config/env.js";

export const WEEKDAYS = [
  "SUNDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
];

const NOON = 12;
const EVENING = 18;

export const toZoned = (date) =>
  Temporal.Instant.fromEpochMilliseconds(date.getTime()).toZonedDateTimeISO(
    env.APP_TIME_ZONE,
  );

const weekdayOfZoned = (zoned) => WEEKDAYS[zoned.dayOfWeek % 7];

export const localDateOf = (date) => toZoned(date).toPlainDate().toString();

export function weekdayAndPeriodOf(date) {
  const zoned = toZoned(date);
  const period =
    zoned.hour < NOON
      ? "morning"
      : zoned.hour < EVENING
        ? "afternoon"
        : "night";
  return { weekday: weekdayOfZoned(zoned), period };
}

export function endOfLocalDayExclusive(dateIso) {
  const nextDay = Temporal.PlainDate.from(dateIso).add({ days: 1 });
  return new Date(
    nextDay.toZonedDateTime({ timeZone: env.APP_TIME_ZONE }).epochMilliseconds,
  );
}

export function defaultEndTimeOf(startTime, durationMinutes = 100) {
  const [hours, minutes] = String(startTime ?? "00:00")
    .split(":")
    .map(Number);
  const total = Math.min(
    23 * 60 + 59,
    (hours || 0) * 60 + (minutes || 0) + durationMinutes,
  );
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function occurrencesInMonth(yearMonth, weekday, slots) {
  const month = Temporal.PlainYearMonth.from(yearMonth);
  const occurrences = [];

  for (let day = 1; day <= month.daysInMonth; day++) {
    const date = month.toPlainDate({ day });
    if (WEEKDAYS[date.dayOfWeek % 7] !== weekday) continue;

    for (const slot of slots) {
      const startTime = typeof slot === "string" ? slot : slot.startTime;
      const endTime =
        typeof slot === "string" ? defaultEndTimeOf(slot) : slot.endTime;
      const startZoned = date.toZonedDateTime({
        timeZone: env.APP_TIME_ZONE,
        plainTime: Temporal.PlainTime.from(startTime),
      });
      const endZoned = date.toZonedDateTime({
        timeZone: env.APP_TIME_ZONE,
        plainTime: Temporal.PlainTime.from(endTime),
      });
      occurrences.push({
        scheduleAt: new Date(startZoned.epochMilliseconds),
        endsAt: new Date(endZoned.epochMilliseconds),
      });
    }
  }
  return occurrences;
}

export const localTimeOf = (date) =>
  toZoned(date).toPlainTime().toString({ smallestUnit: "minute" });
