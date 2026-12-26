import { env } from "../../config/env.js";
import {
  assertCanManageSchedulesOf,
  managedScheduleDepartmentIds,
} from "../../shared/auth/departmentAccess.js";
import {
  ROLES,
  hasDemandManagementRole,
  hasScheduleManagementRole,
  isAdmin,
  isAtLeast,
} from "../../shared/auth/roles.js";
import { AppError } from "../../shared/errors/AppError.js";
import {
  monthsOfWindow,
  scheduleWindow,
} from "../../shared/time/scheduleWindow.js";
import {
  localDateOf,
  toZoned,
  weekdayAndPeriodOf,
} from "../../shared/time/zonedTime.js";
import { checkInWindowOf } from "../schedules/schedules.attendance.js";
import { reportsRepository } from "./reports.repository.js";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * ONE_DAY_MS;
const ALERTS_LIMIT = 8;

const PERIOD_LABELS = Object.freeze({
  cycle: "Ciclo atual",
  current_month: "Mês atual",
  last_30_days: "Últimos 30 dias",
  last_90_days: "Últimos 90 dias",
  last_6_months: "Últimos 6 meses",
});

const SEVERITY_ORDER = Object.freeze({
  critical: 0,
  warning: 1,
  ok: 2,
});

const startOfLocalDay = (plainDate) =>
  new Date(
    plainDate.toZonedDateTime({ timeZone: env.APP_TIME_ZONE })
      .epochMilliseconds,
  );

const toDate = (value) => (value instanceof Date ? value : new Date(value));

const roundPercent = (numerator, denominator) =>
  denominator > 0 ? Math.round((numerator / denominator) * 100) : null;

function resolvePeriodRange(period, currentNow, win) {
  const today = toZoned(currentNow).toPlainDate();
  const tomorrowStart = startOfLocalDay(today.add({ days: 1 }));

  if (period === "current_month") {
    const firstOfMonth = today.toPlainYearMonth().toPlainDate({ day: 1 });
    const firstOfNextMonth = today
      .toPlainYearMonth()
      .add({ months: 1 })
      .toPlainDate({ day: 1 });
    return {
      id: period,
      label: PERIOD_LABELS[period],
      from: startOfLocalDay(firstOfMonth),
      to: startOfLocalDay(firstOfNextMonth),
    };
  }

  if (period === "last_30_days") {
    return {
      id: period,
      label: PERIOD_LABELS[period],
      from: startOfLocalDay(today.subtract({ days: 29 })),
      to: tomorrowStart,
    };
  }

  if (period === "last_90_days") {
    return {
      id: period,
      label: PERIOD_LABELS[period],
      from: startOfLocalDay(today.subtract({ days: 89 })),
      to: tomorrowStart,
    };
  }

  if (period === "last_6_months") {
    const startMonth = today
      .toPlainYearMonth()
      .subtract({ months: 5 })
      .toPlainDate({ day: 1 });
    return {
      id: period,
      label: PERIOD_LABELS[period],
      from: startOfLocalDay(startMonth),
      to: tomorrowStart,
    };
  }

  return {
    id: "cycle",
    label: PERIOD_LABELS.cycle,
    from: toDate(win.purgeBefore),
    to: toDate(win.editableUntil),
  };
}

function buildHistoryYearMonths(
  currentNow,
  historyMonths,
  period,
  win,
  liveSchedules,
) {
  const currentYm = toZoned(currentNow).toPlainDate().toPlainYearMonth();
  const monthsSet = new Set();

  for (let offset = historyMonths - 1; offset >= 0; offset -= 1) {
    monthsSet.add(currentYm.subtract({ months: offset }).toString());
  }

  if (period === "cycle") {
    for (const ym of monthsOfWindow(win)) {
      const hasFutureSchedules = liveSchedules.some((s) =>
        localDateOf(toDate(s.scheduleAt)).startsWith(ym),
      );
      if (ym === currentYm.toString() || hasFutureSchedules) {
        monthsSet.add(ym);
      }
    }
  }

  return [...monthsSet].sort();
}

