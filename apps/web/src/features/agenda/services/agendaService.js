import { apiRequest } from "@/lib/apiClient";
import { hasEnded } from "@/lib/eventTiming";
import { publishOutcomesFor } from "@/lib/publishOutcomes";
import {
  buildIsoDateTimeInZone,
  extractDateAndTimeInZone,
  formatMultiDayRangeDisplay,
} from "@/features/schedules/utils/scheduleDates";

export function formatTimesLabel(timesOrStart, endTime) {
  if (Array.isArray(timesOrStart)) {
    const first = timesOrStart[0] || "";
    const second = endTime || "";
    return first && second ? `${first} – ${second}` : timesOrStart.join(" • ");
  }
  const start = String(timesOrStart ?? "").trim();
  const end = String(endTime ?? "").trim();
  if (start && end) return `${start} – ${end}`;
  return start;
}

export function getAgendaWindow() {
  return apiRequest("/agenda/window");
}

export function getPublicAgenda() {
  return apiRequest("/agenda/public");
}

export function listAgendaEvents({ year } = {}) {
  const query = year ? `?year=${encodeURIComponent(year)}` : "";
  return apiRequest(`/agenda${query}`);
}

export function listLiveStandalonePrograms() {
  return apiRequest("/agenda/live-programs");
}

export function listAgendaScheduleConflicts() {
  return apiRequest("/agenda/schedule-conflicts");
}

export function resolveAgendaScheduleConflicts(resolutions) {
  return apiRequest("/agenda/schedule-conflicts/resolve", {
    method: "POST",
    body: { resolutions },
  });
}

export function getAgendaEvent(id) {
  return apiRequest(`/agenda/${encodeURIComponent(id)}`);
}

export function createAgendaEvent(body) {
  return apiRequest("/agenda", { method: "POST", body });
}

export function updateAgendaEvent(id, patch) {
  return apiRequest(`/agenda/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: patch,
  });
}

export async function publishAgendaEvents(eventIds) {
  const result = await apiRequest("/agenda/publish", {
    method: "POST",
    body: { eventIds },
  });
  return publishOutcomesFor(eventIds, result);
}

export function deleteAgendaEvent(id) {
  return apiRequest(`/agenda/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function formatAgendaEventForUi(apiEvent, now = new Date()) {
  const dateIso =
    apiEvent.date || extractDateAndTimeInZone(apiEvent.startsAt).dateIso || "";
  const endDateIso =
    apiEvent.endDate ||
    extractDateAndTimeInZone(apiEvent.endsAt).dateIso ||
    dateIso;
  const startTime =
    apiEvent.startTime ||
    (Array.isArray(apiEvent.times) ? apiEvent.times[0] : "") ||
    extractDateAndTimeInZone(apiEvent.startsAt).time ||
    "";
  const endTime =
    apiEvent.endTime || extractDateAndTimeInZone(apiEvent.endsAt).time || "";

  const startsAt =
    apiEvent.startsAt ||
    apiEvent.firstSlotAt ||
    (dateIso && startTime ? buildIsoDateTimeInZone(dateIso, startTime) : "");
  const endsAt =
    apiEvent.endsAt ||
    apiEvent.lastSlotAt ||
    (endDateIso && endTime ? buildIsoDateTimeInZone(endDateIso, endTime) : "");

  const times =
    Array.isArray(apiEvent.times) && apiEvent.times.length > 0
      ? apiEvent.times
      : startTime
        ? [startTime]
        : [];

  const display = formatMultiDayRangeDisplay(dateIso, endDateIso);
  const nowMs = now instanceof Date ? now.getTime() : Date.now();
  const isPast = endsAt
    ? Date.parse(endsAt) <= nowMs
    : apiEvent.lastSlotAt
      ? hasEnded(apiEvent.lastSlotAt, nowMs)
      : false;

  return {
    ...apiEvent,
    name: apiEvent.name ?? "",
    description: apiEvent.description ?? "",
    location: apiEvent.location ?? "",
    dateIso,
    endDateIso,
    monthKey: dateIso ? dateIso.slice(0, 7) : "",
    endMonthKey: endDateIso ? endDateIso.slice(0, 7) : "",
    isMultiDay: Boolean(
      apiEvent.isMultiDay ?? (endDateIso && dateIso && endDateIso > dateIso),
    ),
    startTime,
    endTime,
    times,
    timesLabel: formatTimesLabel(startTime, endTime),
    startsAt,
    endsAt,
    firstSlotAt: apiEvent.firstSlotAt || startsAt,
    lastSlotAt: apiEvent.lastSlotAt || endsAt,
    day: display.dayLabel,
    dayLabel: display.dayLabel,
    monthShort: display.monthShort,
    weekdayFull: display.weekdayLabel,
    weekdayRangeLabel: display.weekdayLabel,
    fullDateLabel: display.fullDateLabel,
    isPast,
    departments: apiEvent.departments ?? [],
    departmentIds:
      apiEvent.departmentIds ??
      (apiEvent.departments ?? []).map((department) => department.id),
  };
}
