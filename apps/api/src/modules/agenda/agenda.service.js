import {
  assertCanManageSchedulesOf,
  managedScheduleDepartmentIds,
  participatesIn,
} from "../../shared/auth/departmentAccess.js";
import { hasScheduleManagementRole, isAdmin } from "../../shared/auth/roles.js";
import { AppError } from "../../shared/errors/AppError.js";
import {
  scheduleAtForSlot,
  slotInstant,
} from "../../shared/time/agendaSlots.js";
import {
  agendaCycleRange,
  agendaWindow,
  assertInsideAgendaWindow,
} from "../../shared/time/agendaWindow.js";
import { isInsideWindow } from "../../shared/time/scheduleWindow.js";
import { localDateOf, localTimeOf } from "../../shared/time/zonedTime.js";
import { messages } from "../notifications/notifications.messages.js";
import { notifier as defaultNotifier } from "../notifications/notifications.notifier.js";
import { notificationsRepository } from "../notifications/notifications.repository.js";
import { scheduleAgendaEvents } from "./agenda.jobs.js";
import {
  assertCanEditAgenda,
  assertCanIndicateDepartments,
  assertUpcoming,
  canEditAgenda,
} from "./agenda.policy.js";
import { agendaRepository } from "./agenda.repository.js";
import { staffingOf } from "./agenda.staffing.js";
import { songSetsOf } from "../songs/songs.summary.js";
import { schedulesRepository } from "../schedules/schedules.repository.js";
import { dropAssigneesBookedNearby } from "../schedules/schedules.reschedule.js";
import {
  computeAllSubScheduleEndUpdates,
  fitsParentPeriod,
  shiftLocalDays,
} from "../schedules/schedules.subschedules.js";

const difference = (list, other) =>
  list.filter((item) => !other.includes(item));
const sameList = (a, b) =>
  a.length === b.length && a.every((item, index) => item === b[index]);

const daysBetween = (fromIso, toIso) =>
  Temporal.PlainDate.from(fromIso).until(Temporal.PlainDate.from(toIso)).days;

const leadsFor = (departmentIds, leadMinutesByDepartment) =>
  Object.fromEntries(
    departmentIds.map((departmentId) => [
      departmentId,
      leadMinutesByDepartment[departmentId] ?? 0,
    ]),
  );

const canSeeStaffingOf = (auth, departmentId) =>
  Boolean(auth) &&
  canEditAgenda(auth) &&
  (isAdmin(auth) || participatesIn(auth, departmentId));

const canReviewConflicts = (actor) =>
  isAdmin(actor) || hasScheduleManagementRole(actor.role);

function assertCanReviewConflicts(actor) {
  if (!canReviewConflicts(actor)) {
    throw AppError.forbidden(
      "Apenas responsáveis pelas escalas, líderes e administradores podem revisar conflitos",
    );
  }
}

function presentConflictSchedule(schedule) {
  const subSchedules = schedule.subSchedules ?? [];
  const allCredentials = [
    ...(schedule.credentials ?? []),
    ...subSchedules.flatMap((sub) => sub.credentials ?? []),
  ];
  const active = allCredentials.filter(
    (row) => row.changeStatus !== "DECLINED",
  );
  const confirmed = active.filter((row) => row.confirmedAt != null);
  const songsCount =
    (schedule._count?.songs ?? 0) +
    subSchedules.reduce((total, sub) => total + (sub._count?.songs ?? 0), 0);
  return {
    id: schedule.id,
    name: schedule.name,
    description: schedule.description ?? null,
    scheduleAt: schedule.scheduleAt,
    endsAt: schedule.endsAt,
    isMultiDay: Boolean(schedule.isMultiDay),
    subSchedulesCount: subSchedules.length,
    published: Boolean(schedule.published),
    agendaEventId: schedule.agendaEventId ?? null,
    agendaSlot: schedule.agendaSlot ?? null,
    selfSignup: Boolean(schedule.selfSignup),
    volunteersNeeded: schedule.volunteersNeeded ?? null,
    assignedCount: active.length,
    confirmedCount: confirmed.length,
    songsCount,
    department: schedule.department,
  };
}

