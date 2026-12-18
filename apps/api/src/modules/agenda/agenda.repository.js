import { prisma } from "../../config/database.js";
import { songSetSelect } from "../songs/songs.summary.js";

const eventSelect = {
  id: true,
  name: true,
  description: true,
  location: true,
  startsAt: true,
  endsAt: true,
  times: true,
  published: true,
  createdAt: true,
  updatedAt: true,
  liturgy: { select: { id: true, timerStatus: true } },
  createdBy: { select: { id: true, name: true } },
  departments: {
    select: {
      syncedSlots: true,
      leadMinutes: true,
      department: { select: { id: true, name: true } },
    },
    orderBy: { department: { name: "asc" } },
  },
  schedules: {
    select: {
      id: true,
      name: true,
      scheduleAt: true,
      endsAt: true,
      isMultiDay: true,
      parentScheduleId: true,
      agendaSlot: true,
      published: true,
      department: { select: { id: true, name: true, hasSongs: true } },
      credentials: {
        select: {
          credentialId: true,
          changeStatus: true,
          confirmedAt: true,
          credential: { select: { id: true, name: true } },
          credentialChange: { select: { id: true, name: true } },
        },
        orderBy: { credential: { name: "asc" } },
      },
    },
  },
};

const eventDetailSelect = {
  ...eventSelect,
  schedules: {
    select: { ...eventSelect.schedules.select, songs: songSetSelect },
  },
};

function toAgendaEvent(row) {
  if (!row) return null;
  const { departments, schedules, ...event } = row;
  return {
    ...event,
    departments: departments.map(({ department, syncedSlots, leadMinutes }) => ({
      ...department,
      syncedSlots,
      leadMinutes,
    })),
    schedules: schedules.map(({ credentials, ...schedule }) => ({
      ...schedule,
      songs: schedule.songs ?? [],
      assignments: credentials,
      assigneeIds: credentials.map((assignment) => assignment.credentialId),
    })),
  };
}

