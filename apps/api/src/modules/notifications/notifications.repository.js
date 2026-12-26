import { prisma } from "../../config/database.js";
import { GROUPED_TYPES } from "./notifications.scheduleGroups.js";
import { stillOverlaps } from "../agenda/agenda.conflicts.js";

const notificationSelect = {
  id: true,
  type: true,
  title: true,
  body: true,
  link: true,
  scheduleId: true,
  readAt: true,
  createdAt: true,
};

const notificationWithSchedulesSelect = {
  ...notificationSelect,
  schedules: {
    select: {
      schedule: {
        select: { id: true, name: true, scheduleAt: true, department: { select: { id: true, name: true } } },
      },
    },
  },
};

const createdSelect = { ...notificationSelect, credentialId: true };

const EMPTY_GROUP = { type: { in: GROUPED_TYPES }, scheduleId: null, schedules: { none: {} } };

const visibleTo = (credentialId) => ({ credentialId, NOT: EMPTY_GROUP });

async function discardNotices(where, scheduleId) {
  await prisma.$transaction([
    prisma.notification.deleteMany({ where: { ...where, scheduleId } }),
    prisma.notificationSchedule.deleteMany({ where: { scheduleId, notification: where } }),
    prisma.notification.deleteMany({ where: { AND: [where, EMPTY_GROUP] } }),
  ]);
}

const RECIPIENT_STATUSES = ["ACTIVE", "RECOVERING"];
const SCHEDULE_MANAGER_ROLES = ["SCHEDULER_MANAGER", "DEPARTMENT_MANAGER", "GENERAL_MANAGER"];
const DEPARTMENT_LEADER_ROLES = ["DEPARTMENT_MANAGER", "GENERAL_MANAGER"];

const activeMemberOf = (departmentId) => ({
  status: { in: RECIPIENT_STATUSES },
  departments: { some: { departmentId, pending: false } },
});

const ids = async (query) => (await query).map((row) => row.id);

const upcomingPublished = (now) => ({ published: true, scheduleAt: { gt: now } });

