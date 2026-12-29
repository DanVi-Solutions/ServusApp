import { apiRequest } from "@/lib/apiClient";

export function fetchWhatsAppSettings({ departmentId = "" } = {}) {
  const query = departmentId
    ? `?departmentId=${encodeURIComponent(departmentId)}`
    : "";
  return apiRequest(`/whatsapp/settings${query}`);
}

export function updateDeveloperWhatsAppSettings({
  developerMasterEnabled,
  developerDisabledEvents,
  unitCostCents,
}) {
  return apiRequest("/whatsapp/settings/developer", {
    method: "PATCH",
    body: {
      developerMasterEnabled,
      developerDisabledEvents,
      unitCostCents,
    },
  });
}

export function updateAdminWhatsAppSettings({
  adminMasterEnabled,
  adminDisabledEvents,
  monthlyBudgetCents,
  applyToAllDepartments = false,
  syncMasterToAll = false,
  syncedEvents = [],
}) {
  return apiRequest("/whatsapp/settings/admin", {
    method: "PATCH",
    body: {
      adminMasterEnabled,
      adminDisabledEvents,
      monthlyBudgetCents,
      applyToAllDepartments,
      syncMasterToAll,
      syncedEvents,
    },
  });
}

export function updateDepartmentWhatsAppSettings(
  departmentId,
  { enabled, disabledEvents },
) {
  return apiRequest(
    `/whatsapp/settings/departments/${encodeURIComponent(departmentId)}`,
    {
      method: "PATCH",
      body: { enabled, disabledEvents },
    },
  );
}
