import { apiRequest } from "@/lib/apiClient";

export const MAX_RECURRING_EVENT_TIMES = 10;

export const WEEKDAY_OPTIONS = [
  { code: "SUNDAY", label: "Domingo", repeatPrefix: "Todo" },
  { code: "MONDAY", label: "Segunda-feira", repeatPrefix: "Toda" },
  { code: "TUESDAY", label: "Terça-feira", repeatPrefix: "Toda" },
  { code: "WEDNESDAY", label: "Quarta-feira", repeatPrefix: "Toda" },
  { code: "THURSDAY", label: "Quinta-feira", repeatPrefix: "Toda" },
  { code: "FRIDAY", label: "Sexta-feira", repeatPrefix: "Toda" },
  { code: "SATURDAY", label: "Sábado", repeatPrefix: "Todo" },
];

export function getWeekdayMeta(codeOrLabel) {
  return (
    WEEKDAY_OPTIONS.find(
      (item) => item.code === codeOrLabel || item.label === codeOrLabel,
    ) || WEEKDAY_OPTIONS[0]
  );
}

export function normalizeWallTimeValue(rawTime) {
  const value = String(rawTime ?? "").trim();
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(value);
  return match ? `${match[1]}:${match[2]}` : "";
}

export function defaultEndTimeValue(startTime) {
  const normalized = normalizeWallTimeValue(startTime);
  if (!normalized) return "20:00";
  const [hours, minutes] = normalized.split(":").map(Number);
  const total = hours * 60 + minutes + 120;
  if (total >= 24 * 60) return "23:59";
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function normalizeTimesList(times = []) {
  const list = Array.isArray(times) ? times : times ? [times] : [];
  const normalized = list
    .map((item) => normalizeWallTimeValue(item))
    .filter(Boolean);
  return [...new Set(normalized)].sort();
}

export function normalizeSlotsList(slots, times = [], endTimes = []) {
  if (Array.isArray(slots) && slots.length > 0) {
    const map = new Map();
    for (const slot of slots) {
      const startTime = normalizeWallTimeValue(slot?.startTime ?? slot?.time);
      if (!startTime) continue;
      const candidateEnd = normalizeWallTimeValue(slot?.endTime);
      const endTime =
        candidateEnd && candidateEnd > startTime
          ? candidateEnd
          : defaultEndTimeValue(startTime);
      map.set(startTime, { startTime, endTime });
    }
    return [...map.values()].sort((a, b) =>
      a.startTime.localeCompare(b.startTime),
    );
  }

  const rawTimes = Array.isArray(times) ? times : times ? [times] : [];
  const rawEndTimes = Array.isArray(endTimes) ? endTimes : [];
  const map = new Map();
  rawTimes.forEach((rawStart, index) => {
    const startTime = normalizeWallTimeValue(rawStart);
    if (!startTime) return;
    const candidateEnd = normalizeWallTimeValue(rawEndTimes[index]);
    const endTime =
      candidateEnd && candidateEnd > startTime
        ? candidateEnd
        : defaultEndTimeValue(startTime);
    map.set(startTime, { startTime, endTime });
  });
  return [...map.values()].sort((a, b) =>
    a.startTime.localeCompare(b.startTime),
  );
}

export function formatRecurringEventForUi(apiEvent) {
  const weekdayMeta = getWeekdayMeta(apiEvent.weekday);
  const slots = normalizeSlotsList(
    apiEvent.slots,
    Array.isArray(apiEvent.times) && apiEvent.times.length > 0
      ? apiEvent.times
      : apiEvent.time
        ? [apiEvent.time]
        : ["18:00"],
    apiEvent.endTimes,
  );
  const finalSlots =
    slots.length > 0 ? slots : [{ startTime: "18:00", endTime: "20:00" }];
  const times = finalSlots.map((slot) => slot.startTime);
  const endTimes = finalSlots.map((slot) => slot.endTime);

  const isGeneral = Boolean(apiEvent.isGeneral ?? !apiEvent.departmentId);
  const ministryName = isGeneral
    ? "Modelo geral"
    : apiEvent.department?.name ||
      apiEvent.departmentName ||
      apiEvent.ministryName ||
      "Ministério";

  return {
    id: apiEvent.id,
    name: apiEvent.name ?? "",
    description: apiEvent.description ?? "",
    weekdayCode: weekdayMeta.code,
    weekday: weekdayMeta.label,
    repeatPrefix: weekdayMeta.repeatPrefix,
    slots: finalSlots,
    times,
    endTimes,
    time: times[0] || "18:00",
    endTime: endTimes[0] || "20:00",
    departmentId: apiEvent.departmentId ?? null,
    department: apiEvent.department ?? null,
    isGeneral,
    ministryName,
    createdById: apiEvent.createdBy?.id ?? apiEvent.createdById ?? null,
    createdByName: apiEvent.createdBy?.name ?? "",
    createdAt: apiEvent.createdAt ?? null,
    updatedAt: apiEvent.updatedAt ?? null,
  };
}

export function listRecurringEvents() {
  return apiRequest("/recurring-events");
}

export function getRecurringEventById(id) {
  return apiRequest(`/recurring-events/${encodeURIComponent(id)}`);
}

export function createRecurringEvent({
  name,
  description,
  weekday,
  slots,
  times,
}) {
  const payload = {
    name,
    description: description ?? "",
    weekday,
  };
  if (Array.isArray(slots) && slots.length > 0) {
    payload.slots = slots;
  } else {
    payload.times = times;
  }
  return apiRequest("/recurring-events", {
    method: "POST",
    body: payload,
  });
}

export function promoteRecurringEvent(id) {
  return apiRequest(`/recurring-events/${encodeURIComponent(id)}/promote`, {
    method: "POST",
  });
}

export function updateRecurringEvent(
  id,
  { name, description, weekday, slots, times },
) {
  const body = {};
  if (name !== undefined) body.name = name;
  if (description !== undefined) body.description = description;
  if (weekday !== undefined) body.weekday = weekday;
  if (slots !== undefined) body.slots = slots;
  else if (times !== undefined) body.times = times;

  return apiRequest(`/recurring-events/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body,
  });
}

export function deleteRecurringEvent(id) {
  return apiRequest(`/recurring-events/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function applyRecurringEvent(id, body = {}) {
  return apiRequest(`/recurring-events/${encodeURIComponent(id)}/apply`, {
    method: "POST",
    body,
  });
}
