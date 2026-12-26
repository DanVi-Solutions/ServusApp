import { apiRequest } from "@/lib/apiClient";
import { publishOutcomesFor } from "@/lib/publishOutcomes";
import { computeInitials } from "@/lib/roles";
import {
  extractDateAndTimeInZone,
  formatMultiDayRangeDisplay,
  formatScheduleDateDisplay,
} from "@/features/schedules/utils/scheduleDates";

export function formatAssignmentForUi(rawAssignment) {
  if (!rawAssignment?.credential) return null;

  const { credential } = rawAssignment;
  const username = credential.username || null;
  const changeStatus = rawAssignment.changeStatus || "NONE";

  return {
    id: rawAssignment.id,
    memberId: credential.id,
    initials: computeInitials(credential.name),
    name: credential.name || "",
    username,
    handle: username ? `@${username}` : "",
    roleCode: credential.role || "",
    changeStatus,
    credentialChange: rawAssignment.credentialChange ?? null,
    confirmedAt: rawAssignment.confirmedAt ?? null,
    checkedInAt: rawAssignment.checkedInAt ?? null,
  };
}

export function formatScheduleForUi(apiSchedule) {
  if (!apiSchedule) return null;

  const { dateIso, time } = extractDateAndTimeInZone(apiSchedule.scheduleAt);
  const endsAt = apiSchedule.endsAt ?? null;
  const endExtracted = endsAt
    ? extractDateAndTimeInZone(endsAt)
    : { dateIso, time: "" };
  const isMultiDay = Boolean(apiSchedule.isMultiDay);
  const parentScheduleId = apiSchedule.parentScheduleId ?? null;
  const isEndOfDayExclusive =
    !isMultiDay &&
    endExtracted.time === "00:00" &&
    endExtracted.dateIso > dateIso;
  const endDateIso = isEndOfDayExclusive
    ? dateIso
    : endExtracted.dateIso || dateIso;
  const endTime = isEndOfDayExclusive ? "23:59" : endExtracted.time || "";
  const dateDisplay = formatScheduleDateDisplay(dateIso);
  const rangeDisplay = formatMultiDayRangeDisplay(dateIso, endDateIso);
  const timeRangeLabel = endTime ? `${time} – ${endTime}` : time;
  const department = apiSchedule.department || {
    id: apiSchedule.departmentId || "",
    name: "Ministério",
  };
  const assignments = Array.isArray(apiSchedule.assignments)
    ? apiSchedule.assignments.map(formatAssignmentForUi).filter(Boolean)
    : [];
  const songs = Array.isArray(apiSchedule.songs) ? apiSchedule.songs : [];
  const songsCount =
    typeof apiSchedule.songsCount === "number"
      ? apiSchedule.songsCount
      : songs.length;
  const assignedCount =
    typeof apiSchedule.assignedCount === "number"
      ? apiSchedule.assignedCount
      : assignments.length;
  const published = Boolean(apiSchedule.published);

  return {
    id: apiSchedule.id,
    scheduleAt: apiSchedule.scheduleAt,
    endsAt,
    isMultiDay,
    parentScheduleId,
    dateIso,
    endDateIso,
    day: rangeDisplay.dayLabel,
    dayLabel: rangeDisplay.dayLabel,
    monthShort: rangeDisplay.monthShort,
    weekdayShort: dateDisplay.weekdayShort,
    weekdayFull: rangeDisplay.weekdayLabel,
    weekdayRangeLabel: rangeDisplay.weekdayLabel,
    fullDateLabel: rangeDisplay.fullDateLabel,
    time,
    endTime,
    timeRangeLabel,
    ministryId: department.id,
    ministryName: department.name,
    departmentHasSongs: Boolean(department.hasSongs),
    name: apiSchedule.name || "",
    title: apiSchedule.name || "",
    description: apiSchedule.description || "",
    details: apiSchedule.description || "",
    published,
    statusLabel: published ? "Publicado" : "Rascunho",
    statusTone: published ? "published" : "draft",
    selfSignup: Boolean(apiSchedule.selfSignup),
    volunteersNeeded: apiSchedule.volunteersNeeded ?? null,
    requireCheckInQr: apiSchedule.requireCheckInQr ?? true,
    assignedCount,
    songsCount,
    songs,
    recurringEventId: apiSchedule.recurringEventId ?? null,
    agendaEventId: apiSchedule.agendaEventId ?? null,
    agendaSlot: apiSchedule.agendaSlot ?? null,
    assignments,
    signedUp: Boolean(apiSchedule.signedUp),
    freeSlots:
      typeof apiSchedule.freeSlots === "number"
        ? apiSchedule.freeSlots
        : apiSchedule.selfSignup && apiSchedule.volunteersNeeded
          ? Math.max(0, apiSchedule.volunteersNeeded - assignedCount)
          : 0,
  };
}

export function getScheduleWindow() {
  return apiRequest("/schedules/window");
}

export function listSchedules({
  departmentId,
  from,
  to,
  includeDetails = false,
} = {}) {
  const params = new URLSearchParams();
  if (departmentId) params.set("departmentId", departmentId);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (includeDetails) params.set("includeDetails", "true");

  const query = params.toString();
  return apiRequest(`/schedules${query ? `?${query}` : ""}`);
}

export function getScheduleById(id) {
  return apiRequest(`/schedules/${encodeURIComponent(id)}`);
}

export function getAvailableCredentials(id) {
  return apiRequest(
    `/schedules/${encodeURIComponent(id)}/available-credentials`,
  );
}

