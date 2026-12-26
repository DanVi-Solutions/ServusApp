import { prisma } from "../../config/database.js";
import { overlaps } from "../schedules/schedules.overlap.js";
import { computeAllSubScheduleEndUpdates } from "../schedules/schedules.subschedules.js";
import { canMergeConflict, mergesIntoMultiDay, stillOverlaps } from "./agenda.conflicts.js";
import { songSetSelect } from "../songs/songs.summary.js";

const conflictScheduleSelect = {
  id: true,
  name: true,
  description: true,
  scheduleAt: true,
  endsAt: true,
  isMultiDay: true,
  published: true,
  agendaEventId: true,
  agendaSlot: true,
  selfSignup: true,
  volunteersNeeded: true,
  department: { select: { id: true, name: true, hasSongs: true } },
  credentials: { select: { confirmedAt: true, changeStatus: true } },
  _count: { select: { songs: true } },
  subSchedules: {
    select: {
      id: true,
      published: true,
      credentials: { select: { confirmedAt: true, changeStatus: true } },
      _count: { select: { songs: true } },
    },
  },
};

const conflictPeriodSelect = {
  id: true,
  name: true,
  scheduleAt: true,
  endsAt: true,
  isMultiDay: true,
  subSchedules: {
    select: { id: true, scheduleAt: true, endsAt: true },
    orderBy: { scheduleAt: "asc" },
  },
};

async function discardSettledConflictNotifications(tx, agendaScheduleIds) {
  const periodSelect = { select: { scheduleAt: true, endsAt: true } };
  const pending = await tx.agendaScheduleConflict.findMany({
    where: { status: "PENDING", agendaScheduleId: { in: agendaScheduleIds } },
    select: {
      agendaScheduleId: true,
      agendaSchedule: periodSelect,
      manualSchedule: periodSelect,
    },
  });
  const disputedIds = new Set(pending.filter(stillOverlaps).map((conflict) => conflict.agendaScheduleId));
  await tx.notification.deleteMany({
    where: {
      scheduleId: { in: agendaScheduleIds.filter((id) => !disputedIds.has(id)) },
      type: "AGENDA_SCHEDULE_CONFLICT",
    },
  });
}

