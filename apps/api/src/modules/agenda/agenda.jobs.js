import { agendaWindow } from "../../shared/time/agendaWindow.js";
import { scheduleAtForSlot } from "../../shared/time/agendaSlots.js";
import { isInsideWindow, scheduleWindow } from "../../shared/time/scheduleWindow.js";
import { localDateOf, localTimeOf } from "../../shared/time/zonedTime.js";
import { messages } from "../notifications/notifications.messages.js";
import { notifier as defaultNotifier } from "../notifications/notifications.notifier.js";
import { notificationsRepository } from "../notifications/notifications.repository.js";
import { agendaRepository } from "./agenda.repository.js";

const FIVE_MINUTES = 5 * 60 * 1000;
const ONE_DAY = 24 * 60 * 60 * 1000;

export async function createAgendaSchedules({
  repository = agendaRepository,
  now = new Date(),
  agendaEventId,
  agendaEventIds,
  conflictDepartmentIds,
} = {}) {
  const window = scheduleWindow(now);
  const candidates = await repository.listSchedulingCandidates({
    from: new Date(now.getTime() - ONE_DAY),
    until: window.editableUntil,
    ...(agendaEventId && { agendaEventId }),
    ...(agendaEventIds && { agendaEventIds }),
  });

  const schedules = [];
  const syncedSlotUpdates = [];
  for (const { departmentId, syncedSlots, leadMinutes, agendaEvent } of candidates) {
    if (syncedSlots.length > 0) continue;

    const startDate = localDateOf(agendaEvent.startsAt);
    const endsAt = agendaEvent.endsAt ?? agendaEvent.startsAt;
    const startTime = localTimeOf(agendaEvent.startsAt);
    const scheduleAt = scheduleAtForSlot(startDate, startTime, {
      leadMinutes,
    });

    if (!isInsideWindow(scheduleAt, window) && !isInsideWindow(endsAt, window)) continue;

    schedules.push({
      name: agendaEvent.name,
      description: agendaEvent.description,
      scheduleAt,
      endsAt,
      isMultiDay: false,
      departmentId,
      agendaEventId: agendaEvent.id,
      agendaSlot: startTime,
    });
    syncedSlotUpdates.push({
      agendaEventId: agendaEvent.id,
      departmentId,
      syncedSlots: [startTime],
    });
  }

  const count = await repository.createSchedules(schedules, syncedSlotUpdates);

  const publishedEventIds = agendaEventId ? [agendaEventId] : agendaEventIds;
  const targetEventIds = publishedEventIds ?? [...new Set(schedules.map((schedule) => schedule.agendaEventId))];
  const departmentIds =
    conflictDepartmentIds ??
    (publishedEventIds ? undefined : [...new Set(schedules.map((schedule) => schedule.departmentId))]);

  const canRegisterConflicts = targetEventIds.length > 0 && typeof repository.registerScheduleConflicts === "function";
  const newConflicts = canRegisterConflicts
    ? await repository.registerScheduleConflicts({
        agendaEventIds: targetEventIds,
        ...(departmentIds && { departmentIds }),
        now,
      })
    : [];

  return { count, newConflicts };
}

export async function conflictsByReviewer(conflicts, recipients) {
  const byReviewer = new Map();
  const reviewersByDepartment = new Map();
  for (const conflict of conflicts) {
    const { departmentId } = conflict;
    if (!reviewersByDepartment.has(departmentId)) {
      reviewersByDepartment.set(departmentId, await recipients.scheduleConflictReviewersOf(departmentId));
    }
    for (const credentialId of reviewersByDepartment.get(departmentId)) {
      byReviewer.set(credentialId, [...(byReviewer.get(credentialId) ?? []), conflict]);
    }
  }
  return byReviewer;
}

const conflictMessageFor = (conflicts) =>
  conflicts.length === 1
    ? messages.agendaScheduleConflict(conflicts[0].agendaSchedule, conflicts[0].manualSchedule)
    : messages.agendaScheduleConflicts(conflicts.length);

export async function scheduleAgendaEvents({
  notifier = defaultNotifier,
  recipients = notificationsRepository,
  ...options
} = {}) {
  const { count, newConflicts } = await createAgendaSchedules(options);
  if (newConflicts.length > 0) {
    await notifier.safely(async () => {
      const byReviewer = await conflictsByReviewer(newConflicts, recipients);
      await notifier.send(
        [...byReviewer].map(([credentialId, conflicts]) => ({
          credentialId,
          message: conflictMessageFor(conflicts),
        })),
      );
    });
  }
  return count;
}

export async function purgeAgendaFromPreviousCycles({ repository = agendaRepository, now = new Date() } = {}) {
  return repository.deleteBefore(agendaWindow(now).purgeBefore);
}

export function startAgendaJobs() {
  const run = async () => {
    try {
      const created = await scheduleAgendaEvents();
      if (created > 0) console.log(`Agenda Anual: ${created} escala(s) criada(s) a partir dos eventos`);
    } catch (error) {
      console.error("Falha ao levar os eventos da agenda para as escalas", error);
    }

    try {
      const deleted = await purgeAgendaFromPreviousCycles();
      if (deleted > 0) console.log(`Agenda Anual: ${deleted} evento(s) de ciclos anteriores apagado(s)`);
    } catch (error) {
      console.error("Falha na limpeza da agenda", error);
    }
  };

  run();
  return setInterval(run, FIVE_MINUTES).unref();
}
