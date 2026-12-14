import { localDateOf, toZoned } from "../../shared/time/zonedTime.js";
import { checkInWindowOf } from "../schedules/schedules.attendance.js";
import { reportsRepository } from "./reports.repository.js";

export const SNAPSHOT_RETENTION_MONTHS = 12;

function isScheduleFilled(schedule, activeCount) {
  if (schedule.selfSignup && schedule.volunteersNeeded > 0) {
    return activeCount >= schedule.volunteersNeeded;
  }
  return activeCount > 0;
}

export function computeMonthSnapshotMetrics(
  schedules,
  { activeMembersCount = 0, now = new Date() } = {},
) {
  let schedulesCount = 0;
  let publishedSchedules = 0;
  let filledSchedules = 0;
  let totalAssignments = 0;
  let confirmedAssignments = 0;
  let checkedInAssignments = 0;
  let declinedAssignments = 0;
  let pendingChanges = 0;
  let noShowAssignments = 0;

  for (const schedule of schedules) {
    schedulesCount += 1;
    if (schedule.published) publishedSchedules += 1;

    const assignments = schedule.credentials ?? [];
    const active = assignments.filter((a) => a.changeStatus !== "DECLINED");
    if (schedule.published && isScheduleFilled(schedule, active.length)) {
      filledSchedules += 1;
    }

    for (const assignment of assignments) {
      if (assignment.changeStatus === "DECLINED") declinedAssignments += 1;
      if (assignment.changeStatus === "REQUESTED") pendingChanges += 1;
    }

    if (!schedule.published) continue;

    const scheduleAt =
      schedule.scheduleAt instanceof Date
        ? schedule.scheduleAt
        : new Date(schedule.scheduleAt);
    const endsAt =
      schedule.endsAt instanceof Date || !schedule.endsAt
        ? schedule.endsAt
        : new Date(schedule.endsAt);
    const checkInClosed = now > checkInWindowOf(scheduleAt, endsAt).closesAt;

    for (const assignment of active) {
      totalAssignments += 1;
      if (assignment.confirmedAt) confirmedAssignments += 1;
      if (assignment.checkedInAt) checkedInAssignments += 1;
      if (checkInClosed && assignment.confirmedAt && !assignment.checkedInAt) {
        noShowAssignments += 1;
      }
    }
  }

  return {
    schedulesCount,
    publishedSchedules,
    filledSchedules,
    totalAssignments,
    confirmedAssignments,
    checkedInAssignments,
    declinedAssignments,
    pendingChanges,
    noShowAssignments,
    activeMembersCount,
  };
}

export async function captureSnapshotsBefore(
  cutoffDate,
  { repository = reportsRepository, now = () => new Date() } = {},
) {
  const schedules = await repository.listSchedulesBefore(cutoffDate);
  if (schedules.length === 0) return 0;

  const grouped = new Map();
  const departmentIds = new Set();

  for (const schedule of schedules) {
    const scheduleAt =
      schedule.scheduleAt instanceof Date
        ? schedule.scheduleAt
        : new Date(schedule.scheduleAt);
    const yearMonth = localDateOf(scheduleAt).slice(0, 7);
    const key = `${schedule.departmentId}|${yearMonth}`;
    departmentIds.add(schedule.departmentId);
    if (!grouped.has(key)) {
      grouped.set(key, {
        departmentId: schedule.departmentId,
        yearMonth,
        schedules: [],
      });
    }
    grouped.get(key).schedules.push(schedule);
  }

  const activeByDept = await repository.countActiveMembersByDepartment([
    ...departmentIds,
  ]);
  const currentNow = now();

  await Promise.all(
    [...grouped.values()].map(
      ({ departmentId, yearMonth, schedules: monthSchedules }) => {
        const metrics = computeMonthSnapshotMetrics(monthSchedules, {
          activeMembersCount: activeByDept.get(departmentId) ?? 0,
          now: currentNow,
        });
        return repository.upsertMonthlySnapshot({
          departmentId,
          yearMonth,
          ...metrics,
        });
      },
    ),
  );

  return grouped.size;
}

export function oldestKeptSnapshotMonth(currentNow = new Date()) {
  return toZoned(currentNow)
    .toPlainDate()
    .toPlainYearMonth()
    .subtract({ months: SNAPSHOT_RETENTION_MONTHS - 1 })
    .toString();
}

export async function pruneOldSnapshots({
  repository = reportsRepository,
  now = () => new Date(),
} = {}) {
  return repository.deleteSnapshotsBefore(oldestKeptSnapshotMonth(now()));
}