async function transferScheduleContent(tx, source, target, state) {
  const existingByCredential = state?.byCredential ?? new Map(target.credentials.map((row) => [row.credentialId, row]));
  const existingIds = [...existingByCredential.keys()];

  await tx.credentialSchedule.updateMany({
    where: {
      scheduleId: source.id,
      ...(existingIds.length > 0 && {
        credentialId: { notIn: existingIds },
      }),
    },
    data: { scheduleId: target.id },
  });

  for (const sourceRow of source.credentials) {
    const targetRow = existingByCredential.get(sourceRow.credentialId);
    if (!targetRow) {
      existingByCredential.set(sourceRow.credentialId, {
        ...sourceRow,
        scheduleId: target.id,
      });
      continue;
    }

    const patch = {};
    if (!targetRow.confirmedAt && sourceRow.confirmedAt) {
      patch.confirmedAt = sourceRow.confirmedAt;
    }
    if (!targetRow.checkedInAt && sourceRow.checkedInAt) {
      patch.checkedInAt = sourceRow.checkedInAt;
    }
    if (!targetRow.reminderSentAt && sourceRow.reminderSentAt) {
      patch.reminderSentAt = sourceRow.reminderSentAt;
    }
    if (!targetRow.checkInReminderSentAt && sourceRow.checkInReminderSentAt) {
      patch.checkInReminderSentAt = sourceRow.checkInReminderSentAt;
    }
    if (targetRow.changeStatus === "NONE" && sourceRow.changeStatus !== "NONE") {
      patch.changeStatus = sourceRow.changeStatus;
      patch.credentialChangeId = sourceRow.credentialChangeId;
    }

    if (Object.keys(patch).length > 0) {
      await tx.credentialSchedule.update({
        where: { id: targetRow.id },
        data: patch,
      });
      Object.assign(targetRow, patch);
    }
  }

  if (source.songs.length > 0) {
    const hasTargetSongs = state ? state.songCount > 0 : target.songs.length > 0;
    if (!hasTargetSongs) {
      await tx.scheduleSong.updateMany({
        where: { scheduleId: source.id },
        data: { scheduleId: target.id },
      });
      if (state) {
        state.songCount = source.songs.length;
        state.maxSongPosition = Math.max(...source.songs.map((song) => song.position));
      }
    } else {
      const offset = (state ? state.maxSongPosition : Math.max(...target.songs.map((song) => song.position))) + 1;
      for (const song of source.songs) {
        await tx.scheduleSong.update({
          where: { id: song.id },
          data: {
            scheduleId: target.id,
            position: song.position + offset,
          },
        });
      }
      if (state) {
        state.songCount += source.songs.length;
        state.maxSongPosition = offset + Math.max(...source.songs.map((song) => song.position));
      }
    }
  }

  const groupedNotices = await tx.notificationSchedule.findMany({ where: { scheduleId: source.id } });
  await tx.notificationSchedule.createMany({
    data: groupedNotices.map(({ notificationId }) => ({ notificationId, scheduleId: target.id })),
    skipDuplicates: true,
  });

  await tx.notification.updateMany({
    where: {
      scheduleId: source.id,
      type: { not: "AGENDA_SCHEDULE_CONFLICT" },
    },
    data: { scheduleId: target.id },
  });
}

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

  async findManyByIds(ids) {
    const rows = await prisma.agendaEvent.findMany({ where: { id: { in: ids } }, select: eventSelect });
    return rows.map(toAgendaEvent);
  },

  async publishMany(ids) {
    const rows = await prisma.agendaEvent.updateManyAndReturn({
      where: { id: { in: ids }, published: false },
      data: { published: true },
      select: { id: true },
    });
    return rows.map(({ id }) => id);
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
    const hasRelatedChanges =
      dropScheduleIds.length > 0 ||
      moves.length > 0 ||
      scheduleTimeUpdates.length > 0 ||
      removeDepartmentIds.length > 0 ||
      addDepartmentIds.length > 0 ||
      Object.keys(syncedSlotsByDepartment).length > 0 ||
      Object.keys(leadMinutesByDepartment).length > 0;

    if (!hasRelatedChanges) {
      await prisma.agendaEvent.update({ where: { id }, data });
      return;
    }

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
        await tx.notificationSchedule.deleteMany({ where: { scheduleId: move.id } });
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
      for (const [departmentId, syncedSlots] of Object.entries(syncedSlotsByDepartment)) {
        await tx.agendaEventDepartment.update({
          where: {
            agendaEventId_departmentId: { agendaEventId: id, departmentId },
          },
          data: { syncedSlots },
        });
      }
      for (const [departmentId, leadMinutes] of Object.entries(leadMinutesByDepartment)) {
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

  listSchedulingCandidates({ from, until, agendaEventId, agendaEventIds }) {
    return prisma.agendaEventDepartment.findMany({
      where: {
        ...(agendaEventId && { agendaEventId }),
        ...(agendaEventIds && { agendaEventId: { in: agendaEventIds } }),
        syncedSlots: { isEmpty: true },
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
      orderBy: [{ agendaEventId: "asc" }, { departmentId: "asc" }],
    });
  },

  async createSchedules(schedules, syncedSlotUpdates = []) {
    if (schedules.length === 0) return 0;

    const groupedUpdates = new Map();
    for (const { agendaEventId, departmentId, syncedSlots } of syncedSlotUpdates) {
      const key = `${agendaEventId}|${syncedSlots.join(",")}`;
      const existing = groupedUpdates.get(key);
      if (existing) {
        existing.departmentIds.push(departmentId);
      } else {
        groupedUpdates.set(key, {
          agendaEventId,
          syncedSlots,
          departmentIds: [departmentId],
        });
      }
    }

    const updateOps = [...groupedUpdates.values()].map(({ agendaEventId, syncedSlots, departmentIds }) =>
      prisma.agendaEventDepartment.updateMany({
        where: {
          agendaEventId,
          departmentId: { in: departmentIds },
        },
        data: { syncedSlots },
      }),
    );

    const [created] = await prisma.$transaction([
      prisma.schedule.createMany({
        data: schedules,
        skipDuplicates: true,
      }),
      ...updateOps,
    ]);
    return created.count;
  },

  async deleteBefore(date) {
    const { count } = await prisma.agendaEvent.deleteMany({
      where: { endsAt: { lt: date } },
    });
    return count;
  },

  async registerScheduleConflicts({ agendaEventIds, departmentIds: onlyDepartmentIds, now = new Date() } = {}) {
    if (Array.isArray(agendaEventIds) && agendaEventIds.length === 0) return [];

    const agendaSchedules = await prisma.schedule.findMany({
      where: {
        agendaEventId: Array.isArray(agendaEventIds) ? { in: agendaEventIds } : { not: null },
        ...(onlyDepartmentIds && { departmentId: { in: onlyDepartmentIds } }),
        parentScheduleId: null,
        endsAt: { gt: now },
      },
      select: {
        id: true,
        name: true,
        departmentId: true,
        scheduleAt: true,
        endsAt: true,
      },
    });
    if (agendaSchedules.length === 0) return [];

    const departmentIds = [...new Set(agendaSchedules.map((schedule) => schedule.departmentId))];
    const minStart = Math.min(...agendaSchedules.map((schedule) => schedule.scheduleAt.getTime()));
    const maxEnd = Math.max(...agendaSchedules.map((schedule) => schedule.endsAt.getTime()));

    const manualSchedules = await prisma.schedule.findMany({
      where: {
        departmentId: { in: departmentIds },
        agendaEventId: null,
        parentScheduleId: null,
        scheduleAt: { lt: new Date(maxEnd) },
        endsAt: { gt: new Date(Math.max(now.getTime(), minStart)) },
      },
      select: {
        id: true,
        departmentId: true,
        scheduleAt: true,
        endsAt: true,
      },
    });
    if (manualSchedules.length === 0) return [];

    const pairs = [];
    for (const agenda of agendaSchedules) {
      for (const manual of manualSchedules) {
        if (manual.departmentId === agenda.departmentId && overlaps(agenda, manual)) {
          pairs.push({
            departmentId: agenda.departmentId,
            agendaScheduleId: agenda.id,
            manualScheduleId: manual.id,
          });
        }
      }
    }
    if (pairs.length === 0) return [];

    return prisma.agendaScheduleConflict.createManyAndReturn({
      data: pairs,
      skipDuplicates: true,
      select: {
        id: true,
        departmentId: true,
        agendaSchedule: {
          select: {
            id: true,
            name: true,
            scheduleAt: true,
            endsAt: true,
            department: { select: { id: true, name: true } },
          },
        },
        manualSchedule: {
          select: {
            id: true,
            name: true,
            scheduleAt: true,
            endsAt: true,
          },
        },
      },
    });
  },

  async listPendingScheduleConflicts({ departmentIds, now = new Date() } = {}) {
    if (Array.isArray(departmentIds) && departmentIds.length === 0) return [];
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
        id: true,
        departmentId: true,
        status: true,
        createdAt: true,
        agendaSchedule: { select: conflictScheduleSelect },
        manualSchedule: { select: conflictScheduleSelect },
      },
      orderBy: [{ agendaSchedule: { scheduleAt: "asc" } }, { createdAt: "asc" }],
    });
    return pending.filter(stillOverlaps);
  },

  findScheduleConflictById(id) {
    return prisma.agendaScheduleConflict.findUnique({
      where: { id },
      select: {
        id: true,
        departmentId: true,
        status: true,
        agendaScheduleId: true,
        manualScheduleId: true,
        agendaSchedule: { select: conflictPeriodSelect },
        manualSchedule: { select: conflictPeriodSelect },
      },
    });
  },

  async keepBothScheduleConflict(id, resolvedById, resolvedAt = new Date()) {
    return prisma.$transaction(async (tx) => {
      const [resolved] = await tx.agendaScheduleConflict.updateManyAndReturn({
        where: { id, status: "PENDING" },
        data: { status: "KEPT_BOTH", resolvedAt, resolvedById },
        select: { agendaScheduleId: true },
      });
      if (!resolved) return false;
      await discardSettledConflictNotifications(tx, [resolved.agendaScheduleId]);
      return true;
    });
  },

  async mergeScheduleConflict(conflict) {
    return prisma.$transaction(async (tx) => {
      const includeWithSubs = {
        credentials: true,
        songs: { select: { id: true, position: true } },
        subSchedules: {
          include: {
            credentials: true,
            songs: { select: { id: true, position: true } },
          },
        },
      };

      const [agendaSchedule, manualSchedule] = await Promise.all([
        tx.schedule.findUnique({
          where: { id: conflict.agendaScheduleId },
          include: includeWithSubs,
        }),
        tx.schedule.findUnique({
          where: { id: conflict.manualScheduleId },
          include: includeWithSubs,
        }),
      ]);
      if (!agendaSchedule || !manualSchedule) return false;
      if (!canMergeConflict({ agendaSchedule, manualSchedule })) return false;

      const agendaState = {
        byCredential: new Map(agendaSchedule.credentials.map((row) => [row.credentialId, row])),
        songCount: agendaSchedule.songs.length,
        maxSongPosition:
          agendaSchedule.songs.length > 0 ? Math.max(...agendaSchedule.songs.map((song) => song.position)) : -1,
      };

      await transferScheduleContent(tx, manualSchedule, agendaSchedule, agendaState);

      const manualHasSubSchedules = manualSchedule.subSchedules.length > 0;
      const shouldBeMultiDay = mergesIntoMultiDay(agendaSchedule, manualSchedule);

      if (manualHasSubSchedules && shouldBeMultiDay) {
        const agendaSubsByStart = new Map(agendaSchedule.subSchedules.map((sub) => [sub.scheduleAt.getTime(), sub]));

        for (const manualSub of manualSchedule.subSchedules) {
          const matchingAgendaSub = agendaSubsByStart.get(manualSub.scheduleAt.getTime());
          if (matchingAgendaSub) {
            await transferScheduleContent(tx, manualSub, matchingAgendaSub);
            if (!matchingAgendaSub.published && manualSub.published) {
              await tx.schedule.update({
                where: { id: matchingAgendaSub.id },
                data: { published: true },
              });
            }
          } else {
            await tx.schedule.update({
              where: { id: manualSub.id },
              data: {
                parentScheduleId: agendaSchedule.id,
                agendaEventId: agendaSchedule.agendaEventId,
                agendaSlot: null,
                name: agendaSchedule.name,
              },
            });
          }
        }

        const updatedSubs = await tx.schedule.findMany({
          where: { parentScheduleId: agendaSchedule.id },
          select: { id: true, scheduleAt: true, endsAt: true },
        });
        const endUpdates = computeAllSubScheduleEndUpdates(agendaSchedule, updatedSubs);
        for (const { id: subId, endsAt } of endUpdates) {
          await tx.schedule.update({
            where: { id: subId },
            data: { endsAt },
          });
        }
      } else if (manualHasSubSchedules) {
        for (const manualSub of manualSchedule.subSchedules) {
          await transferScheduleContent(tx, manualSub, agendaSchedule, agendaState);
        }
      }

      const conflictsOfManual = await tx.agendaScheduleConflict.findMany({
        where: { manualScheduleId: manualSchedule.id },
        select: { agendaScheduleId: true },
      });
      await tx.schedule.delete({ where: { id: manualSchedule.id } });
      await discardSettledConflictNotifications(tx, [
        ...new Set([agendaSchedule.id, ...conflictsOfManual.map((each) => each.agendaScheduleId)]),
      ]);

      const anySubPublished = manualSchedule.subSchedules.some((sub) => sub.published);
      const keepRecurringLink =
        !shouldBeMultiDay &&
        manualSchedule.recurringEventId &&
        !agendaSchedule.recurringEventId &&
        manualSchedule.scheduleAt.getTime() === agendaSchedule.scheduleAt.getTime();

      await tx.schedule.update({
        where: { id: agendaSchedule.id },
        data: {
          published: agendaSchedule.published || manualSchedule.published || anySubPublished,
          isMultiDay: shouldBeMultiDay,
          ...(shouldBeMultiDay
            ? { selfSignup: false, volunteersNeeded: null }
            : {
                selfSignup: manualSchedule.selfSignup,
                volunteersNeeded: manualSchedule.volunteersNeeded ?? agendaSchedule.volunteersNeeded,
              }),
          requireCheckInQr: manualSchedule.requireCheckInQr,
          attendanceNoticeSentAt: agendaSchedule.attendanceNoticeSentAt ?? manualSchedule.attendanceNoticeSentAt,
          ...(keepRecurringLink && {
            recurringEventId: manualSchedule.recurringEventId,
          }),
        },
      });

      return true;
    });
  },
};
