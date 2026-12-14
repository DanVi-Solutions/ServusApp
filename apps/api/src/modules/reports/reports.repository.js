import { prisma } from "../../config/database.js";

const EXCLUDED_MEMBER_ROLES = ["DEVELOPER", "ADMINISTRATOR"];
const ACTIVE_MEMBER_STATUSES = ["ACTIVE", "RECOVERING"];

function departmentFilter(departmentIds) {
  if (!departmentIds) return undefined;
  return { in: departmentIds };
}

export const reportsRepository = {
  listDepartments(departmentIds) {
    if (Array.isArray(departmentIds) && departmentIds.length === 0) return [];
    return prisma.department.findMany({
      where: departmentIds ? { id: { in: departmentIds } } : undefined,
      select: { id: true, name: true, hasDemands: true, hasSongs: true },
      orderBy: { name: "asc" },
    });
  },

  listSchedulesWithAssignments({ departmentIds, from, to }) {
    if (Array.isArray(departmentIds) && departmentIds.length === 0) return [];
    return prisma.schedule.findMany({
      where: {
        isMultiDay: false,
        ...(departmentIds && { departmentId: { in: departmentIds } }),
        scheduleAt: { gte: from, lt: to },
      },
      select: {
        id: true,
        name: true,
        scheduleAt: true,
        endsAt: true,
        departmentId: true,
        published: true,
        selfSignup: true,
        volunteersNeeded: true,
        department: { select: { id: true, name: true } },
        credentials: {
          select: {
            id: true,
            credentialId: true,
            changeStatus: true,
            confirmedAt: true,
            checkedInAt: true,
            credential: {
              select: { id: true, name: true, username: true, role: true },
            },
          },
        },
      },
      orderBy: { scheduleAt: "asc" },
    });
  },

  listSchedulesBefore(cutoffDate) {
    return prisma.schedule.findMany({
      where: { isMultiDay: false, scheduleAt: { lt: cutoffDate } },
      select: {
        id: true,
        departmentId: true,
        scheduleAt: true,
        endsAt: true,
        published: true,
        selfSignup: true,
        volunteersNeeded: true,
        credentials: {
          select: {
            changeStatus: true,
            confirmedAt: true,
            checkedInAt: true,
          },
        },
      },
    });
  },

  async countActiveMembersByDepartment(departmentIds) {
    if (Array.isArray(departmentIds) && departmentIds.length === 0)
      return new Map();
    const groups = await prisma.credentialDepartment.groupBy({
      by: ["departmentId"],
      where: {
        pending: false,
        ...(departmentIds && { departmentId: { in: departmentIds } }),
        credential: {
          status: { in: ACTIVE_MEMBER_STATUSES },
          role: { notIn: EXCLUDED_MEMBER_ROLES },
        },
      },
      _count: { _all: true },
    });
    return new Map(
      groups.map((group) => [group.departmentId, group._count._all]),
    );
  },

  listActiveMembers({ departmentIds, from, to }) {
    if (Array.isArray(departmentIds) && departmentIds.length === 0) return [];
    const deptIds = departmentFilter(departmentIds);
    return prisma.credential.findMany({
      where: {
        status: { in: ACTIVE_MEMBER_STATUSES },
        role: { notIn: EXCLUDED_MEMBER_ROLES },
        departments: {
          some: {
            pending: false,
            ...(deptIds && { departmentId: deptIds }),
          },
        },
      },
      select: {
        id: true,
        name: true,
        username: true,
        role: true,
        status: true,
        departments: {
          where: { pending: false },
          select: {
            departmentId: true,
            department: { select: { id: true, name: true } },
          },
        },
        availabilities: {
          select: {
            weekday: true,
            morning: true,
            afternoon: true,
            night: true,
          },
        },
        unavailabilities: {
          where: { endAt: { gt: from }, startAt: { lt: to } },
          select: { id: true, startAt: true, endAt: true },
        },
      },
      orderBy: { name: "asc" },
    });
  },

  listDemands({ departmentIds }) {
    if (Array.isArray(departmentIds) && departmentIds.length === 0) return [];
    return prisma.demand.findMany({
      where: {
        ...(departmentIds && { departmentId: { in: departmentIds } }),
        department: { hasDemands: true },
      },
      select: {
        id: true,
        title: true,
        status: true,
        dueAt: true,
        completedAt: true,
        departmentId: true,
        department: { select: { id: true, name: true } },
        _count: { select: { assignees: true } },
      },
      orderBy: [{ status: "asc" }, { dueAt: "asc" }],
    });
  },

  listMonthlySnapshots({ departmentIds, yearMonths }) {
    if (Array.isArray(departmentIds) && departmentIds.length === 0) return [];
    if (!Array.isArray(yearMonths) || yearMonths.length === 0) return [];
    return prisma.monthlyReportSnapshot.findMany({
      where: {
        ...(departmentIds && { departmentId: { in: departmentIds } }),
        yearMonth: { in: yearMonths },
      },
      orderBy: { yearMonth: "asc" },
    });
  },

  upsertMonthlySnapshot(data) {
    const { departmentId, yearMonth, ...metrics } = data;
    return prisma.monthlyReportSnapshot.upsert({
      where: { departmentId_yearMonth: { departmentId, yearMonth } },
      create: { departmentId, yearMonth, ...metrics },
      update: metrics,
    });
  },

  async deleteSnapshotsBefore(oldestYearMonth) {
    const { count } = await prisma.monthlyReportSnapshot.deleteMany({
      where: { yearMonth: { lt: oldestYearMonth } },
    });
    return count;
  },
};
