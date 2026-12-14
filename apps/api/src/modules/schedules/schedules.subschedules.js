import {
  endOfLocalDayExclusive,
  localDateOf,
  toZoned,
} from "../../shared/time/zonedTime.js";

export function subScheduleOutsideParentReason(parent, scheduleAt) {
  const startDate = localDateOf(parent.scheduleAt);
  const endDate = localDateOf(parent.endsAt);
  const subDate = localDateOf(scheduleAt);

  if (subDate < startDate || subDate > endDate) return "OUTSIDE_DAYS";
  if (subDate === startDate && scheduleAt < parent.scheduleAt)
    return "BEFORE_START";
  if (subDate === endDate && scheduleAt >= parent.endsAt) return "AFTER_END";
  return null;
}

export const fitsParentPeriod = (parent, scheduleAt) =>
  subScheduleOutsideParentReason(parent, scheduleAt) === null;

export function shiftLocalDays(date, days) {
  if (days === 0) return date;
  return new Date(toZoned(date).add({ days }).epochMilliseconds);
}

export function computeDaySubScheduleEndUpdates(
  parent,
  allSubSchedules,
  dayIso,
) {
  const endDate = localDateOf(parent.endsAt);
  const dayEnd =
    dayIso === endDate ? parent.endsAt : endOfLocalDayExclusive(dayIso);
  const daySubs = allSubSchedules
    .filter((sub) => localDateOf(sub.scheduleAt) === dayIso)
    .sort((a, b) => a.scheduleAt.getTime() - b.scheduleAt.getTime());

  const updates = [];
  for (let i = 0; i < daySubs.length; i += 1) {
    const nextEndsAt =
      i < daySubs.length - 1 ? daySubs[i + 1].scheduleAt : dayEnd;
    if (
      !daySubs[i].endsAt ||
      daySubs[i].endsAt.getTime() !== nextEndsAt.getTime()
    ) {
      updates.push({ id: daySubs[i].id, endsAt: nextEndsAt });
    }
  }
  return updates;
}

export function computeAllSubScheduleEndUpdates(parent, allSubSchedules) {
  const days = [
    ...new Set(allSubSchedules.map((sub) => localDateOf(sub.scheduleAt))),
  ];
  return days.flatMap((dayIso) =>
    computeDaySubScheduleEndUpdates(parent, allSubSchedules, dayIso),
  );
}
