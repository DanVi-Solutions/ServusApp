import { AppError } from "../../shared/errors/AppError.js";
import { formatMoment } from "../../shared/time/formatting.js";

export const SCHEDULE_BLOCK_MINUTES = 100;

const SCHEDULE_BLOCK_MS = SCHEDULE_BLOCK_MINUTES * 60 * 1000;

const SCHEDULE_BLOCK_LABEL = `${Math.floor(SCHEDULE_BLOCK_MINUTES / 60)}h${String(SCHEDULE_BLOCK_MINUTES % 60).padStart(2, "0")}`;

export const overlaps = (a, b) => Math.abs(a.getTime() - b.getTime()) < SCHEDULE_BLOCK_MS;

export const blockAround = (scheduleAt) => ({
  after: new Date(scheduleAt.getTime() - SCHEDULE_BLOCK_MS),
  before: new Date(scheduleAt.getTime() + SCHEDULE_BLOCK_MS),
});

export function assertFreeAt(overlappingSchedule, subject) {
  if (!overlappingSchedule) return;
  const { name, department, scheduleAt } = overlappingSchedule;
  throw AppError.conflict(
    `${subject} já tem a escala "${name}" (${department.name}), ${formatMoment(scheduleAt)}. ` +
      `As escalas de uma mesma pessoa precisam começar com pelo menos ${SCHEDULE_BLOCK_LABEL} de diferença`,
  );
}
