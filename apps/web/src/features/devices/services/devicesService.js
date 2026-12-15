import { describeDevice } from "@/features/devices/utils/describeDevice";
import { apiRequest } from "@/lib/apiClient";
import { isAdmin } from "@/lib/roles";

export const MAX_DEVICES = 4;
export const DEVICE_NAME_MAX_LENGTH = 40;

export function deviceLimitFor(user) {
  return isAdmin(user) ? null : MAX_DEVICES;
}

export function usesPrimaryDevice(user) {
  return !isAdmin(user);
}

export function deviceDisplayName(userAgent, deviceName) {
  return deviceName || describeDevice(userAgent).name;
}

export function renameDevice(sessionId, name) {
  return apiRequest(`/sessions/${encodeURIComponent(sessionId)}`, {
    method: "PATCH",
    body: { name },
  });
}
export const NOT_PRIMARY_DEVICE = "NOT_PRIMARY_DEVICE";

export function listMyDevices() {
  return apiRequest("/sessions");
}

export function disconnectDevice(sessionId) {
  return apiRequest(`/sessions/${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
  });
}

export function previewQrLogin(qrCode) {
  return apiRequest("/auth/qr-login/preview", {
    method: "POST",
    body: { qrCode },
  });
}

export function approveQrLogin(qrCode) {
  return apiRequest("/auth/qr-login/approve", {
    method: "POST",
    body: { qrCode },
  });
}

export function getCurrentDevice() {
  return apiRequest("/sessions/current");
}

export function claimPrimaryDevice() {
  return apiRequest("/sessions/current/primary", { method: "POST" });
}

export function transferPrimaryDevice(sessionId) {
  return apiRequest(`/sessions/${encodeURIComponent(sessionId)}/primary`, {
    method: "POST",
  });
}