export const notificationsRepository = {
  countChangeRequestsReceived(credentialId, now) {
    return prisma.credentialSchedule.count({
      where: { credentialChangeId: credentialId, changeStatus: "REQUESTED", schedule: upcomingPublished(now) },
    });
  },

  countPendingConfirmations(credentialId, now) {
    return prisma.credentialSchedule.count({
      where: {
        credentialId,
        confirmedAt: null,
        changeStatus: "NONE",
        schedule: upcomingPublished(now),
      },
    });
  },

  countChangeRequestsRejected(credentialId, now) {
    return prisma.credentialSchedule.count({
      where: {
        credentialId,
        changeStatus: "REJECTED",
        schedule: upcomingPublished(now),
      },
    });
  },

  countDeclinedAssignmentsToResolve(departmentIds, now) {
    if (Array.isArray(departmentIds) && departmentIds.length === 0) return 0;
    return prisma.credentialSchedule.count({
      where: {
        changeStatus: "DECLINED",
        schedule: {
          ...upcomingPublished(now),
          isMultiDay: false,
          ...(Array.isArray(departmentIds) && {
            departmentId: { in: departmentIds },
          }),
        },
      },
    });
  },

  countAgendaEventsInRange({ from, until, departmentIds }) {
    if (Array.isArray(departmentIds) && departmentIds.length === 0) return 0;
    return prisma.agendaEvent.count({
      where: {
        startsAt: { gte: from, lt: until },
        ...(Array.isArray(departmentIds) && {
          departments: { some: { departmentId: { in: departmentIds } } },
        }),
      },
    });
  },

  async countPendingAgendaScheduleConflicts(departmentIds, now) {
    if (Array.isArray(departmentIds) && departmentIds.length === 0) return 0;
    const pending = await prisma.agendaScheduleConflict.findMany({
      where: {
        status: "PENDING",
        ...(Array.isArray(departmentIds) && {
          departmentId: { in: departmentIds },
        }),
        agendaSchedule: { endsAt: { gt: now } },
        manualSchedule: { endsAt: { gt: now } },
      },
      select: {
        agendaSchedule: { select: { scheduleAt: true, endsAt: true } },
        manualSchedule: { select: { scheduleAt: true, endsAt: true } },
      },
    });
    return pending.filter(stillOverlaps).length;
  },

  async createMany(rows) {
    const [created, ...grouped] = await prisma.$transaction([
      prisma.notification.createManyAndReturn({
        data: rows.filter((row) => !row.scheduleIds),
        select: createdSelect,
      }),
      ...rows
        .filter((row) => row.scheduleIds)
        .map(({ scheduleIds, ...data }) =>
          prisma.notification.create({
            data: { ...data, schedules: { create: scheduleIds.map((scheduleId) => ({ scheduleId })) } },
            select: createdSelect,
          }),
        ),
    ]);
    return [...created, ...grouped];
  },

  list(credentialId, { cursor, limit }) {
    return prisma.notification.findMany({
      where: visibleTo(credentialId),
      select: notificationWithSchedulesSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    });
  },

  async belongsTo(id, credentialId) {
    return (await prisma.notification.count({ where: { id, credentialId } })) === 1;
  },

  countUnread(credentialId) {
    return prisma.notification.count({ where: { ...visibleTo(credentialId), readAt: null } });
  },

  async markRead(id, credentialId) {
    await prisma.notification.updateMany({ where: { id, credentialId, readAt: null }, data: { readAt: new Date() } });
    return prisma.notification.findFirst({ where: { id, credentialId }, select: notificationWithSchedulesSelect });
  },

  async markAllRead(credentialId) {
    const { count } = await prisma.notification.updateMany({
      where: { credentialId, readAt: null },
      data: { readAt: new Date() },
    });
    return count;
  },

  async delete(id, credentialId) {
    const { count } = await prisma.notification.deleteMany({ where: { id, credentialId } });
    return count === 1;
  },

  async deleteAll(credentialId) {
    const { count } = await prisma.notification.deleteMany({ where: { credentialId } });
    return count;
  },

  async discardForEveryone(scheduleId, types) {
    await discardNotices({ type: { in: types } }, scheduleId);
  },

  async discardAboutSchedule(credentialId, scheduleId, types) {
    await discardNotices({ credentialId, type: { in: types } }, scheduleId);
  },

  async deleteStale({ readBefore, createdBefore, scheduleStartedBefore }) {
    const { count } = await prisma.notification.deleteMany({
      where: {
        OR: [
          { readAt: { lt: readBefore } },
          { createdAt: { lt: createdBefore } },
          { schedule: { scheduleAt: { lt: scheduleStartedBefore } } },
          {
            type: { in: GROUPED_TYPES },
            scheduleId: null,
            schedules: { every: { schedule: { scheduleAt: { lt: scheduleStartedBefore } } } },
          },
        ],
      },
    });
    return count;
  },

  scheduleManagersOf(departmentId) {
    return ids(
      prisma.credential.findMany({
        where: { ...activeMemberOf(departmentId), role: { in: SCHEDULE_MANAGER_ROLES } },
        select: { id: true },
      }),
    );
  },

  scheduleConflictReviewersOf(departmentId) {
    return ids(
      prisma.credential.findMany({
        where: {
          status: { in: RECIPIENT_STATUSES },
          OR: [
            { role: { in: ["ADMINISTRATOR", "DEVELOPER"] } },
            {
              role: { in: SCHEDULE_MANAGER_ROLES },
              departments: { some: { departmentId, pending: false } },
            },
          ],
        },
        select: { id: true },
      }),
    );
  },

  departmentLeadersOf(departmentId) {
    return ids(
      prisma.credential.findMany({
        where: { ...activeMemberOf(departmentId), role: { in: DEPARTMENT_LEADER_ROLES } },
        select: { id: true },
      }),
    );
  },

  findStartedWithoutAttendanceNotice({ from, until }) {
    return prisma.schedule.findMany({
      where: { published: true, attendanceNoticeSentAt: null, scheduleAt: { gt: from, lte: until } },
      select: {
        id: true,
        name: true,
        scheduleAt: true,
        department: { select: { id: true, name: true } },
        credentials: {
          where: { confirmedAt: null, changeStatus: { not: "DECLINED" } },
          select: { credential: { select: { name: true } } },
          orderBy: { credential: { name: "asc" } },
        },
      },
    });
  },

  async markAttendanceNoticeSent(scheduleIds, sentAt) {
    await prisma.schedule.updateMany({ where: { id: { in: scheduleIds } }, data: { attendanceNoticeSentAt: sentAt } });
  },

  transferReviewersOf(departmentId) {
    return ids(
      prisma.credential.findMany({
        where: {
          status: { in: RECIPIENT_STATUSES },
          OR: [
            { role: "ADMINISTRATOR" },
            { role: "GENERAL_MANAGER", departments: { some: { departmentId, pending: false } } },
          ],
        },
        select: { id: true },
      }),
    );
  },

  everyoneWhoBuildsSchedules() {
    return ids(
      prisma.credential.findMany({
        where: {
          status: { in: RECIPIENT_STATUSES },
          OR: [
            { role: "ADMINISTRATOR" },
            { role: { in: SCHEDULE_MANAGER_ROLES }, departments: { some: { pending: false } } },
          ],
        },
        select: { id: true },
      }),
    );
  },

  everyoneWhoFillsAvailability() {
    return ids(
      prisma.credential.findMany({
        where: {
          status: { in: RECIPIENT_STATUSES },
          role: { notIn: ["DEVELOPER", "ADMINISTRATOR"] },
          departments: { some: { pending: false } },
        },
        select: { id: true },
      }),
    );
  },

  membersOf(departmentId) {
    return ids(
      prisma.credential.findMany({
        where: { ...activeMemberOf(departmentId), role: { notIn: ["DEVELOPER", "ADMINISTRATOR"] } },
        select: { id: true },
      }),
    );
  },

  findDueReminders({ from, until }) {
    return prisma.credentialSchedule.findMany({
      where: {
        reminderSentAt: null,
        changeStatus: { not: "DECLINED" },
        credential: { status: { in: RECIPIENT_STATUSES } },
        schedule: { published: true, scheduleAt: { gt: from, lte: until } },
      },
      select: {
        id: true,
        credentialId: true,
        confirmedAt: true,
        schedule: {
          select: { id: true, name: true, scheduleAt: true, department: { select: { id: true, name: true } } },
        },
      },
    });
  },

  findDueCheckInReminders({ from, until }) {
    return prisma.credentialSchedule.findMany({
      where: {
        checkInReminderSentAt: null,
        checkedInAt: null,
        changeStatus: { in: ["NONE", "REJECTED"] },
        credential: { status: { in: RECIPIENT_STATUSES } },
        schedule: { published: true, scheduleAt: { gt: from, lte: until } },
      },
      select: {
        id: true,
        credentialId: true,
        confirmedAt: true,
        schedule: {
          select: { id: true, name: true, scheduleAt: true, department: { select: { id: true, name: true } } },
        },
      },
    });
  },

  async markCheckInRemindersSent(assignmentIds, sentAt) {
    await prisma.credentialSchedule.updateMany({
      where: { id: { in: assignmentIds } },
      data: { checkInReminderSentAt: sentAt },
    });
  },

  async markRemindersSent(assignmentIds, sentAt) {
    await prisma.credentialSchedule.updateMany({
      where: { id: { in: assignmentIds } },
      data: { reminderSentAt: sentAt },
    });
  },
};
