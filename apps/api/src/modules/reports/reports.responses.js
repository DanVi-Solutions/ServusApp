import { z } from "zod";
import { ASSIGNABLE_ROLE_LIST } from "../../shared/auth/roles.js";
import { WEEKDAYS } from "../../shared/time/zonedTime.js";

const departmentRef = z.object({
  id: z.uuid(),
  name: z.string(),
});

const periodInfo = z.object({
  id: z.enum([
    "cycle",
    "current_month",
    "last_30_days",
    "last_90_days",
    "last_6_months",
  ]),
  label: z.string(),
  from: z.iso.datetime(),
  to: z.iso.datetime(),
  includesHistoricalSnapshots: z.boolean(),
});

const scopeInfo = z.object({
  departmentId: z.uuid().nullable(),
  departmentName: z.string(),
  departmentsCount: z.number().int(),
  availableDepartments: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      hasDemands: z.boolean(),
    }),
  ),
});

const summary = z.object({
  attendance: z.object({
    rate: z.number().int().nullable(),
    checkedIn: z.number().int(),
    eligible: z.number().int(),
    confirmedNoShow: z.number().int(),
    unconfirmedMissed: z.number().int(),
  }),
  confirmation: z.object({
    rate: z.number().int().nullable(),
    confirmed: z.number().int(),
    pending: z.number().int(),
    totalActive: z.number().int(),
    declined: z.number().int(),
    pendingChanges: z.number().int(),
  }),
  coverage: z.object({
    rate: z.number().int().nullable(),
    totalSchedules: z.number().int(),
    filledSchedules: z.number().int(),
    unfilledSchedules: z.number().int(),
    publishedSchedules: z.number().int(),
    draftSchedules: z.number().int(),
    totalActiveAssignments: z.number().int(),
  }),
  team: z.object({
    activeMembers: z.number().int(),
    withAvailability: z.number().int(),
    withoutAvailability: z.number().int(),
    idleMembers: z.number().int(),
    overloadedMembers: z.number().int(),
    activeUnavailabilities: z.number().int(),
    averageAssignments: z.number(),
  }),
});

const demandsSummary = z.object({
  enabled: z.boolean(),
  inProgress: z.number().int(),
  overdue: z.number().int(),
  dueSoon: z.number().int(),
  unassigned: z.number().int(),
  completed: z.number().int(),
});

const monthlyHistoryItem = z.object({
  yearMonth: z.string(),
  source: z.enum(["live", "snapshot", "empty"]),
  isCurrent: z.boolean(),
  schedulesCount: z.number().int(),
  totalAssignments: z.number().int(),
  coverageRate: z.number().int().nullable(),
  confirmationRate: z.number().int().nullable(),
  attendanceRate: z.number().int().nullable(),
  declinedCount: z.number().int(),
});

const availabilityBottleneck = z.object({
  weekday: z.enum(WEEKDAYS),
  period: z.enum(["morning", "afternoon", "night"]),
  schedulesCount: z.number().int(),
  availableMembers: z.number().int(),
  totalMembers: z.number().int(),
  availabilityRate: z.number().int(),
  severity: z.enum(["critical", "warning", "ok"]),
});

const memberLoadItem = z.object({
  id: z.uuid(),
  name: z.string(),
  username: z.string().nullable(),
  role: z.enum(ASSIGNABLE_ROLE_LIST),
  departmentIds: z.array(z.uuid()),
  departments: z.array(departmentRef),
  assignmentsCount: z.number().int(),
  confirmedCount: z.number().int(),
  checkedInCount: z.number().int(),
  pastEligibleCount: z.number().int(),
  declinedCount: z.number().int(),
  pendingChangesCount: z.number().int(),
  confirmationRate: z.number().int().nullable(),
  attendanceRate: z.number().int().nullable(),
  hasWeeklyAvailability: z.boolean(),
  availableDaysCount: z.number().int(),
  activeUnavailabilitiesCount: z.number().int(),
  loadStatus: z.enum(["idle", "balanced", "overloaded"]),
});

const departmentBreakdownItem = z.object({
  id: z.uuid(),
  name: z.string(),
  hasDemands: z.boolean(),
  schedulesCount: z.number().int(),
  coverageRate: z.number().int().nullable(),
  confirmationRate: z.number().int().nullable(),
  attendanceRate: z.number().int().nullable(),
  declinedCount: z.number().int(),
  activeMembersCount: z.number().int(),
  withoutAvailabilityCount: z.number().int(),
  openDemandsCount: z.number().int(),
  overdueDemandsCount: z.number().int(),
});

const demandAlertItem = z.object({
  id: z.uuid(),
  title: z.string(),
  dueAt: z.iso.datetime(),
  departmentId: z.uuid(),
  departmentName: z.string(),
  assigneesCount: z.number().int(),
});

const alerts = z.object({
  demandsEnabled: z.boolean(),
  declinedAssignments: z.array(
    z.object({
      scheduleId: z.uuid(),
      scheduleName: z.string(),
      scheduleAt: z.iso.datetime(),
      departmentId: z.uuid(),
      departmentName: z.string(),
      memberName: z.string(),
    }),
  ),
  unfilledSchedules: z.array(
    z.object({
      scheduleId: z.uuid(),
      scheduleName: z.string(),
      scheduleAt: z.iso.datetime(),
      departmentId: z.uuid(),
      departmentName: z.string(),
      missingSlots: z.number().int(),
      published: z.boolean(),
    }),
  ),
  unconfirmedSoon: z.array(
    z.object({
      scheduleId: z.uuid(),
      scheduleName: z.string(),
      scheduleAt: z.iso.datetime(),
      departmentId: z.uuid(),
      departmentName: z.string(),
      unconfirmedCount: z.number().int(),
      totalActive: z.number().int(),
    }),
  ),
  membersWithoutAvailability: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      username: z.string().nullable(),
      departments: z.array(departmentRef),
    }),
  ),
  overdueDemands: z.array(demandAlertItem),
  dueSoonDemands: z.array(demandAlertItem),
  totals: z.object({
    declined: z.number().int(),
    unfilled: z.number().int(),
    unconfirmedSoon: z.number().int(),
    withoutAvailability: z.number().int(),
    overdueDemands: z.number().int(),
    dueSoonDemands: z.number().int(),
    total: z.number().int(),
  }),
});

export const overviewResponse = z.object({
  generatedAt: z.iso.datetime(),
  period: periodInfo,
  scope: scopeInfo,
  summary,
  demands: demandsSummary,
  monthlyHistory: z.array(monthlyHistoryItem),
  availabilityBottlenecks: z.array(availabilityBottleneck),
  memberLoad: z.array(memberLoadItem),
  departmentBreakdown: z.array(departmentBreakdownItem),
  alerts,
});