function monthsFullyBeforeCutoff(from, to, purgeBefore) {
  const startYm = toZoned(from).toPlainDate().toPlainYearMonth();
  const endInclusive = new Date(to.getTime() - 1);
  const endYm = toZoned(endInclusive).toPlainDate().toPlainYearMonth();
  const purgeYm = toZoned(purgeBefore).toPlainDate().toPlainYearMonth();
  const months = [];

  for (
    let ym = startYm;
    Temporal.PlainYearMonth.compare(ym, endYm) <= 0 &&
    Temporal.PlainYearMonth.compare(ym, purgeYm) < 0;
    ym = ym.add({ months: 1 })
  ) {
    months.push(ym.toString());
  }
  return months;
}

function scheduleFillRatio(schedule, activeCount) {
  if (schedule.selfSignup && schedule.volunteersNeeded > 0) {
    return Math.min(1, activeCount / schedule.volunteersNeeded);
  }
  return activeCount > 0 ? 1 : 0;
}

function computeLiveScheduleAggregate(schedules, currentNow) {
  let totalSchedules = 0;
  let filledSchedules = 0;
  let publishedSchedules = 0;
  let draftSchedules = 0;
  let fillRatioSum = 0;

  let totalActiveAssignments = 0;
  let publishedActiveAssignments = 0;
  let confirmedAssignments = 0;
  let pendingConfirmations = 0;
  let declinedAssignments = 0;
  let pendingChanges = 0;

  let attendanceEligible = 0;
  let checkedIn = 0;
  let confirmedNoShow = 0;
  let unconfirmedMissed = 0;

  for (const schedule of schedules) {
    totalSchedules += 1;
    if (schedule.published) publishedSchedules += 1;
    else draftSchedules += 1;

    const assignments = schedule.credentials ?? [];
    const active = assignments.filter((a) => a.changeStatus !== "DECLINED");
    if (schedule.published) {
      const ratio = scheduleFillRatio(schedule, active.length);
      fillRatioSum += ratio;
      if (ratio >= 1) filledSchedules += 1;
    }

    totalActiveAssignments += active.length;
    for (const a of assignments) {
      if (a.changeStatus === "DECLINED") declinedAssignments += 1;
      if (a.changeStatus === "REQUESTED") pendingChanges += 1;
    }

    if (!schedule.published) continue;

    const scheduleAt = toDate(schedule.scheduleAt);
    const hasStarted = scheduleAt <= currentNow;
    const checkInClosed =
      currentNow >
      checkInWindowOf(
        scheduleAt,
        schedule.endsAt ? toDate(schedule.endsAt) : null,
      ).closesAt;

    for (const a of active) {
      publishedActiveAssignments += 1;
      if (a.confirmedAt) confirmedAssignments += 1;
      else pendingConfirmations += 1;

      if (hasStarted) {
        attendanceEligible += 1;
        if (a.checkedInAt) {
          checkedIn += 1;
        } else if (checkInClosed) {
          if (a.confirmedAt) confirmedNoShow += 1;
          else unconfirmedMissed += 1;
        }
      }
    }
  }

  return {
    totalSchedules,
    filledSchedules,
    unfilledSchedules: Math.max(0, publishedSchedules - filledSchedules),
    publishedSchedules,
    draftSchedules,
    fillRatioSum,
    totalActiveAssignments,
    publishedActiveAssignments,
    confirmedAssignments,
    pendingConfirmations,
    declinedAssignments,
    pendingChanges,
    attendanceEligible,
    checkedIn,
    confirmedNoShow,
    unconfirmedMissed,
  };
}

