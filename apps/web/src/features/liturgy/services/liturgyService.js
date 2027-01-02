import { apiRequest } from "@/lib/apiClient";
import { API_HOST } from "@/lib/env";
import { SITE_URL } from "@/lib/siteUrl";

const programPath = (id, suffix = "") =>
  `/liturgy/${encodeURIComponent(id)}${suffix}`;

const apiUrl = (path) => `${String(API_HOST || "").replace(/\/+$/, "")}${path}`;

export function listPrograms() {
  return apiRequest("/liturgy");
}

export function listAgendaOptions() {
  return apiRequest("/liturgy/agenda-options");
}

export function getProgram(id) {
  return apiRequest(programPath(id));
}

export function getProgramStreamUrl(id) {
  return apiUrl(programPath(id, "/stream"));
}

export function getWatchingStreamUrl() {
  return apiUrl("/liturgy/watching/stream");
}

export function createProgram({
  agendaEventId,
  name,
  startsAt,
  endsAt,
  returnScreenId,
  screenLeadMinutes = 0,
}) {
  return apiRequest("/liturgy", {
    method: "POST",
    body: {
      ...(agendaEventId
        ? { agendaEventId }
        : { name: String(name ?? "").trim(), startsAt, endsAt }),
      ...(returnScreenId ? { returnScreenId, screenLeadMinutes } : {}),
    },
  });
}

export function updateProgram(id, patch) {
  return apiRequest(programPath(id), { method: "PATCH", body: patch });
}

export function deleteProgram(id) {
  return apiRequest(programPath(id), { method: "DELETE" });
}

export function createProgramBlock(
  id,
  { title, durationSeconds, responsible, notes },
) {
  return apiRequest(programPath(id, "/blocks"), {
    method: "POST",
    body: {
      title: String(title ?? "").trim(),
      durationSeconds: Number(durationSeconds),
      responsible: responsible || null,
      notes: notes || null,
    },
  });
}

export function updateProgramBlock(id, blockId, patch) {
  return apiRequest(programPath(id, `/blocks/${encodeURIComponent(blockId)}`), {
    method: "PATCH",
    body: patch,
  });
}

export function deleteProgramBlock(id, blockId) {
  return apiRequest(programPath(id, `/blocks/${encodeURIComponent(blockId)}`), {
    method: "DELETE",
  });
}

export function reorderProgramBlocks(id, blockIds) {
  return apiRequest(programPath(id, "/blocks/reorder"), {
    method: "PUT",
    body: { blockIds },
  });
}

export function copyProgramBlocks(
  id,
  { sourceProgramId, sourceRunId, blockIds, mode = "APPEND" },
) {
  return apiRequest(programPath(id, "/blocks/copy"), {
    method: "POST",
    body: {
      sourceProgramId,
      ...(sourceRunId ? { sourceRunId } : {}),
      ...(Array.isArray(blockIds) && blockIds.length > 0 ? { blockIds } : {}),
      mode,
    },
  });
}

export const CONTROL_REVISION_CHANGED = "CONTROL_REVISION_CHANGED";

export function controlProgramTimer(
  id,
  { action, blockId, deltaSeconds, enabled, expectedRevision },
) {
  return apiRequest(programPath(id, "/timer"), {
    method: "POST",
    body: {
      action,
      ...(blockId ? { blockId } : {}),
      ...(deltaSeconds !== undefined ? { deltaSeconds } : {}),
      ...(enabled !== undefined ? { enabled } : {}),
      ...(Number.isInteger(expectedRevision) ? { expectedRevision } : {}),
    },
  });
}

export function getProgramHistory(id) {
  return apiRequest(programPath(id, "/history"));
}

export function copyProgramRun(id, runId) {
  return apiRequest(
    programPath(id, `/history/${encodeURIComponent(runId)}/copy`),
    { method: "POST" },
  );
}

export function sendProgramNotice(id, text) {
  return apiRequest(programPath(id, "/notice"), {
    method: "PUT",
    body: { text: String(text ?? "").trim() },
  });
}

export function clearProgramNotice(id) {
  return apiRequest(programPath(id, "/notice"), { method: "DELETE" });
}

export function listProgramViewers(id) {
  return apiRequest(programPath(id, "/viewers"));
}

export function setProgramViewerAccess(id, credentialId, canView) {
  return apiRequest(
    programPath(id, `/viewers/${encodeURIComponent(credentialId)}`),
    { method: "PATCH", body: { canView: Boolean(canView) } },
  );
}

export function listReturnScreens() {
  return apiRequest("/return-screens");
}

export function createReturnScreen(name) {
  return apiRequest("/return-screens", {
    method: "POST",
    body: { name: String(name ?? "").trim() },
  });
}

export function renameReturnScreen(id, name) {
  return apiRequest(`/return-screens/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: { name: String(name ?? "").trim() },
  });
}

export function deleteReturnScreen(id) {
  return apiRequest(`/return-screens/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function getReturnScreenStreamUrl(token) {
  return apiUrl(`/return-screens/public/${encodeURIComponent(token)}/stream`);
}

export function buildReturnScreenLink(token) {
  const origin =
    typeof window !== "undefined" ? window.location.origin : SITE_URL;
  return `${String(origin).replace(/\/+$/, "")}/retorno/${encodeURIComponent(token)}`;
}
