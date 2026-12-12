import { apiRequest } from "@/lib/apiClient";

export function fetchSystemStatus() {
  return apiRequest("/system/status", {
    auth: false,
    retryOnAuth: false,
  });
}

export function fetchSystemConfig() {
  return apiRequest("/system/config");
}

export function updateSystemConfig({ maintenanceMode }) {
  return apiRequest("/system/config", {
    method: "PATCH",
    body: { maintenanceMode },
  });
}

export function fetchCheckInQr() {
  return apiRequest("/system/check-in-qr");
}

export function rotateCheckInQr() {
  return apiRequest("/system/check-in-qr/rotate", {
    method: "POST",
  });
}

export function endAllSessions() {
  return apiRequest("/system/sessions/end-all", {
    method: "POST",
  });
}