function mergeSnapshotsIntoAggregate(aggregate, snapshots, liveYearMonthsSet) {
  let includesHistoricalSnapshots = false;

  for (const snap of snapshots) {
    if (liveYearMonthsSet.has(snap.yearMonth)) continue;
    includesHistoricalSnapshots = true;

    aggregate.totalSchedules += snap.schedulesCount;
    aggregate.publishedSchedules += snap.publishedSchedules;
    aggregate.draftSchedules += Math.max(
      0,
      snap.schedulesCount - snap.publishedSchedules,
    );
    aggregate.filledSchedules += snap.filledSchedules;
    aggregate.unfilledSchedules += Math.max(
      0,
      snap.publishedSchedules - snap.filledSchedules,
    );
    aggregate.fillRatioSum += snap.filledSchedules;

    aggregate.totalActiveAssignments += snap.totalAssignments;
    aggregate.publishedActiveAssignments += snap.totalAssignments;
    aggregate.confirmedAssignments += snap.confirmedAssignments;
    aggregate.pendingConfirmations += Math.max(
      0,
      snap.totalAssignments - snap.confirmedAssignments,
    );
    aggregate.declinedAssignments += snap.declinedAssignments;
    aggregate.pendingChanges += snap.pendingChanges;

    aggregate.attendanceEligible += snap.totalAssignments;
    aggregate.checkedIn += snap.checkedInAssignments;
    aggregate.confirmedNoShow += snap.noShowAssignments;
    aggregate.unconfirmedMissed += Math.max(
      0,
      snap.totalAssignments -
        snap.checkedInAssignments -
        snap.noShowAssignments -
        snap.confirmedAssignments +
        snap.noShowAssignments,
    );
  }

  return includesHistoricalSnapshots;
}

function computeWeekAvailabilitySummary(availabilities = []) {
  let availableDaysCount = 0;
  for (const day of availabilities) {
    if (day?.morning || day?.afternoon || day?.night) {
      availableDaysCount += 1;
    }
  }
  return {
    hasWeeklyAvailability: availableDaysCount > 0,
    availableDaysCount,
  };
}

function resolveMemberLoadStatus(assignmentsCount, averageAssignments) {
  if (assignmentsCount === 0) return "idle";
  const overloadThreshold = Math.max(4, Math.ceil(averageAssignments * 1.5));
  if (averageAssignments > 0 && assignmentsCount >= overloadThreshold) {
    return "overloaded";
  }
  return "balanced";
}

function computeBottlenecks(schedules, members, currentNow) {
  const futureSchedules = schedules.filter(
    (s) => toDate(s.scheduleAt) >= currentNow,
  );
  const targetSchedules =
    futureSchedules.length > 0 ? futureSchedules : schedules;
  if (targetSchedules.length === 0) return [];

  const totalMembers = members.length;
  const slotsMap = new Map();

  for (const schedule of targetSchedules) {
    const { weekday, period } = weekdayAndPeriodOf(toDate(schedule.scheduleAt));
    const key = `${weekday}|${period}`;
    if (!slotsMap.has(key)) {
      slotsMap.set(key, { weekday, period, schedulesCount: 0 });
    }
    slotsMap.get(key).schedulesCount += 1;
  }

  const results = [];
  for (const slot of slotsMap.values()) {
    let availableMembers = 0;
    for (const member of members) {
      const dayEntry = (member.availabilities ?? []).find(
        (a) => a.weekday === slot.weekday,
      );
      if (dayEntry?.[slot.period]) {
        availableMembers += 1;
      }
    }
    const availabilityRate =
      totalMembers > 0
        ? Math.round((availableMembers / totalMembers) * 100)
        : 0;
    let severity = "ok";
    if (totalMembers === 0 || availableMembers === 0 || availabilityRate < 20) {
      severity = "critical";
    } else if (availabilityRate < 40) {
      severity = "warning";
    }
    results.push({
      weekday: slot.weekday,
      period: slot.period,
      schedulesCount: slot.schedulesCount,
      availableMembers,
      totalMembers,
      availabilityRate,
      severity,
    });
  }

  return results.sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.availabilityRate - b.availabilityRate ||
      b.schedulesCount - a.schedulesCount,
  );
}

