import { apiRequest } from "@/lib/apiClient";
import { API_HOST } from "@/lib/env";

export function listLiturgies() {
  return apiRequest("/liturgy");
}

export function listLiturgyViewers() {
  return apiRequest("/liturgy/viewers");
}

export function setLiturgyViewerAccess(credentialId, canViewLiturgy) {
  return apiRequest(
    `/liturgy/viewers/${encodeURIComponent(credentialId)}`,
    {
      method: "PATCH",
      body: { canViewLiturgy: Boolean(canViewLiturgy) },
    }
  );
}

export function getLiturgy(scheduleId) {
  return apiRequest(`/liturgy/${encodeURIComponent(scheduleId)}`);
}

export function updateLiturgySettings(scheduleId, { published }) {
  return apiRequest(`/liturgy/${encodeURIComponent(scheduleId)}`, {
    method: "PATCH",
    body: { published: Boolean(published) },
  });
}

export function createLiturgyBlock(
  scheduleId,
  { title, durationSeconds, responsible, notes }
) {
  return apiRequest(`/liturgy/${encodeURIComponent(scheduleId)}/blocks`, {
    method: "POST",
    body: {
      title: String(title ?? "").trim(),
      durationSeconds: Number(durationSeconds),
      ...(responsible !== undefined ? { responsible } : {}),
      ...(notes !== undefined ? { notes } : {}),
    },
  });
}

export function updateLiturgyBlock(scheduleId, blockId, patch) {
  return apiRequest(
    `/liturgy/${encodeURIComponent(scheduleId)}/blocks/${encodeURIComponent(blockId)}`,
    {
      method: "PATCH",
      body: patch,
    }
  );
}

export function deleteLiturgyBlock(scheduleId, blockId) {
  return apiRequest(
    `/liturgy/${encodeURIComponent(scheduleId)}/blocks/${encodeURIComponent(blockId)}`,
    {
      method: "DELETE",
    }
  );
}

export function reorderLiturgyBlocks(scheduleId, blockIds) {
  return apiRequest(
    `/liturgy/${encodeURIComponent(scheduleId)}/blocks/reorder`,
    {
      method: "PUT",
      body: { blockIds },
    }
  );
}

export function controlLiturgyTimer(
  scheduleId,
  { action, blockId, deltaSeconds }
) {
  return apiRequest(`/liturgy/${encodeURIComponent(scheduleId)}/timer`, {
    method: "POST",
    body: {
      action,
      ...(blockId ? { blockId } : {}),
      ...(deltaSeconds !== undefined ? { deltaSeconds } : {}),
    },
  });
}

export function listPublicLiturgies() {
  return apiRequest("/liturgy/public", { auth: false });
}

export function getPublicLiturgy(scheduleId) {
  return apiRequest(`/liturgy/public/${encodeURIComponent(scheduleId)}`, {
    auth: false,
  });
}

export function getPublicLiturgyStreamUrl(scheduleId) {
  const base = String(API_HOST || "").replace(/\/+$/, "");
  return `${base}/liturgy/public/${encodeURIComponent(scheduleId)}/stream`;
}
