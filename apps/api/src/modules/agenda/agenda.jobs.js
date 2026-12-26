import { agendaWindow } from "../../shared/time/agendaWindow.js";
import { scheduleAtForSlot } from "../../shared/time/agendaSlots.js";
import {
  isInsideWindow,
  scheduleWindow,
} from "../../shared/time/scheduleWindow.js";
import { localDateOf, localTimeOf } from "../../shared/time/zonedTime.js";
import { messages } from "../notifications/notifications.messages.js";
import { notifier as defaultNotifier } from "../notifications/notifications.notifier.js";
import { notificationsRepository } from "../notifications/notifications.repository.js";
import { agendaRepository } from "./agenda.repository.js";

const FIVE_MINUTES = 5 * 60 * 1000;
const ONE_DAY = 24 * 60 * 60 * 1000;

export async function scheduleAgendaEvents({
  repository = agendaRepository,
  now = new Date(),
  agendaEventId,
  notifier = defaultNotifier,
  recipients = notificationsRepository,
} = {}) {
  const window = scheduleWindow(now);
  const candidates = await repository.listSchedulingCandidates({
    from: new Date(now.getTime() - ONE_DAY),
    until: window.editableUntil,
    ...(agendaEventId && { agendaEventId }),
  });

  const schedules = [];
  const syncedSlotUpdates = [];
  for (const {
    departmentId,
    syncedSlots,
    leadMinutes,
    agendaEvent,
  } of candidates) {
    if (syncedSlots.length > 0) continue;

    const startDate = localDateOf(agendaEvent.startsAt);
    const endsAt = agendaEvent.endsAt ?? agendaEvent.startsAt;
    const startTime = localTimeOf(agendaEvent.startsAt);
    const scheduleAt = scheduleAtForSlot(startDate, startTime, {
      leadMinutes,
    });

    if (!isInsideWindow(scheduleAt, window) && !isInsideWindow(endsAt, window))
      continue;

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

  const targetEventIds = agendaEventId
    ? [agendaEventId]
    : [...new Set(schedules.map((schedule) => schedule.agendaEventId))];

  if (
    targetEventIds.length > 0 &&
    typeof repository.registerScheduleConflicts === "function"
  ) {
    const newConflicts = await repository.registerScheduleConflicts({
      agendaEventIds: targetEventIds,
      now,
    });
    if (newConflicts.length > 0) {
      await notifier.safely(async () => {
        const entries = [];
        for (const conflict of newConflicts) {
          const reviewers = await recipients.scheduleConflictReviewersOf(
            conflict.departmentId,
          );
          const message = messages.agendaScheduleConflict(
            conflict.agendaSchedule,
            conflict.manualSchedule,
          );
          for (const credentialId of reviewers) {
            entries.push({ credentialId, message });
          }
        }
        await notifier.send(entries);
      });
    }
  }

  return count;
}

export async function purgeAgendaFromPreviousCycles({
  repository = agendaRepository,
  now = new Date(),
} = {}) {
  return repository.deleteBefore(agendaWindow(now).purgeBefore);
}

export function startAgendaJobs() {
  const run = async () => {
    try {
      const created = await scheduleAgendaEvents();
      if (created > 0)
        console.log(
          `Agenda Anual: ${created} escala(s) criada(s) a partir dos eventos`,
        );
    } catch (error) {
      console.error(
        "Falha ao levar os eventos da agenda para as escalas",
        error,
      );
    }

    try {
      const deleted = await purgeAgendaFromPreviousCycles();
      if (deleted > 0)
        console.log(
          `Agenda Anual: ${deleted} evento(s) de ciclos anteriores apagado(s)`,
        );
    } catch (error) {
      console.error("Falha na limpeza da agenda", error);
    }
  };

  run();
  return setInterval(run, FIVE_MINUTES).unref();
}