export function createReportsService({
  repository = reportsRepository,
  now = () => new Date(),
  getWindow = scheduleWindow,
} = {}) {
  return {
    async overview(
      auth,
      { departmentId, period = "cycle", historyMonths = 6 } = {},
    ) {
      const actorIsAdmin = isAdmin(auth);

      if (!actorIsAdmin && !hasScheduleManagementRole(auth.role)) {
        throw AppError.forbidden(
          "Apenas a liderança e responsáveis pelas escalas podem acessar os relatórios",
        );
      }

      const allowedDeptIds = actorIsAdmin
        ? null
        : managedScheduleDepartmentIds(auth);

      if (!actorIsAdmin && !departmentId && allowedDeptIds.length > 1) {
        throw AppError.forbidden(
          "Apenas administradores podem visualizar o relatório consolidado de múltiplos ministérios",
        );
      }

      const effectiveDepartmentId =
        departmentId ??
        (!actorIsAdmin && allowedDeptIds.length === 1
          ? allowedDeptIds[0]
          : null);

      if (effectiveDepartmentId) {
        assertCanManageSchedulesOf(auth, effectiveDepartmentId);
      }

      const currentNow = now();
      const win = getWindow(currentNow);
      const periodRange = resolvePeriodRange(period, currentNow, win);
      const currentYm = toZoned(currentNow).toPlainDate().toPlainYearMonth();
      const historyStartDate = startOfLocalDay(
        currentYm
          .subtract({ months: historyMonths - 1 })
          .toPlainDate({ day: 1 }),
      );
      const earliestQueryFrom = new Date(
        Math.min(periodRange.from.getTime(), historyStartDate.getTime()),
      );
      const latestQueryTo = new Date(
        Math.max(
          periodRange.to.getTime(),
          startOfLocalDay(
            currentYm.add({ months: 1 }).toPlainDate({ day: 1 }),
          ).getTime(),
        ),
      );

      const [availableDepartments, scopedDepartments] = await Promise.all([
        actorIsAdmin ? repository.listDepartments(null) : Promise.resolve(null),
        effectiveDepartmentId
          ? repository.listDepartments([effectiveDepartmentId])
          : actorIsAdmin
            ? Promise.resolve(null)
            : Promise.resolve([]),
      ]);

      const departments = scopedDepartments ?? availableDepartments;
      const visibleAvailableDepartments = actorIsAdmin
        ? availableDepartments
        : departments;

      if (effectiveDepartmentId && departments.length === 0) {
        throw AppError.notFound("Ministério não encontrado");
      }

      const activeDeptIds = departments.map((d) => d.id);
      const anyHasDemands = departments.some((d) => d.hasDemands);
      const demandAlertsEnabled =
        hasDemandManagementRole(auth.role) && anyHasDemands;

      const potentialSnapshotMonths = [
        ...new Set([
          ...Array.from({ length: historyMonths }, (_, idx) =>
            currentYm.subtract({ months: idx }).toString(),
          ),
          ...monthsFullyBeforeCutoff(
            periodRange.from,
            periodRange.to,
            toDate(win.purgeBefore),
          ),
        ]),
      ].sort();

      const [allSchedules, rawMembers, rawDemands, snapshots] =
        await Promise.all([
          repository.listSchedulesWithAssignments({
            departmentIds: activeDeptIds,
            from: earliestQueryFrom,
            to: latestQueryTo,
          }),
          repository.listActiveMembers({
            departmentIds: activeDeptIds,
            from: periodRange.from,
            to: periodRange.to,
          }),
          anyHasDemands
            ? repository.listDemands({ departmentIds: activeDeptIds })
            : Promise.resolve([]),
          repository.listMonthlySnapshots({
            departmentIds: activeDeptIds,
            yearMonths: potentialSnapshotMonths,
          }),
        ]);

      const periodSchedules = allSchedules.filter((s) => {
        const at = toDate(s.scheduleAt);
        return at >= periodRange.from && at < periodRange.to;
      });

      const assignedMemberIdsInPeriod = new Set();
      for (const s of periodSchedules) {
        for (const a of s.credentials ?? []) {
          assignedMemberIdsInPeriod.add(a.credentialId);
        }
      }

      const members = rawMembers.filter(
        (m) =>
          !isAtLeast(m.role, ROLES.GENERAL_MANAGER) ||
          assignedMemberIdsInPeriod.has(m.id),
      );

      // Summary KPIs
      const aggregate = computeLiveScheduleAggregate(
        periodSchedules,
        currentNow,
      );
      const purgablePeriodMonths = monthsFullyBeforeCutoff(
        periodRange.from,
        periodRange.to,
        toDate(win.purgeBefore),
      );
      const liveMonthsInPeriod = new Set(
        periodSchedules.map((s) =>
          localDateOf(toDate(s.scheduleAt)).slice(0, 7),
        ),
      );
      const periodSnapshots = snapshots.filter((snap) =>
        purgablePeriodMonths.includes(snap.yearMonth),
      );
      const includesHistoricalSnapshots = mergeSnapshotsIntoAggregate(
        aggregate,
        periodSnapshots,
        liveMonthsInPeriod,
      );

      // Member Load
      const memberStats = new Map();
      for (const m of members) {
        memberStats.set(m.id, {
          assignmentsCount: 0,
          publishedActiveCount: 0,
          confirmedCount: 0,
          checkedInCount: 0,
          pastEligibleCount: 0,
          declinedCount: 0,
          pendingChangesCount: 0,
        });
      }

      for (const s of periodSchedules) {
        const scheduleAt = toDate(s.scheduleAt);
        const hasStarted = scheduleAt <= currentNow;

        for (const a of s.credentials ?? []) {
          const stats = memberStats.get(a.credentialId);
          if (!stats) continue;

          if (a.changeStatus === "DECLINED") {
            stats.declinedCount += 1;
            continue;
          }

          stats.assignmentsCount += 1;
          if (a.changeStatus === "REQUESTED") {
            stats.pendingChangesCount += 1;
          }

          if (!s.published) continue;
          stats.publishedActiveCount += 1;
          if (a.confirmedAt) stats.confirmedCount += 1;
          if (hasStarted) {
            stats.pastEligibleCount += 1;
            if (a.checkedInAt) stats.checkedInCount += 1;
          }
        }
      }

      const totalMemberAssignments = [...memberStats.values()].reduce(
        (sum, s) => sum + s.assignmentsCount,
        0,
      );
      const averageAssignments =
        members.length > 0
          ? Number((totalMemberAssignments / members.length).toFixed(1))
          : 0;

      const memberLoad = members
        .map((m) => {
          const stats = memberStats.get(m.id);
          const { hasWeeklyAvailability, availableDaysCount } =
            computeWeekAvailabilitySummary(m.availabilities);
          const memberDepts = (m.departments ?? [])
            .map((d) => d.department)
            .filter((d) => d && activeDeptIds.includes(d.id));
          const loadStatus = resolveMemberLoadStatus(
            stats.assignmentsCount,
            averageAssignments,
          );

          return {
            id: m.id,
            name: m.name,
            username: m.username ?? null,
            role: m.role,
            departmentIds: memberDepts.map((d) => d.id),
            departments: memberDepts,
            assignmentsCount: stats.assignmentsCount,
            confirmedCount: stats.confirmedCount,
            checkedInCount: stats.checkedInCount,
            pastEligibleCount: stats.pastEligibleCount,
            declinedCount: stats.declinedCount,
            pendingChangesCount: stats.pendingChangesCount,
            confirmationRate: roundPercent(
              stats.confirmedCount,
              stats.publishedActiveCount,
            ),
            attendanceRate: roundPercent(
              stats.checkedInCount,
              stats.pastEligibleCount,
            ),
            hasWeeklyAvailability,
            availableDaysCount,
            activeUnavailabilitiesCount: (m.unavailabilities ?? []).length,
            loadStatus,
          };
        })
        .sort(
          (a, b) =>
            b.assignmentsCount - a.assignmentsCount ||
            b.declinedCount - a.declinedCount ||
            a.name.localeCompare(b.name, "pt-BR"),
        );

      const withAvailability = memberLoad.filter(
        (m) => m.hasWeeklyAvailability,
      ).length;
      const withoutAvailability = memberLoad.length - withAvailability;
      const idleMembers = memberLoad.filter(
        (m) => m.loadStatus === "idle",
      ).length;
      const overloadedMembers = memberLoad.filter(
        (m) => m.loadStatus === "overloaded",
      ).length;
      const activeUnavailabilities = members.reduce(
        (sum, m) => sum + (m.unavailabilities ?? []).length,
        0,
      );

      // Demands summary
      const sevenDaysAhead = new Date(currentNow.getTime() + SEVEN_DAYS_MS);
      const inProgressDemands = rawDemands.filter(
        (d) => d.status === "IN_PROGRESS",
      );
      const overdueDemandsAll = inProgressDemands.filter(
        (d) => d.dueAt && toDate(d.dueAt) < currentNow,
      );
      const dueSoonDemands = inProgressDemands.filter(
        (d) =>
          d.dueAt &&
          toDate(d.dueAt) >= currentNow &&
          toDate(d.dueAt) <= sevenDaysAhead,
      );
      const unassignedDemands = inProgressDemands.filter(
        (d) => (d._count?.assignees ?? 0) === 0,
      );
      const completedDemands = rawDemands.filter(
        (d) => d.status === "COMPLETED",
      );

      // Monthly history
      const historyMonthsList = buildHistoryYearMonths(
        currentNow,
        historyMonths,
        period,
        win,
        allSchedules,
      );
      const currentMonthStr = currentYm.toString();

      const monthlyHistory = historyMonthsList.map((ym) => {
        const monthSchedules = allSchedules.filter((s) =>
          localDateOf(toDate(s.scheduleAt)).startsWith(ym),
        );
        if (monthSchedules.length > 0) {
          const agg = computeLiveScheduleAggregate(monthSchedules, currentNow);
          return {
            yearMonth: ym,
            source: "live",
            isCurrent: ym === currentMonthStr,
            schedulesCount: agg.totalSchedules,
            totalAssignments: agg.totalActiveAssignments,
            coverageRate: roundPercent(
              agg.fillRatioSum,
              agg.publishedSchedules,
            ),
            confirmationRate: roundPercent(
              agg.confirmedAssignments,
              agg.publishedActiveAssignments,
            ),
            attendanceRate: roundPercent(agg.checkedIn, agg.attendanceEligible),
            declinedCount: agg.declinedAssignments,
          };
        }

        const monthSnaps = snapshots.filter((snap) => snap.yearMonth === ym);
        if (monthSnaps.length > 0) {
          const totals = monthSnaps.reduce(
            (acc, snap) => ({
              schedulesCount: acc.schedulesCount + snap.schedulesCount,
              publishedSchedules:
                acc.publishedSchedules + snap.publishedSchedules,
              filledSchedules: acc.filledSchedules + snap.filledSchedules,
              totalAssignments: acc.totalAssignments + snap.totalAssignments,
              confirmedAssignments:
                acc.confirmedAssignments + snap.confirmedAssignments,
              checkedInAssignments:
                acc.checkedInAssignments + snap.checkedInAssignments,
              declinedAssignments:
                acc.declinedAssignments + snap.declinedAssignments,
            }),
            {
              schedulesCount: 0,
              publishedSchedules: 0,
              filledSchedules: 0,
              totalAssignments: 0,
              confirmedAssignments: 0,
              checkedInAssignments: 0,
              declinedAssignments: 0,
            },
          );
          return {
            yearMonth: ym,
            source: "snapshot",
            isCurrent: ym === currentMonthStr,
            schedulesCount: totals.schedulesCount,
            totalAssignments: totals.totalAssignments,
            coverageRate: roundPercent(
              totals.filledSchedules,
              totals.publishedSchedules,
            ),
            confirmationRate: roundPercent(
              totals.confirmedAssignments,
              totals.totalAssignments,
            ),
            attendanceRate: roundPercent(
              totals.checkedInAssignments,
              totals.totalAssignments,
            ),
            declinedCount: totals.declinedAssignments,
          };
        }

        return {
          yearMonth: ym,
          source: "empty",
          isCurrent: ym === currentMonthStr,
          schedulesCount: 0,
          totalAssignments: 0,
          coverageRate: null,
          confirmationRate: null,
          attendanceRate: null,
          declinedCount: 0,
        };
      });

      // Bottlenecks
      const availabilityBottlenecks = computeBottlenecks(
        periodSchedules,
        members,
        currentNow,
      );

      // Department breakdown
      const departmentBreakdown = departments.map((dept) => {
        const deptSchedules = periodSchedules.filter(
          (s) => s.departmentId === dept.id,
        );
        const deptAgg = computeLiveScheduleAggregate(deptSchedules, currentNow);
        const deptLiveMonths = new Set(
          deptSchedules.map((s) =>
            localDateOf(toDate(s.scheduleAt)).slice(0, 7),
          ),
        );
        const deptSnapshots = periodSnapshots.filter(
          (snap) => snap.departmentId === dept.id,
        );
        mergeSnapshotsIntoAggregate(deptAgg, deptSnapshots, deptLiveMonths);

        const deptMembers = memberLoad.filter((m) =>
          m.departmentIds.includes(dept.id),
        );
        const deptWithoutAvail = deptMembers.filter(
          (m) => !m.hasWeeklyAvailability,
        ).length;
        const deptOpenDemands = inProgressDemands.filter(
          (d) => d.departmentId === dept.id,
        );
        const deptOverdueDemands = overdueDemandsAll.filter(
          (d) => d.departmentId === dept.id,
        );

        return {
          id: dept.id,
          name: dept.name,
          hasDemands: Boolean(dept.hasDemands),
          schedulesCount: deptAgg.totalSchedules,
          coverageRate: roundPercent(
            deptAgg.fillRatioSum,
            deptAgg.publishedSchedules,
          ),
          confirmationRate: roundPercent(
            deptAgg.confirmedAssignments,
            deptAgg.publishedActiveAssignments,
          ),
          attendanceRate: roundPercent(
            deptAgg.checkedIn,
            deptAgg.attendanceEligible,
          ),
          declinedCount: deptAgg.declinedAssignments,
          activeMembersCount: deptMembers.length,
          withoutAvailabilityCount: deptWithoutAvail,
          openDemandsCount: deptOpenDemands.length,
          overdueDemandsCount: deptOverdueDemands.length,
        };
      });

      // Actionable Alerts (future schedules + team health + demands)
      const declinedAssignmentsAll = [];
      const unfilledSchedulesAll = [];
      const unconfirmedSoonAll = [];

      for (const s of periodSchedules) {
        if (!s.published) continue;

        const scheduleAt = toDate(s.scheduleAt);
        if (scheduleAt < currentNow) continue;

        const assignments = s.credentials ?? [];
        const active = assignments.filter((a) => a.changeStatus !== "DECLINED");

        for (const a of assignments) {
          if (a.changeStatus === "DECLINED") {
            declinedAssignmentsAll.push({
              scheduleId: s.id,
              scheduleName: s.name,
              scheduleAt: scheduleAt.toISOString(),
              departmentId: s.department.id,
              departmentName: s.department.name,
              memberName: a.credential?.name || "Voluntário",
            });
          }
        }

        const ratio = scheduleFillRatio(s, active.length);
        if (ratio < 1) {
          const missingSlots =
            s.selfSignup && s.volunteersNeeded > 0
              ? Math.max(1, s.volunteersNeeded - active.length)
              : 1;
          unfilledSchedulesAll.push({
            scheduleId: s.id,
            scheduleName: s.name,
            scheduleAt: scheduleAt.toISOString(),
            departmentId: s.department.id,
            departmentName: s.department.name,
            missingSlots,
            published: Boolean(s.published),
          });
        }

        if (scheduleAt <= sevenDaysAhead && active.length > 0) {
          const unconfirmedCount = active.filter((a) => !a.confirmedAt).length;
          if (unconfirmedCount > 0) {
            unconfirmedSoonAll.push({
              scheduleId: s.id,
              scheduleName: s.name,
              scheduleAt: scheduleAt.toISOString(),
              departmentId: s.department.id,
              departmentName: s.department.name,
              unconfirmedCount,
              totalActive: active.length,
            });
          }
        }
      }

      const membersWithoutAvailabilityAll = memberLoad
        .filter((m) => !m.hasWeeklyAvailability)
        .map((m) => ({
          id: m.id,
          name: m.name,
          username: m.username,
          departments: m.departments,
        }));

      const mapDemandAlert = (d) => ({
        id: d.id,
        title: d.title,
        dueAt: toDate(d.dueAt).toISOString(),
        departmentId: d.department.id,
        departmentName: d.department.name,
        assigneesCount: d._count?.assignees ?? 0,
      });
      const byDueAtAsc = (a, b) => toDate(a.dueAt) - toDate(b.dueAt);

      const overdueDemandsMapped = demandAlertsEnabled
        ? [...overdueDemandsAll].sort(byDueAtAsc).map(mapDemandAlert)
        : [];
      const dueSoonDemandsMapped = demandAlertsEnabled
        ? [...dueSoonDemands].sort(byDueAtAsc).map(mapDemandAlert)
        : [];

      const alertTotals = {
        declined: declinedAssignmentsAll.length,
        unfilled: unfilledSchedulesAll.length,
        unconfirmedSoon: unconfirmedSoonAll.length,
        withoutAvailability: membersWithoutAvailabilityAll.length,
        overdueDemands: overdueDemandsMapped.length,
        dueSoonDemands: dueSoonDemandsMapped.length,
        total:
          declinedAssignmentsAll.length +
          unfilledSchedulesAll.length +
          unconfirmedSoonAll.length +
          overdueDemandsMapped.length +
          dueSoonDemandsMapped.length,
      };

      const scopeDepartmentName = effectiveDepartmentId
        ? departments[0]?.name || "Ministério"
        : actorIsAdmin
          ? "Todos os ministérios"
          : departments[0]?.name || "Ministério";

      return {
        generatedAt: currentNow.toISOString(),
        period: {
          id: periodRange.id,
          label: periodRange.label,
          from: periodRange.from.toISOString(),
          to: periodRange.to.toISOString(),
          includesHistoricalSnapshots,
        },
        scope: {
          departmentId: effectiveDepartmentId ?? null,
          departmentName: scopeDepartmentName,
          departmentsCount: departments.length,
          availableDepartments: visibleAvailableDepartments.map((d) => ({
            id: d.id,
            name: d.name,
            hasDemands: Boolean(d.hasDemands),
          })),
        },
        summary: {
          attendance: {
            rate: roundPercent(
              aggregate.checkedIn,
              aggregate.attendanceEligible,
            ),
            checkedIn: aggregate.checkedIn,
            eligible: aggregate.attendanceEligible,
            confirmedNoShow: aggregate.confirmedNoShow,
            unconfirmedMissed: aggregate.unconfirmedMissed,
          },
          confirmation: {
            rate: roundPercent(
              aggregate.confirmedAssignments,
              aggregate.publishedActiveAssignments,
            ),
            confirmed: aggregate.confirmedAssignments,
            pending: aggregate.pendingConfirmations,
            totalActive: aggregate.publishedActiveAssignments,
            declined: aggregate.declinedAssignments,
            pendingChanges: aggregate.pendingChanges,
          },
          coverage: {
            rate: roundPercent(
              aggregate.fillRatioSum,
              aggregate.publishedSchedules,
            ),
            totalSchedules: aggregate.totalSchedules,
            filledSchedules: aggregate.filledSchedules,
            unfilledSchedules: aggregate.unfilledSchedules,
            publishedSchedules: aggregate.publishedSchedules,
            draftSchedules: aggregate.draftSchedules,
            totalActiveAssignments: aggregate.totalActiveAssignments,
          },
          team: {
            activeMembers: memberLoad.length,
            withAvailability,
            withoutAvailability,
            idleMembers,
            overloadedMembers,
            activeUnavailabilities,
            averageAssignments,
          },
        },
        demands: {
          enabled: anyHasDemands,
          inProgress: inProgressDemands.length,
          overdue: overdueDemandsAll.length,
          dueSoon: dueSoonDemands.length,
          unassigned: unassignedDemands.length,
          completed: completedDemands.length,
        },
        monthlyHistory,
        availabilityBottlenecks,
        memberLoad,
        departmentBreakdown,
        alerts: {
          demandsEnabled: demandAlertsEnabled,
          declinedAssignments: declinedAssignmentsAll.slice(0, ALERTS_LIMIT),
          unfilledSchedules: unfilledSchedulesAll.slice(0, ALERTS_LIMIT),
          unconfirmedSoon: unconfirmedSoonAll.slice(0, ALERTS_LIMIT),
          membersWithoutAvailability: membersWithoutAvailabilityAll.slice(
            0,
            ALERTS_LIMIT,
          ),
          overdueDemands: overdueDemandsMapped.slice(0, ALERTS_LIMIT),
          dueSoonDemands: dueSoonDemandsMapped.slice(0, ALERTS_LIMIT),
          totals: alertTotals,
        },
      };
    },
  };
}

export const reportsService = createReportsService();
