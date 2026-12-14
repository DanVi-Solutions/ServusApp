import { AppError } from "../../shared/errors/AppError.js";
import { formatMoment } from "../../shared/time/formatting.js";
import { localDateOf, localTimeOf } from "../../shared/time/zonedTime.js";

export const SCHEDULE_BLOCK_MINUTES = 100;
export const DEFAULT_SCHEDULE_DURATION_MINUTES = SCHEDULE_BLOCK_MINUTES;

const DEFAULT_DURATION_MS = DEFAULT_SCHEDULE_DURATION_MINUTES * 60 * 1000;

export const defaultEndsAt = (scheduleAt) =>
  new Date(
    (scheduleAt instanceof Date ? scheduleAt : new Date(scheduleAt)).getTime() +
      DEFAULT_DURATION_MS,
  );

export function intervalOf(item) {
  if (item instanceof Date) {
    return { start: item.getTime(), end: defaultEndsAt(item).getTime() };
  }
  if (typeof item?.start === "number" && typeof item?.end === "number") {
    return { start: item.start, end: item.end };
  }
  const rawStart =
    item?.scheduleAt instanceof Date
      ? item.scheduleAt
      : new Date(item?.scheduleAt);
  const rawEnd = item?.endsAt
    ? item.endsAt instanceof Date
      ? item.endsAt
      : new Date(item.endsAt)
    : defaultEndsAt(rawStart);
  return { start: rawStart.getTime(), end: rawEnd.getTime() };
}

export function overlaps(a, b) {
  const first = intervalOf(a);
  const second = intervalOf(b);
  return first.start < second.end && second.start < first.end;
}

export function blockAround(target) {
  const { start, end } = intervalOf(target);
  return {
    after: new Date(start),
    before: new Date(end),
  };
}

function formatConflictRange(scheduleAt, endsAt) {
  const start = scheduleAt instanceof Date ? scheduleAt : new Date(scheduleAt);
  const end = endsAt
    ? endsAt instanceof Date
      ? endsAt
      : new Date(endsAt)
    : defaultEndsAt(start);
  if (localDateOf(start) === localDateOf(end)) {
    return `${formatMoment(start)} até ${localTimeOf(end)}`;
  }
  return `${formatMoment(start)} até ${formatMoment(end)}`;
}

export function assertFreeAt(overlappingSchedule, subject) {
  if (!overlappingSchedule) return;
  const { name, department, scheduleAt, endsAt } = overlappingSchedule;
  throw AppError.conflict(
    `${subject} já tem a escala "${name}" (${department.name}), ${formatConflictRange(scheduleAt, endsAt)}. ` +
      "Os horários das escalas de uma mesma pessoa não podem se sobrepor",
  );
}
