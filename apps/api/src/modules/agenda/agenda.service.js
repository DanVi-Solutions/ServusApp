import { participatesIn } from "../../shared/auth/departmentAccess.js";
import { isAdmin } from "../../shared/auth/roles.js";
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

const difference = (list, other) =>
  list.filter((item) => !other.includes(item));
const sameList = (a, b) =>
  a.length === b.length && a.every((item, index) => item === b[index]);

const canSeeStaffingOf = (auth, departmentId) =>
  Boolean(auth) &&
  canEditAgenda(auth) &&
  (isAdmin(auth) || participatesIn(auth, departmentId));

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
    advanceSchedulesByOneHour: Boolean(event.advanceSchedulesByOneHour),
    createdBy: event.createdBy,
    departments: event.departments.map(({ id, name }) => ({
      id,
      name,
      scheduled: scheduledDepartmentIds.has(id),
      ...(canSeeStaffingOf(auth, id) && { staffing: staffingOf(event, id) }),
    })),
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
}

export function createAgendaService({
  repository = agendaRepository,
  notifier = defaultNotifier,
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

  function assertAdvanceFits(date, time, now = new Date()) {
    const start = scheduleAtForSlot(date, time, { advanceOneHour: true });
    if (start.getTime() <= now.getTime()) {
      throw AppError.unprocessable(
        "Com 1 hora de antecedência, a escala começaria antes do horário atual. Desative a antecedência ou escolha um horário mais tarde.",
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

    async getById(auth, id) {
      const event = await repository.findDetailById(id);
      if (!event || (!event.published && !canEditAgenda(auth))) {
        throw AppError.notFound("Evento não encontrado na agenda");
      }
      return { ...present(event, auth), songSets: songSetsOf(event.schedules) };
    },

    async create(
      auth,
      { departmentIds, date, endDate: rawEndDate, startTime, endTime, ...data },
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
      if (data.advanceSchedulesByOneHour) assertAdvanceFits(date, startTime);
      assertCanIndicateDepartments(auth, departmentIds);
      await assertDepartmentsExist(departmentIds);

      const id = await repository.create({
        ...data,
        startsAt,
        endsAt,
        times: [startTime],
        departmentIds,
        createdById: auth.id,
      });
      await scheduleAgendaEvents({ repository });
      return present(await findEvent(id), auth);
    },

    async update(
      auth,
      id,
      { departmentIds, date, endDate, startTime, endTime, ...data },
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

      const dateChanged =
        nextDate !== currentDate || nextEndDate !== currentEndDate;
      const timesChanged =
        nextStartTime !== currentStartTime || nextEndTime !== currentEndTime;
      const currentAdvance = Boolean(current.advanceSchedulesByOneHour);
      const nextAdvance = data.advanceSchedulesByOneHour ?? currentAdvance;
      const advanceChanged = nextAdvance !== currentAdvance;

      if (dateChanged || timesChanged) {
        assertInsideAgendaWindow(nextStartsAt);
        assertInsideAgendaWindow(nextEndsAt);
      }
      if (
        nextAdvance &&
        (advanceChanged || dateChanged || nextStartTime !== currentStartTime)
      ) {
        assertAdvanceFits(nextDate, nextStartTime);
      }

      const { added, removed } = planDepartments(auth, current, departmentIds);
      await assertDepartmentsExist(added);

      const nextIsMultiDay = nextEndDate > nextDate;
      const cancelledSchedules = current.schedules.filter((schedule) =>
        removed.includes(schedule.department.id),
      );
      const keptParents = current.schedules.filter(
        (schedule) =>
          !removed.includes(schedule.department.id) &&
          !schedule.parentScheduleId,
      );

      const moves = [];
      const dropped = [];
      const scheduleTimeUpdates = [];

      if (dateChanged || timesChanged || advanceChanged) {
        const nextScheduleAt = scheduleAtForSlot(nextDate, nextStartTime, {
          advanceOneHour: nextAdvance,
        });
        for (const schedule of keptParents) {
          if (dateChanged) {
            if (isInsideWindow(nextScheduleAt) || isInsideWindow(nextEndsAt)) {
              moves.push({
                id: schedule.id,
                scheduleAt: nextScheduleAt,
                endsAt: nextEndsAt,
                isMultiDay: nextIsMultiDay,
                agendaSlot: nextStartTime,
              });
            } else {
              dropped.push(schedule);
            }
          } else {
            const prevAuto = scheduleAtForSlot(currentDate, currentStartTime, {
              advanceOneHour: currentAdvance,
            });
            const scheduleAtMatchesAuto =
              schedule.scheduleAt.getTime() === prevAuto.getTime();
            const targetStart = scheduleAtMatchesAuto
              ? nextScheduleAt
              : schedule.scheduleAt;
            if (isInsideWindow(targetStart) || isInsideWindow(nextEndsAt)) {
              scheduleTimeUpdates.push({
                id: schedule.id,
                scheduleAt: targetStart,
                endsAt: nextEndsAt,
                isMultiDay: nextIsMultiDay,
                agendaSlot: nextStartTime,
              });
            }
          }
        }
      }

      const syncedSlotsByDepartment = {};
      for (const department of current.departments) {
        if (removed.includes(department.id)) continue;
        const wasDropped = dropped.some(
          (s) => s.department.id === department.id,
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
        dropScheduleIds: [...cancelledSchedules, ...dropped].map(
          (schedule) => schedule.id,
        ),
        moves,
        scheduleTimeUpdates,
        syncedSlotsByDepartment,
      });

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
      if (dateChanged) {
        const affectedForWarn = current.schedules.filter(
          (s) => !removed.includes(s.department.id),
        );
        await warnAssignees(
          affectedForWarn,
          (schedule) => messages.agendaEventMoved(schedule, nextStartsAt),
          auth.id,
        );
      }
      await scheduleAgendaEvents({ repository });
      return present(await findEvent(id), auth);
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
  };
}

export const agendaService = createAgendaService();
