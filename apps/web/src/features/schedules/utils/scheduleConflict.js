import { extractDateAndTimeInZone } from "./scheduleDates";

export function describeScheduleConflict(conflict) {
  const { time } = extractDateAndTimeInZone(conflict.scheduleAt);
  const ministry = conflict.department?.name
    ? ` (${conflict.department.name})`
    : "";
  return `Já está na escala "${conflict.name}"${ministry} às ${time}`;
}