export const agendaRepository = {
  async list({ from, until, publishedOnly }) {
    const rows = await prisma.agendaEvent.findMany({
      where: {
        endsAt: { gte: from },
        startsAt: { lt: until },
        ...(publishedOnly && { published: true }),
      },
      select: eventSelect,
      orderBy: [{ startsAt: "asc" }, { name: "asc" }],
    });
    return rows.map(toAgendaEvent);
  },

  listLiveStandaloneLiturgies() {
    return prisma.liturgy.findMany({
      where: {
        agendaEventId: null,
        timerStatus: { in: ["RUNNING", "PAUSED"] },
      },
      select: {
        id: true,
        name: true,
        startsAt: true,
        endsAt: true,
        timerStatus: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: [{ startsAt: "asc" }, { name: "asc" }],
    });
  },

  listPublished({ from, until }) {
    return prisma.agendaEvent.findMany({
      where: {
        published: true,
        endsAt: { gte: from },
        startsAt: { lt: until },
      },
      select: {
        id: true,
        name: true,
        description: true,
        location: true,
        startsAt: true,
        endsAt: true,
        times: true,
      },
      orderBy: [{ startsAt: "asc" }, { name: "asc" }],
    });
  },

  async findById(id) {
    return toAgendaEvent(
      await prisma.agendaEvent.findUnique({
        where: { id },
        select: eventSelect,
      }),
    );
  },

  async findDetailById(id) {
    return toAgendaEvent(
      await prisma.agendaEvent.findUnique({
        where: { id },
        select: eventDetailSelect,
      }),
    );
  },

  async create({ departmentIds, leadMinutesByDepartment = {}, ...data }) {
    const row = await prisma.agendaEvent.create({
      data: {
        ...data,
        departments: {
          create: departmentIds.map((departmentId) => ({
            departmentId,
            leadMinutes: leadMinutesByDepartment[departmentId] ?? 0,
          })),
        },
      },
      select: { id: true },
    });
    return row.id;
  },

  async update(
    id,
    {
      data,
      addDepartmentIds,
      removeDepartmentIds,
      dropScheduleIds,
      moves,
      scheduleTimeUpdates = [],
      syncedSlotsByDepartment,
      leadMinutesByDepartment = {},
    },
  ) {
    await prisma.$transaction(async (tx) => {
      if (dropScheduleIds.length > 0) {
        await tx.schedule.deleteMany({
          where: { id: { in: dropScheduleIds } },
        });
      }
      for (const move of moves) {
        await tx.credentialSchedule.deleteMany({
          where: { scheduleId: move.id },
        });
        await tx.notification.deleteMany({ where: { scheduleId: move.id } });
        await tx.schedule.update({
          where: { id: move.id },
          data: {
            scheduleAt: move.scheduleAt,
            ...(move.endsAt && { endsAt: move.endsAt }),
            ...(move.isMultiDay !== undefined && {
              isMultiDay: move.isMultiDay,
            }),
            ...(move.agendaSlot !== undefined && {
              agendaSlot: move.agendaSlot,
            }),
            published: false,
            attendanceNoticeSentAt: null,
          },
        });
      }
      for (const update of scheduleTimeUpdates) {
        await tx.schedule.update({
          where: { id: update.id },
          data: {
            scheduleAt: update.scheduleAt,
            ...(update.endsAt && { endsAt: update.endsAt }),
            ...(update.isMultiDay !== undefined && {
              isMultiDay: update.isMultiDay,
            }),
            ...(update.agendaSlot !== undefined && {
              agendaSlot: update.agendaSlot,
            }),
            attendanceNoticeSentAt: null,
          },
        });
      }
      if (removeDepartmentIds.length > 0) {
        await tx.agendaEventDepartment.deleteMany({
          where: {
            agendaEventId: id,
            departmentId: { in: removeDepartmentIds },
          },
        });
      }
      for (const [departmentId, syncedSlots] of Object.entries(
        syncedSlotsByDepartment,
      )) {
        await tx.agendaEventDepartment.update({
          where: {
            agendaEventId_departmentId: { agendaEventId: id, departmentId },
          },
          data: { syncedSlots },
        });
      }
      for (const [departmentId, leadMinutes] of Object.entries(
        leadMinutesByDepartment,
      )) {
        if (addDepartmentIds.includes(departmentId)) continue;
        await tx.agendaEventDepartment.update({
          where: {
            agendaEventId_departmentId: { agendaEventId: id, departmentId },
          },
          data: { leadMinutes },
        });
      }
      if (addDepartmentIds.length > 0) {
        await tx.agendaEventDepartment.createMany({
          data: addDepartmentIds.map((departmentId) => ({
            agendaEventId: id,
            departmentId,
            leadMinutes: leadMinutesByDepartment[departmentId] ?? 0,
          })),
          skipDuplicates: true,
        });
      }
      await tx.agendaEvent.update({ where: { id }, data });
    });
  },

  async delete(id, scheduleIds) {
    await prisma.$transaction([
      prisma.schedule.deleteMany({ where: { id: { in: scheduleIds } } }),
      prisma.agendaEvent.delete({ where: { id } }),
    ]);
  },

  async countExistingDepartments(ids) {
    return prisma.department.count({ where: { id: { in: ids } } });
  },

  listSchedulingCandidates({ from, until }) {
    return prisma.agendaEventDepartment.findMany({
      where: {
        agendaEvent: {
          published: true,
          endsAt: { gte: from },
          startsAt: { lt: until },
        },
      },
      select: {
        departmentId: true,
        syncedSlots: true,
        leadMinutes: true,
        agendaEvent: {
          select: {
            id: true,
            name: true,
            description: true,
            startsAt: true,
            endsAt: true,
            times: true,
          },
        },
      },
    });
  },

  async createSchedules(schedules, syncedSlotUpdates) {
    if (schedules.length === 0) return 0;
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.schedule.createMany({
        data: schedules,
        skipDuplicates: true,
      });
      for (const {
        agendaEventId,
        departmentId,
        syncedSlots,
      } of syncedSlotUpdates) {
        await tx.agendaEventDepartment.update({
          where: {
            agendaEventId_departmentId: { agendaEventId, departmentId },
          },
          data: { syncedSlots },
        });
      }
      return count;
    });
  },

  async deleteBefore(date) {
    const { count } = await prisma.agendaEvent.deleteMany({
      where: { endsAt: { lt: date } },
    });
    return count;
  },
};