function present(event, auth) {
  const scheduledDepartmentIds = new Set(
    event.schedules.map((schedule) => schedule.department.id),
  );
  const date = localDateOf(event.startsAt);
  const endsAt = event.endsAt ?? event.startsAt;
  const endDate = localDateOf(endsAt);
  const startTime = localTimeOf(event.startsAt);
  const endTime = localTimeOf(endsAt);

  return {
    id: event.id,
    name: event.name,
    description: event.description,
    location: event.location,
    date,
    endDate,
    startTime,
    endTime,
    isMultiDay: endDate > date,
    times: event.times?.length ? event.times : [startTime],
    startsAt: event.startsAt,
    endsAt,
    published: event.published,
    liturgyLive:
      event.liturgy?.timerStatus === "RUNNING" ||
      event.liturgy?.timerStatus === "PAUSED",
    createdBy: event.createdBy,
    departments: event.departments.map(({ id, name, leadMinutes }) => ({
      id,
      name,
      scheduled: scheduledDepartmentIds.has(id),
      leadMinutes: leadMinutes ?? 0,
      ...(canSeeStaffingOf(auth, id) && { staffing: staffingOf(event, id) }),
    })),
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
}

export function createAgendaService({
  repository = agendaRepository,
  notifier = defaultNotifier,
  recipients = notificationsRepository,
  schedules = schedulesRepository,
} = {}) {
  async function findEvent(id) {
    const event = await repository.findById(id);
    if (!event) throw AppError.notFound("Evento não encontrado na agenda");
    return event;
  }

  async function assertDepartmentsExist(departmentIds) {
    if (departmentIds.length === 0) return;
    if (
      (await repository.countExistingDepartments(departmentIds)) !==
      departmentIds.length
    ) {
      throw AppError.notFound("Um ou mais ministérios não existem");
    }
  }

  function assertLeadFits(date, time, leadMinutes, now = new Date()) {
    if (!leadMinutes) return;
    const start = scheduleAtForSlot(date, time, { leadMinutes });
    if (start.getTime() <= now.getTime()) {
      throw AppError.unprocessable(
        `Com ${leadMinutes} minutos de antecedência, a escala começaria antes do horário atual. Diminua a antecedência ou escolha um horário mais tarde.`,
      );
    }
  }

  async function warnAssignees(schedulesList, buildMessage, except) {
    for (const schedule of schedulesList) {
      if (!schedule.published || schedule.assigneeIds.length === 0) continue;
      await notifier.to(schedule.assigneeIds, buildMessage(schedule), {
        except,
      });
    }
  }

  async function announceToManagers(event, departmentIds, except) {
    const departments = event.departments.filter(({ id }) =>
      departmentIds.includes(id),
    );
    if (!event.published || departments.length === 0) return;

    await notifier.safely(async () => {
      const departmentNamesByManager = new Map();
      for (const { id, name } of departments) {
        for (const managerId of await recipients.scheduleManagersOf(id)) {
          const names = departmentNamesByManager.get(managerId) ?? [];
          departmentNamesByManager.set(managerId, [...names, name]);
        }
      }
      await notifier.send(
        [...departmentNamesByManager].map(([credentialId, names]) => ({
          credentialId,
          message: messages.agendaEventPublished(event, names),
        })),
        { except },
      );
    });
  }

  function planDepartments(auth, current, departmentIds) {
    if (!departmentIds) return { added: [], removed: [] };
    const currentIds = current.departments.map((department) => department.id);
    const added = difference(departmentIds, currentIds);
    const removed = difference(currentIds, departmentIds);
    assertCanIndicateDepartments(auth, [...added, ...removed]);
    return { added, removed };
  }

  return {
    window(auth) {
      const window = agendaWindow();
      return {
        cycleYear: window.cycleYear,
        cycles: window.cycles,
        lastEditableDay: window.lastEditableDay,
        nextReleaseOn: window.nextReleaseOn,
        canEdit: canEditAgenda(auth),
      };
    },

    async publicAgenda() {
      const window = agendaWindow();
      const events = await repository.listPublished({
        from: window.visibleFrom,
        until: window.editableUntil,
      });
      return {
        cycleYear: window.cycleYear,
        cycles: window.cycles,
        lastEditableDay: window.lastEditableDay,
        events,
      };
    },

    async list(auth, { year } = {}) {
      const window = agendaWindow();
      const range = year
        ? agendaCycleRange(year)
        : { from: window.visibleFrom, until: window.editableUntil };
      return (
        await repository.list({ ...range, publishedOnly: !canEditAgenda(auth) })
      ).map((event) => present(event, auth));
    },

    async listLiveStandalonePrograms() {
      const rows = (await repository.listLiveStandaloneLiturgies?.()) ?? [];
      return rows.map((row) => {
        const startsAt = row.startsAt;
        const endsAt = row.endsAt ?? row.startsAt;
        const date = localDateOf(startsAt);
        const endDate = localDateOf(endsAt);
        return {
          id: row.id,
          name: row.name,
          date,
          endDate,
          startTime: localTimeOf(startsAt),
          endTime: localTimeOf(endsAt),
          isMultiDay: endDate > date,
          startsAt,
          endsAt,
          liturgyLive: true,
          isStandaloneLiturgy: true,
        };
      });
    },

    async getById(auth, id) {
      const event = await repository.findDetailById(id);
      if (!event || (!event.published && !canEditAgenda(auth))) {
        throw AppError.notFound("Evento não encontrado na agenda");
      }
      return { ...present(event, auth), songSets: songSetsOf(event.schedules) };
    },

    async create(
      auth,
      {
        departmentIds,
        leadMinutesByDepartment,
        date,
        endDate: rawEndDate,
        startTime,
        endTime,
        ...data
      },
    ) {
      assertCanEditAgenda(auth);
      const endDate = rawEndDate ?? date;
      if (endDate < date) {
        throw AppError.unprocessable(
          "A data de término não pode ser anterior à data de início",
        );
      }
      const startsAt = slotInstant(date, startTime);
      const endsAt = slotInstant(endDate, endTime);
      if (endsAt <= startsAt) {
        throw AppError.unprocessable(
          "O horário de término deve ser posterior ao início do evento",
        );
      }
      assertInsideAgendaWindow(startsAt);
      assertInsideAgendaWindow(endsAt);
      const leads = leadsFor(departmentIds, leadMinutesByDepartment ?? {});
      for (const leadMinutes of Object.values(leads)) {
        assertLeadFits(date, startTime, leadMinutes);
      }
      assertCanIndicateDepartments(auth, departmentIds);
      await assertDepartmentsExist(departmentIds);

      const id = await repository.create({
        ...data,
        startsAt,
        endsAt,
        times: [startTime],
        departmentIds,
        leadMinutesByDepartment: leads,
        createdById: auth.id,
      });
      if (data.published) {
        await scheduleAgendaEvents({
          repository,
          agendaEventId: id,
          notifier,
          recipients,
        });
      }
      const event = await findEvent(id);
      await announceToManagers(event, departmentIds, auth.id);
      return present(event, auth);
    },

    async update(
      auth,
      id,
      {
        departmentIds,
        leadMinutesByDepartment = {},
        date,
        endDate,
        startTime,
        endTime,
        ...data
      },
    ) {
      assertCanEditAgenda(auth);
      const current = await findEvent(id);
      const currentEndsAt = current.endsAt ?? current.startsAt;
      assertUpcoming(currentEndsAt);
      if (current.published && data.published === false) {
        throw AppError.conflict(
          "Um evento publicado não volta para rascunho: cancele-o se ele não for mais acontecer",
        );
      }

      const currentDate = localDateOf(current.startsAt);
      const currentEndDate = localDateOf(currentEndsAt);
      const currentStartTime = localTimeOf(current.startsAt);
      const currentEndTime = localTimeOf(currentEndsAt);

      const nextDate = date ?? currentDate;
      const nextEndDate =
        endDate ??
        (date && currentEndDate === currentDate ? date : currentEndDate);
      const nextStartTime = startTime ?? currentStartTime;
      const nextEndTime = endTime ?? currentEndTime;

      if (nextEndDate < nextDate) {
        throw AppError.unprocessable(
          "A data de término não pode ser anterior à data de início",
        );
      }

      const nextStartsAt = slotInstant(nextDate, nextStartTime);
      const nextEndsAt = slotInstant(nextEndDate, nextEndTime);
      if (nextEndsAt <= nextStartsAt) {
        throw AppError.unprocessable(
          "O horário de término deve ser posterior ao início do evento",
        );
      }

      const startDateChanged = nextDate !== currentDate;
      const dateChanged = startDateChanged || nextEndDate !== currentEndDate;
      const startTimeChanged = nextStartTime !== currentStartTime;
      const timesChanged =
        startTimeChanged || nextEndTime !== currentEndTime;

      if (dateChanged || timesChanged) {
        assertInsideAgendaWindow(nextStartsAt);
        assertInsideAgendaWindow(nextEndsAt);
      }

      const { added, removed } = planDepartments(auth, current, departmentIds);
      await assertDepartmentsExist(added);

      const finalDepartmentIds =
        departmentIds ?? current.departments.map((department) => department.id);
      const currentLeadOf = (departmentId) =>
        current.departments.find((department) => department.id === departmentId)
          ?.leadMinutes ?? 0;
      const leadChanges = {};
      for (const [departmentId, leadMinutes] of Object.entries(
        leadMinutesByDepartment,
      )) {
        if (!finalDepartmentIds.includes(departmentId)) continue;
        if (
          added.includes(departmentId) ||
          leadMinutes !== currentLeadOf(departmentId)
        ) {
          leadChanges[departmentId] = leadMinutes;
        }
      }
      assertCanIndicateDepartments(
        auth,
        Object.keys(leadChanges).filter(
          (departmentId) => !added.includes(departmentId),
        ),
      );
      const nextLeadOf = (departmentId) =>
        leadChanges[departmentId] ?? currentLeadOf(departmentId);
      for (const departmentId of finalDepartmentIds) {
        if (
          departmentId in leadChanges ||
          startDateChanged ||
          startTimeChanged
        ) {
          assertLeadFits(nextDate, nextStartTime, nextLeadOf(departmentId));
        }
      }

      const nextIsMultiDay = nextEndDate > nextDate;
      const dayShift = daysBetween(currentDate, nextDate);
      const cancelledSchedules = current.schedules.filter((schedule) =>
        removed.includes(schedule.department.id),
      );
      const keptParents = current.schedules.filter(
        (schedule) =>
          !removed.includes(schedule.department.id) &&
          !schedule.parentScheduleId,
      );
      const subSchedulesOf = (parentId) =>
        current.schedules.filter(
          (schedule) => schedule.parentScheduleId === parentId,
        );

      const moves = [];
      const dropped = [];
      const scheduleTimeUpdates = [];
      const cancelledSubSchedules = [];
      const parentsWithSubSchedules = [];

      for (const schedule of keptParents) {
        const departmentId = schedule.department.id;
        if (!dateChanged && !timesChanged && !(departmentId in leadChanges))
          continue;

        const autoScheduleAt = scheduleAtForSlot(nextDate, nextStartTime, {
          leadMinutes: nextLeadOf(departmentId),
        });
        const keepsSubSchedules = schedule.isMultiDay && nextIsMultiDay;
        let targetStart = autoScheduleAt;

        if (startDateChanged) {
          if (!isInsideWindow(autoScheduleAt) && !isInsideWindow(nextEndsAt)) {
            dropped.push(schedule);
            continue;
          }
          moves.push({
            id: schedule.id,
            scheduleAt: autoScheduleAt,
            endsAt: nextEndsAt,
            isMultiDay: keepsSubSchedules,
            agendaSlot: nextStartTime,
          });
        } else {
          const previousAuto = scheduleAtForSlot(
            currentDate,
            currentStartTime,
            { leadMinutes: currentLeadOf(departmentId) },
          );
          targetStart =
            schedule.scheduleAt.getTime() === previousAuto.getTime()
              ? autoScheduleAt
              : schedule.scheduleAt;
          if (isInsideWindow(targetStart) || isInsideWindow(nextEndsAt)) {
            scheduleTimeUpdates.push({
              id: schedule.id,
              scheduleAt: targetStart,
              endsAt: nextEndsAt,
              isMultiDay: keepsSubSchedules,
              agendaSlot: nextStartTime,
            });
          } else {
            targetStart = schedule.scheduleAt;
          }
        }

        const nextParent = { scheduleAt: targetStart, endsAt: nextEndsAt };
        const subSchedules = subSchedulesOf(schedule.id);
        if (subSchedules.length > 0 && keepsSubSchedules) {
          parentsWithSubSchedules.push(schedule.id);
        }
        for (const sub of subSchedules) {
          const shiftedStart = shiftLocalDays(sub.scheduleAt, dayShift);
          if (
            !keepsSubSchedules ||
            !fitsParentPeriod(nextParent, shiftedStart)
          ) {
            cancelledSubSchedules.push(sub);
          } else if (startDateChanged) {
            moves.push({
              id: sub.id,
              scheduleAt: shiftedStart,
              endsAt: shiftLocalDays(sub.endsAt, dayShift),
            });
          }
        }
      }

      const syncedSlotsByDepartment = {};
      for (const department of current.departments) {
        if (removed.includes(department.id)) continue;
        const wasDropped = dropped.some(
          (schedule) => schedule.department.id === department.id,
        );
        const nextSynced = wasDropped
          ? []
          : department.syncedSlots.length > 0
            ? [nextStartTime]
            : [];
        if (!sameList(nextSynced, department.syncedSlots))
          syncedSlotsByDepartment[department.id] = nextSynced;
      }

      await repository.update(id, {
        data: {
          ...data,
          ...((dateChanged || timesChanged) && {
            startsAt: nextStartsAt,
            endsAt: nextEndsAt,
            times: [nextStartTime],
          }),
        },
        addDepartmentIds: added,
        removeDepartmentIds: removed,
        dropScheduleIds: [
          ...cancelledSchedules,
          ...dropped,
          ...cancelledSubSchedules,
        ].map((schedule) => schedule.id),
        moves,
        scheduleTimeUpdates,
        syncedSlotsByDepartment,
        leadMinutesByDepartment: leadChanges,
      });

      for (const parentId of parentsWithSubSchedules) {
        const parent = await schedules.findById(parentId);
        if (!parent) continue;
        await schedules.updateSubScheduleEnds(
          computeAllSubScheduleEndUpdates(
            parent,
            await schedules.listSubSchedulesOf(parentId),
          ),
        );
      }

      for (const { id: scheduleId } of scheduleTimeUpdates) {
        await schedules.resetAfterReschedule(scheduleId);
        const schedule = await schedules.findById(scheduleId);
        if (!schedule || schedule.isMultiDay) continue;
        const droppedAssignees = await dropAssigneesBookedNearby(schedule, {
          repository: schedules,
          notifier,
          except: auth.id,
        });
        if (!schedule.published) continue;
        const removedIds = new Set(
          droppedAssignees.map(({ credential }) => credential.id),
        );
        const remainingIds = schedule.assignments
          .map((assignment) => assignment.credential.id)
          .filter((credentialId) => !removedIds.has(credentialId));
        await notifier.to(remainingIds, messages.scheduleMoved(schedule), {
          except: auth.id,
        });
      }
      await warnAssignees(
        cancelledSchedules,
        messages.scheduleCancelled,
        auth.id,
      );
      const now = new Date();
      await warnAssignees(
        cancelledSubSchedules.filter((sub) => sub.scheduleAt > now),
        messages.scheduleCancelled,
        auth.id,
      );
      if (startDateChanged) {
        const cancelledIds = new Set(
          cancelledSubSchedules.map((schedule) => schedule.id),
        );
        await warnAssignees(
          current.schedules.filter(
            (schedule) =>
              !removed.includes(schedule.department.id) &&
              !cancelledIds.has(schedule.id),
          ),
          (schedule) => messages.agendaEventMoved(schedule, nextStartsAt),
          auth.id,
        );
      }
      if (data.published ?? current.published) {
        await scheduleAgendaEvents({
          repository,
          agendaEventId: id,
          notifier,
          recipients,
        });
      }
      const event = await findEvent(id);
      await announceToManagers(
        event,
        current.published ? added : finalDepartmentIds,
        auth.id,
      );
      return present(event, auth);
    },

    async delete(auth, id) {
      assertCanEditAgenda(auth);
      const current = await findEvent(id);
      await repository.delete(
        id,
        current.schedules.map((schedule) => schedule.id),
      );
      const now = new Date();
      const upcomingSchedules = current.schedules.filter(
        (schedule) => schedule.scheduleAt > now,
      );
      await warnAssignees(
        upcomingSchedules,
        messages.agendaEventCancelled,
        auth.id,
      );
    },

    async listScheduleConflicts(auth) {
      assertCanReviewConflicts(auth);
      const departmentIds = isAdmin(auth)
        ? null
        : managedScheduleDepartmentIds(auth);
      const rows = await repository.listPendingScheduleConflicts({
        departmentIds,
      });
      return rows.map((row) => ({
        id: row.id,
        department: row.agendaSchedule.department,
        createdAt: row.createdAt,
        agendaSchedule: presentConflictSchedule(row.agendaSchedule),
        manualSchedule: presentConflictSchedule(row.manualSchedule),
      }));
    },

    async resolveScheduleConflicts(auth, { resolutions }) {
      assertCanReviewConflicts(auth);
      let merged = 0;
      let keptBoth = 0;

      for (const { conflictId, action } of resolutions) {
        const conflict = await repository.findScheduleConflictById(conflictId);
        if (!conflict || conflict.status !== "PENDING") continue;
        assertCanManageSchedulesOf(auth, conflict.departmentId);

        if (action === "KEEP_BOTH") {
          if (await repository.keepBothScheduleConflict(conflict.id, auth.id)) {
            keptBoth += 1;
          }
        } else if (action === "MERGE") {
          if (await repository.mergeScheduleConflict(conflict)) {
            merged += 1;
          }
        }
      }

      const departmentIds = isAdmin(auth)
        ? null
        : managedScheduleDepartmentIds(auth);
      const remaining = (
        await repository.listPendingScheduleConflicts({ departmentIds })
      ).length;

      return { merged, keptBoth, remaining };
    },
  };
}

export const agendaService = createAgendaService();
