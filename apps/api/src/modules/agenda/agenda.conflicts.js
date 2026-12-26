import { localDateOf } from "../../shared/time/zonedTime.js";
import { overlaps } from "../schedules/schedules.overlap.js";
import { fitsParentPeriod } from "../schedules/schedules.subschedules.js";

export const stillOverlaps = ({ agendaSchedule, manualSchedule }) => overlaps(agendaSchedule, manualSchedule);

export function mergesIntoMultiDay(agendaSchedule, manualSchedule) {
  const agendaSpansSeveralDays = localDateOf(agendaSchedule.endsAt) > localDateOf(agendaSchedule.scheduleAt);
  return (
    agendaSpansSeveralDays &&
    (agendaSchedule.isMultiDay || manualSchedule.isMultiDay || manualSchedule.subSchedules.length > 0)
  );
}

export function subSchedulesOutsideAgenda({ agendaSchedule, manualSchedule }) {
  const fits = mergesIntoMultiDay(agendaSchedule, manualSchedule)
    ? (sub) => fitsParentPeriod(agendaSchedule, sub.scheduleAt)
    : (sub) => overlaps(agendaSchedule, sub);
  return manualSchedule.subSchedules.filter((sub) => !fits(sub));
}

export const canMergeConflict = (conflict) =>
  stillOverlaps(conflict) && subSchedulesOutsideAgenda(conflict).length === 0;