export function getScheduleCandidates({
  departmentId,
  scheduleAt,
  endsAt,
  scheduleId,
}) {
  const params = new URLSearchParams({ departmentId, scheduleAt });
  if (endsAt) params.set("endsAt", endsAt);
  if (scheduleId) params.set("scheduleId", scheduleId);
  return apiRequest(`/schedules/candidates?${params}`);
}

export function createSubSchedule(parentId, body) {
  return apiRequest(
    `/schedules/${encodeURIComponent(parentId)}/sub-schedules`,
    {
      method: "POST",
      body,
    },
  );
}

export function replaceDeclinedAssignment(
  scheduleId,
  credentialId,
  substituteId,
) {
  return apiRequest(
    `/schedules/${encodeURIComponent(scheduleId)}/credentials/${encodeURIComponent(credentialId)}/replacement`,
    { method: "POST", body: { credentialId: substituteId } },
  );
}

export function listMyAssignments({ from } = {}) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  const query = params.toString();
  return apiRequest(`/schedules/me${query ? `?${query}` : ""}`);
}

export function listOpenSchedules() {
  return apiRequest("/schedules/open");
}

export function createSchedule({
  departmentId,
  name,
  scheduleAt,
  endsAt,
  description,
  selfSignup = false,
  volunteersNeeded,
  requireCheckInQr = true,
  recurringEventId,
  isMultiDay = false,
}) {
  const trimmedName = String(name ?? "").trim();
  const trimmedDescription = String(description ?? "").trim();

  const body = {
    departmentId,
    name: trimmedName,
    scheduleAt,
    ...(endsAt ? { endsAt } : {}),
    ...(trimmedDescription ? { description: trimmedDescription } : {}),
    ...(recurringEventId ? { recurringEventId } : {}),
    selfSignup: Boolean(selfSignup),
    requireCheckInQr: Boolean(requireCheckInQr),
    ...(isMultiDay ? { isMultiDay: true } : {}),
  };

  if (
    selfSignup &&
    volunteersNeeded !== undefined &&
    volunteersNeeded !== null
  ) {
    body.volunteersNeeded = Number(volunteersNeeded);
  }

  return apiRequest("/schedules", {
    method: "POST",
    body,
  });
}

export function updateSchedule(id, patch) {
  return apiRequest(`/schedules/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: patch,
  });
}

export async function publishSchedules(scheduleIds) {
  const result = await apiRequest("/schedules/publish", {
    method: "POST",
    body: { scheduleIds },
  });
  return publishOutcomesFor(scheduleIds, result);
}

export function deleteSchedule(id) {
  return apiRequest(`/schedules/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function assignCredentialToSchedule(scheduleId, credentialId) {
  return apiRequest(
    `/schedules/${encodeURIComponent(scheduleId)}/credentials`,
    {
      method: "POST",
      body: { credentialId },
    },
  );
}

export function unassignCredentialFromSchedule(scheduleId, credentialId) {
  return apiRequest(
    `/schedules/${encodeURIComponent(scheduleId)}/credentials/${encodeURIComponent(credentialId)}`,
    {
      method: "DELETE",
    },
  );
}

export function signUpForSchedule(scheduleId) {
  return apiRequest(`/schedules/${encodeURIComponent(scheduleId)}/sign-up`, {
    method: "POST",
  });
}

export function withdrawFromSchedule(scheduleId) {
  return apiRequest(`/schedules/${encodeURIComponent(scheduleId)}/sign-up`, {
    method: "DELETE",
  });
}

export function listMyChangeRequests() {
  return apiRequest("/change-requests");
}

export function requestScheduleChange({ assignmentId, substituteId }) {
  return apiRequest("/change-requests", {
    method: "POST",
    body: { assignmentId, substituteId },
  });
}

export function getSubstituteCandidates(assignmentId) {
  return apiRequest(
    `/schedules/me/${encodeURIComponent(assignmentId)}/substitutes`,
  );
}

export function acceptChangeRequest(assignmentId) {
  return apiRequest(
    `/change-requests/${encodeURIComponent(assignmentId)}/accept`,
    {
      method: "POST",
    },
  );
}

export function rejectChangeRequest(assignmentId) {
  return apiRequest(
    `/change-requests/${encodeURIComponent(assignmentId)}/reject`,
    {
      method: "POST",
    },
  );
}

export function cancelChangeRequest(assignmentId) {
  return apiRequest(`/change-requests/${encodeURIComponent(assignmentId)}`, {
    method: "DELETE",
  });
}

export function confirmPresence(assignmentId) {
  return apiRequest(
    `/schedules/me/${encodeURIComponent(assignmentId)}/confirmation`,
    { method: "POST" },
  );
}

export function declineAssignment(assignmentId) {
  return apiRequest(
    `/schedules/me/${encodeURIComponent(assignmentId)}/decline`,
    { method: "POST" },
  );
}

export function checkInToSchedule(assignmentId, qrCode) {
  return apiRequest(
    `/schedules/me/${encodeURIComponent(assignmentId)}/check-in`,
    {
      method: "POST",
      body: qrCode ? { qrCode } : {},
    },
  );
}

export function autoAssignSchedules({
  schedules,
  dryRun = false,
  seed,
  differentFromSeed,
  includeGeneralManager = false,
  includeDepartmentManagers = false,
  includeSchedulerManagers = false,
}) {
  return apiRequest("/schedules/auto-assign", {
    method: "POST",
    body: {
      schedules,
      dryRun,
      includeGeneralManager: Boolean(includeGeneralManager),
      includeDepartmentManagers: Boolean(includeDepartmentManagers),
      includeSchedulerManagers: Boolean(includeSchedulerManagers),
      ...(typeof seed === "number" ? { seed } : {}),
      ...(typeof differentFromSeed === "number" ? { differentFromSeed } : {}),
    },
  });
}
