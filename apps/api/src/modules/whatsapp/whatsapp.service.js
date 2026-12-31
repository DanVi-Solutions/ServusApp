import { env } from "../../config/env.js";
import { auditLog } from "../../shared/audit/auditLog.js";
import { isAdmin, isDeveloper } from "../../shared/auth/roles.js";
import { AppError } from "../../shared/errors/AppError.js";
import { localDateOf, toZoned } from "../../shared/time/zonedTime.js";
import {
  WHATSAPP_EVENTS,
  WHATSAPP_EVENT_KEYS,
  WHATSAPP_EVENT_META,
  WHATSAPP_LEADERSHIP_EVENT_KEYS,
  WHATSAPP_LEADERSHIP_ROLE_PRIORITY,
  buildTemplateBodyParameters,
} from "./whatsapp.catalog.js";
import { hashRecipientPhone, verifyWebhookSignature, whatsappClient as defaultClient } from "./whatsapp.client.js";
import {
  assertCanEditAdminSettings,
  assertCanEditDepartmentSettings,
  assertCanEditDeveloperSettings,
  assertCanViewReport,
  assertCanViewSettings,
  canManageAnyDepartmentPolicy,
  isGeneralManager,
  isStrictAdmin,
} from "./whatsapp.policy.js";
import { whatsappRepository as defaultRepository } from "./whatsapp.repository.js";

const LEADERSHIP_EVENT_KEY_SET = new Set(WHATSAPP_LEADERSHIP_EVENT_KEYS);
const DEPARTMENT_LEADERSHIP_ROLES = WHATSAPP_LEADERSHIP_ROLE_PRIORITY.filter((role) => role !== "ADMINISTRATOR");

function leadershipEventSignature(meta) {
  return JSON.stringify([meta.eventKey, meta.templateName, meta.departmentId ?? null, meta.params ?? {}]);
}

export function selectPriorityLeadershipRecipients({
  departmentId,
  departmentLeaders = [],
  administrators = [],
  except = null,
}) {
  const eligibleDepartmentLeaders = departmentLeaders.filter(
    (person) =>
      person.id !== except && Array.isArray(person.departmentIds) && person.departmentIds.includes(departmentId),
  );

  for (const role of DEPARTMENT_LEADERSHIP_ROLES) {
    const matches = eligibleDepartmentLeaders.filter((person) => person.role === role);
    if (matches.length > 0) return matches;
  }

  return administrators.filter((person) => person.role === "ADMINISTRATOR" && person.id !== except);
}

function consolidateLeadershipEvents(leadershipEntries, explicitLeadershipEvents) {
  const consolidated = [];
  const seenSignatures = new Set();

  for (const item of explicitLeadershipEvents) {
    if (!item?.message?.whatsapp) continue;
    const signature = leadershipEventSignature(item.message.whatsapp);
    seenSignatures.add(signature);
    consolidated.push({
      message: item.message,
      notificationIdsByCredential: item.notificationIdsByCredential ?? {},
    });
  }

  const groupedLoose = new Map();
  for (const entry of leadershipEntries) {
    const signature = leadershipEventSignature(entry.message.whatsapp);
    if (seenSignatures.has(signature)) continue;
    if (!groupedLoose.has(signature)) {
      groupedLoose.set(signature, { message: entry.message, notificationIdsByCredential: {} });
    }
    if (entry.notificationId) {
      groupedLoose.get(signature).notificationIdsByCredential[entry.credentialId] = entry.notificationId;
    }
  }

  return [...consolidated, ...groupedLoose.values()];
}

const ACTIVE_BUDGET_STATUSES = new Set(["QUEUED", "SENT", "DELIVERED", "READ"]);
const ALLOWED_UTILITY_CATEGORIES = new Set(["utility", "service"]);
const AVAILABLE_MONTHS_COUNT = 12;

const currentYearMonth = (date) => toZoned(date).toPlainDate().toPlainYearMonth().toString();

const startOfLocalDay = (plainDate) =>
  new Date(plainDate.toZonedDateTime({ timeZone: env.APP_TIME_ZONE }).epochMilliseconds);

const toIsoOrNull = (value) => (value ? new Date(value).toISOString() : null);

const roundPercent = (numerator, denominator) => (denominator > 0 ? Math.round((numerator / denominator) * 100) : null);

const createEmptyBucket = () => ({
  total: 0,
  sent: 0,
  delivered: 0,
  read: 0,
  failed: 0,
  blockedBudget: 0,
  billableCount: 0,
  estimatedCostCents: 0,
});

function addDeliveryToBucket(bucket, delivery) {
  bucket.total += 1;
  if (delivery.status === "SENT") bucket.sent += 1;
  if (delivery.status === "DELIVERED") bucket.delivered += 1;
  if (delivery.status === "READ") {
    bucket.read += 1;
    bucket.delivered += 1;
  }
  if (delivery.status === "FAILED") bucket.failed += 1;
  if (delivery.status === "BLOCKED_BUDGET") bucket.blockedBudget += 1;
  if (delivery.billable && ACTIVE_BUDGET_STATUSES.has(delivery.status)) {
    bucket.billableCount += 1;
    bucket.estimatedCostCents += delivery.estimatedCostCents;
  }
}

export function aggregateDeliveries(deliveries) {
  const byDeptMap = new Map();
  const byEventMap = new Map();

  let totalAttempted = 0;
  let queued = 0;
  let sent = 0;
  let delivered = 0;
  let read = 0;
  let failed = 0;
  let blockedBudget = 0;
  let billableCount = 0;
  let estimatedCostCents = 0;
  let confirmedDeliveredCostCents = 0;
  let nonUtilityWarningCount = 0;

  for (const delivery of deliveries) {
    totalAttempted += 1;
    if (delivery.status === "QUEUED") queued += 1;
    if (delivery.status === "SENT") sent += 1;
    if (delivery.status === "DELIVERED") delivered += 1;
    if (delivery.status === "READ") {
      read += 1;
      delivered += 1;
    }
    if (delivery.status === "FAILED") failed += 1;
    if (delivery.status === "BLOCKED_BUDGET") blockedBudget += 1;

    if (delivery.billable && ACTIVE_BUDGET_STATUSES.has(delivery.status)) {
      billableCount += 1;
      estimatedCostCents += delivery.estimatedCostCents;
      if (delivery.status === "DELIVERED" || delivery.status === "READ") {
        confirmedDeliveredCostCents += delivery.estimatedCostCents;
      }
    }

    if (delivery.pricingCategory && !ALLOWED_UTILITY_CATEGORIES.has(String(delivery.pricingCategory).toLowerCase())) {
      nonUtilityWarningCount += 1;
    }

    const deptKey = delivery.departmentId ?? "unknown";
    if (!byDeptMap.has(deptKey)) {
      byDeptMap.set(deptKey, {
        departmentId: delivery.departmentId ?? null,
        departmentName: delivery.department?.name ?? "Sem ministério",
        ...createEmptyBucket(),
      });
    }
    addDeliveryToBucket(byDeptMap.get(deptKey), delivery);

    if (!byEventMap.has(delivery.eventKey)) {
      const meta = WHATSAPP_EVENT_META[delivery.eventKey];
      byEventMap.set(delivery.eventKey, {
        eventKey: delivery.eventKey,
        label: meta?.label ?? delivery.eventKey,
        audience: meta?.audience ?? "VOLUNTEER",
        ...createEmptyBucket(),
      });
    }
    addDeliveryToBucket(byEventMap.get(delivery.eventKey), delivery);
  }

  const byDepartment = [...byDeptMap.values()].sort(
    (a, b) => b.estimatedCostCents - a.estimatedCostCents || b.total - a.total,
  );
  const byEvent = [...byEventMap.values()].sort(
    (a, b) => b.estimatedCostCents - a.estimatedCostCents || b.total - a.total,
  );

  const dispatched = Math.max(0, totalAttempted - blockedBudget);

  return {
    totalAttempted,
    queued,
    sent,
    delivered,
    read,
    failed,
    blockedBudget,
    billableCount,
    estimatedCostCents,
    confirmedDeliveredCostCents,
    nonUtilityWarningCount,
    deliveryRate: roundPercent(delivered, dispatched),
    readRate: roundPercent(read, delivered),
    failureRate: roundPercent(failed, dispatched),
    byDepartment,
    byEvent,
  };
}

function buildBudgetSummary({ yearMonth, monthlyBudgetCents, spentCents, blockedCount, billableCount, totalCount }) {
  const hasBudget = monthlyBudgetCents !== null && monthlyBudgetCents !== undefined;
  const remainingCents = hasBudget ? Math.max(0, monthlyBudgetCents - spentCents) : null;
  const percentUsed =
    hasBudget && monthlyBudgetCents > 0
      ? Math.round((spentCents / monthlyBudgetCents) * 100)
      : hasBudget
        ? spentCents > 0
          ? 100
          : 0
        : null;
  const limitReached = hasBudget ? spentCents >= monthlyBudgetCents : false;

  return {
    yearMonth,
    spentCents,
    monthlyBudgetCents: hasBudget ? monthlyBudgetCents : null,
    remainingCents,
    percentUsed,
    limitReached,
    blockedCount,
    billableCount,
    totalCount,
  };
}

function resolveEventMatrix(
  config,
  selectedPolicy,
  { allDepartments = [], policyMap = new Map(), includeCounts = false } = {},
) {
  const devDisabled = new Set(config.developerDisabledEvents);
  const adminDisabled = new Set(config.adminDisabledEvents);
  const adminDeptDisabled = selectedPolicy ? new Set(selectedPolicy.adminDisabledEvents ?? []) : new Set();
  const deptDisabled = selectedPolicy ? new Set(selectedPolicy.disabledEvents ?? []) : null;

  return WHATSAPP_EVENTS.map((event) => {
    const developerEnabled = config.developerMasterEnabled && !devDisabled.has(event.key);
    const adminGlobalEnabled = config.adminMasterEnabled && !adminDisabled.has(event.key);
    const adminDeptEnabled = selectedPolicy
      ? selectedPolicy.adminEnabled !== false && !adminDeptDisabled.has(event.key)
      : true;
    const adminEnabled = adminGlobalEnabled && adminDeptEnabled;
    const departmentEnabled = selectedPolicy ? selectedPolicy.enabled !== false && !deptDisabled.has(event.key) : null;

    let lockedBy = null;
    if (!developerEnabled) lockedBy = "DEVELOPER";
    else if (!adminEnabled) lockedBy = "ADMIN";

    const effectiveEnabled = developerEnabled && adminEnabled && (selectedPolicy ? departmentEnabled : true);

    const departmentDisabledCount = includeCounts
      ? allDepartments.filter((dept) => {
          const policy = policyMap.get(dept.id);
          return Boolean(
            policy &&
            (policy.enabled === false ||
              policy.adminEnabled === false ||
              policy.disabledEvents.includes(event.key) ||
              (policy.adminDisabledEvents ?? []).includes(event.key)),
          );
        }).length
      : undefined;

    return {
      key: event.key,
      label: event.label,
      description: event.description,
      audience: event.audience,
      templates: event.templates,
      developerEnabled,
      adminEnabled,
      departmentEnabled,
      effectiveEnabled,
      lockedBy,
      ...(includeCounts ? { departmentDisabledCount } : {}),
    };
  });
}

function isEventEnabledForDepartment(config, policy, eventKey) {
  if (!config.developerMasterEnabled || !config.adminMasterEnabled) return false;
  if (config.developerDisabledEvents.includes(eventKey)) return false;
  if (config.adminDisabledEvents.includes(eventKey)) return false;
  if (policy) {
    if (policy.enabled === false || policy.adminEnabled === false) return false;
    if (policy.disabledEvents.includes(eventKey)) return false;
    if ((policy.adminDisabledEvents ?? []).includes(eventKey)) return false;
  }
  return true;
}

const DEFAULT_DEPARTMENT_POLICY = Object.freeze({
  enabled: true,
  disabledEvents: [],
  adminEnabled: true,
  adminDisabledEvents: [],
});

const formatDepartmentPolicy = (department, policy) => ({
  id: department.id,
  name: department.name,
  enabled: policy?.enabled ?? true,
  disabledEvents: Array.isArray(policy?.disabledEvents) ? policy.disabledEvents : [],
  adminEnabled: policy?.adminEnabled ?? true,
  adminDisabledEvents: Array.isArray(policy?.adminDisabledEvents) ? policy.adminDisabledEvents : [],
  updatedAt: toIsoOrNull(policy?.updatedAt),
});

function buildRecentYearMonths(currentYm, count) {
  const base = Temporal.PlainYearMonth.from(currentYm);
  const months = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    months.push(base.subtract({ months: offset }).toString());
  }
  return months;
}

function formatWebhookStatus(rawStatus) {
  const upper = String(rawStatus ?? "").toUpperCase();
  if (upper === "SENT" || upper === "DELIVERED" || upper === "READ" || upper === "FAILED") {
    return upper;
  }
  return null;
}

function parseMetaTimestamp(value, fallback) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return fallback;
  return new Date(numeric * 1000);
}

export function createWhatsAppService({
  repository = defaultRepository,
  client = defaultClient,
  audit = auditLog,
  now = () => new Date(),
} = {}) {
  async function loadSettingsView(auth, requestedDepartmentId) {
    const [config, spend] = await Promise.all([
      repository.getConfig(),
      repository.getCurrentMonthSpendSummary(currentYearMonth(now())),
    ]);

    const strictAdmin = isStrictAdmin(auth);
    const generalManager = isGeneralManager(auth);
    const departmentScoped = canManageAnyDepartmentPolicy(auth);
    let departments = [];
    let selectedDepartmentId = null;
    let selectedPolicy = null;
    let allDeptRows = [];
    let policyMap = new Map();
    let pausedDepartmentsCount = 0;

    if (strictAdmin) {
      const [deptRows, policyRows] = await Promise.all([
        repository.listDepartments(null),
        repository.findDepartmentPolicies(null),
      ]);
      allDeptRows = deptRows;
      policyMap = new Map(policyRows.map((row) => [row.departmentId, row]));
      departments = deptRows.map((dept) => formatDepartmentPolicy(dept, policyMap.get(dept.id)));
      pausedDepartmentsCount = deptRows.filter((dept) => {
        const policy = policyMap.get(dept.id);
        return policy?.enabled === false || policy?.adminEnabled === false;
      }).length;

      if (requestedDepartmentId) {
        const exists = deptRows.some((dept) => dept.id === requestedDepartmentId);
        if (!exists) throw AppError.notFound("Ministério não encontrado");
        selectedDepartmentId = requestedDepartmentId;
        selectedPolicy = policyMap.get(requestedDepartmentId) ?? DEFAULT_DEPARTMENT_POLICY;
      } else {
        selectedDepartmentId = null;
        selectedPolicy = null;
      }
    } else if (generalManager) {
      const allowedIds = Array.isArray(auth.departmentIds) ? auth.departmentIds : [];
      const [deptRows, policyRows] = await Promise.all([
        repository.listDepartments(allowedIds),
        repository.findDepartmentPolicies(allowedIds),
      ]);
      allDeptRows = deptRows;
      policyMap = new Map(policyRows.map((row) => [row.departmentId, row]));
      departments = deptRows.map((dept) => formatDepartmentPolicy(dept, policyMap.get(dept.id)));

      if (requestedDepartmentId) {
        if (!allowedIds.includes(requestedDepartmentId)) {
          throw AppError.forbidden("Você só pode visualizar as configurações dos seus ministérios");
        }
        selectedDepartmentId = requestedDepartmentId;
      } else {
        selectedDepartmentId = departments[0]?.id ?? null;
      }
      selectedPolicy = selectedDepartmentId ? (policyMap.get(selectedDepartmentId) ?? DEFAULT_DEPARTMENT_POLICY) : null;
    }

    return {
      integration: {
        configured: client.isConfigured,
        webhookConfigured: client.webhookConfigured,
        apiVersion: client.apiVersion,
        maxMonthlyLimitCents: client.maxMonthlyLimitCents,
      },
      permissions: {
        canEditDeveloper: isDeveloper(auth),
        canEditAdmin: strictAdmin,
        canEditDepartment: departmentScoped,
        canViewReport: isAdmin(auth),
      },
      developer: {
        developerMasterEnabled: config.developerMasterEnabled,
        developerDisabledEvents: config.developerDisabledEvents,
        unitCostCents: config.unitCostCents,
        developerUpdatedAt: toIsoOrNull(config.developerUpdatedAt),
      },
      admin: {
        adminMasterEnabled: config.adminMasterEnabled,
        adminDisabledEvents: config.adminDisabledEvents,
        monthlyBudgetCents: config.monthlyBudgetCents,
        adminUpdatedAt: toIsoOrNull(config.adminUpdatedAt),
        ...(strictAdmin ? { pausedDepartmentsCount } : {}),
      },
      currentMonthBudget: buildBudgetSummary({
        yearMonth: currentYearMonth(now()),
        monthlyBudgetCents: config.monthlyBudgetCents,
        spentCents: spend.spentCents,
        blockedCount: spend.blockedCount,
        billableCount: spend.billableCount,
        totalCount: spend.totalCount,
      }),
      departments,
      selectedDepartmentId,
      events: resolveEventMatrix(config, selectedPolicy, {
        allDepartments: allDeptRows,
        policyMap,
        includeCounts: strictAdmin && !selectedDepartmentId,
      }),
    };
  }

  return {
    async getSettings(auth, { departmentId } = {}) {
      assertCanViewSettings(auth);
      return loadSettingsView(auth, departmentId);
    },

    async updateDeveloperSettings(auth, input) {
      assertCanEditDeveloperSettings(auth);
      const current = await repository.getConfig();
      await repository.upsertDeveloperConfig({
        developerMasterEnabled: input.developerMasterEnabled,
        developerDisabledEvents: input.developerDisabledEvents,
        unitCostCents: input.unitCostCents,
        now: now(),
      });
      audit.record("whatsapp.developer_settings.updated", {
        actorId: auth.id,
        previousMasterEnabled: current.developerMasterEnabled,
        nextMasterEnabled: input.developerMasterEnabled,
        previousUnitCostCents: current.unitCostCents,
        nextUnitCostCents: input.unitCostCents,
        disabledEventsCount: input.developerDisabledEvents.length,
      });
      return loadSettingsView(auth);
    },

    async updateAdminSettings(auth, input) {
      assertCanEditAdminSettings(auth);
      if (input.monthlyBudgetCents !== null && input.monthlyBudgetCents > client.maxMonthlyLimitCents) {
        throw AppError.unprocessable(
          `O limite mensal máximo permitido pelo servidor é R$ ${(client.maxMonthlyLimitCents / 100).toFixed(2).replace(".", ",")}`,
        );
      }

      const current = await repository.getConfig();
      const devDisabledSet = new Set(current.developerDisabledEvents);
      const currentAdminDisabledSet = new Set(current.adminDisabledEvents);
      const nextAdminDisabledSet = new Set(input.adminDisabledEvents);

      const triedToUnlockDevLocked = [...currentAdminDisabledSet].some(
        (key) => devDisabledSet.has(key) && !nextAdminDisabledSet.has(key),
      );
      if (triedToUnlockDevLocked) {
        throw AppError.conflict(
          "Um ou mais avisos estão desativados tecnicamente pelo desenvolvedor e não podem ser reativados agora",
        );
      }

      await repository.upsertAdminConfig({
        adminMasterEnabled: input.adminMasterEnabled,
        adminDisabledEvents: input.adminDisabledEvents,
        monthlyBudgetCents: input.monthlyBudgetCents,
        now: now(),
      });

      if (input.applyToAllDepartments) {
        const masterChanged = input.adminMasterEnabled !== current.adminMasterEnabled;
        const newlyEnabledEvents = current.adminDisabledEvents.filter((key) => !nextAdminDisabledSet.has(key));
        const enableEvents = [...new Set([...newlyEnabledEvents, ...(input.syncedEvents ?? [])])].filter(
          (key) => !devDisabledSet.has(key) && !nextAdminDisabledSet.has(key),
        );
        const shouldSyncMaster = masterChanged || Boolean(input.syncMasterToAll);

        if (
          (shouldSyncMaster || enableEvents.length > 0) &&
          typeof repository.syncAllDepartmentPolicies === "function"
        ) {
          await repository.syncAllDepartmentPolicies({
            enabled: shouldSyncMaster ? input.adminMasterEnabled : undefined,
            enableEvents,
          });
        }
      }

      audit.record("whatsapp.admin_settings.updated", {
        actorId: auth.id,
        previousMasterEnabled: current.adminMasterEnabled,
        nextMasterEnabled: input.adminMasterEnabled,
        previousMonthlyBudgetCents: current.monthlyBudgetCents,
        nextMonthlyBudgetCents: input.monthlyBudgetCents,
        disabledEventsCount: input.adminDisabledEvents.length,
        applyToAllDepartments: Boolean(input.applyToAllDepartments),
      });
      return loadSettingsView(auth);
    },

    async updateDepartmentSettings(auth, departmentId, input) {
      assertCanEditDepartmentSettings(auth, departmentId);
      const department = await repository.findDepartmentById(departmentId);
      if (!department) throw AppError.notFound("Ministério não encontrado");

      const [config, policies] = await Promise.all([
        repository.getConfig(),
        repository.findDepartmentPolicies([departmentId]),
      ]);
      const currentPolicy = {
        ...DEFAULT_DEPARTMENT_POLICY,
        ...(policies[0] ?? {}),
        disabledEvents: Array.isArray(policies[0]?.disabledEvents) ? policies[0].disabledEvents : [],
        adminDisabledEvents: Array.isArray(policies[0]?.adminDisabledEvents) ? policies[0].adminDisabledEvents : [],
      };

      const lockedByDev = new Set(config.developerDisabledEvents);
      const lockedByAdminGlobal = new Set(config.adminDisabledEvents);
      const lockedByAdminDept = new Set(currentPolicy.adminDisabledEvents);
      const currentDisabled = new Set(currentPolicy.disabledEvents);
      const nextDisabled = new Set(input.disabledEvents);

      if (isStrictAdmin(auth)) {
        const triedToUnlockGlobal = [...lockedByAdminDept, ...currentDisabled].some(
          (key) => (lockedByDev.has(key) || lockedByAdminGlobal.has(key)) && !nextDisabled.has(key),
        );
        if (triedToUnlockGlobal) {
          throw AppError.conflict(
            "Um ou mais avisos estão desabilitados globalmente ou temporariamente e não podem ser reativados apenas neste ministério",
          );
        }

        const nextAdminEnabled = input.enabled
          ? true
          : currentPolicy.enabled === false && currentPolicy.adminEnabled !== false
            ? true
            : false;
        const nextEnabled = input.enabled ? true : currentPolicy.enabled;

        const nextAdminDisabledEvents = [];
        const nextDeptDisabledEvents = [];
        for (const eventKey of WHATSAPP_EVENT_KEYS) {
          if (!nextDisabled.has(eventKey)) continue;
          const wasOnlyDeptDisabled = currentDisabled.has(eventKey) && !lockedByAdminDept.has(eventKey);
          if (wasOnlyDeptDisabled) {
            nextDeptDisabledEvents.push(eventKey);
          } else {
            nextAdminDisabledEvents.push(eventKey);
          }
        }

        await repository.upsertDepartmentPolicy(departmentId, {
          enabled: nextEnabled,
          disabledEvents: nextDeptDisabledEvents,
          adminEnabled: nextAdminEnabled,
          adminDisabledEvents: nextAdminDisabledEvents,
        });
        audit.record("whatsapp.department_settings.updated", {
          actorId: auth.id,
          departmentId,
          previousEnabled: currentPolicy.enabled,
          nextEnabled,
          previousAdminEnabled: currentPolicy.adminEnabled,
          nextAdminEnabled,
          disabledEventsCount: nextDeptDisabledEvents.length,
          adminDisabledEventsCount: nextAdminDisabledEvents.length,
        });
        return loadSettingsView(auth, departmentId);
      }

      if (input.enabled && currentPolicy.adminEnabled === false) {
        throw AppError.conflict("Os envios de WhatsApp deste ministério foram desabilitados pelo administrador");
      }

      const triedToUnlockLocked = [...currentDisabled, ...lockedByAdminDept].some(
        (key) =>
          (lockedByDev.has(key) || lockedByAdminGlobal.has(key) || lockedByAdminDept.has(key)) &&
          !nextDisabled.has(key),
      );
      if (triedToUnlockLocked) {
        throw AppError.conflict(
          "Um ou mais avisos foram desabilitados pelo administrador ou temporariamente e não podem ser reativados pelo ministério",
        );
      }

      await repository.upsertDepartmentPolicy(departmentId, {
        enabled: input.enabled,
        disabledEvents: input.disabledEvents.filter((key) => !lockedByAdminDept.has(key)),
      });
      audit.record("whatsapp.department_settings.updated", {
        actorId: auth.id,
        departmentId,
        previousEnabled: currentPolicy.enabled,
        nextEnabled: input.enabled,
        disabledEventsCount: input.disabledEvents.length,
      });
      return loadSettingsView(auth, departmentId);
    },

    async dispatchNotifications(entries = [], { except = null, leadershipEvents = [] } = {}) {
      const incomingEntries = Array.isArray(entries) ? entries : [];
      const incomingLeadershipEvents = Array.isArray(leadershipEvents) ? leadershipEvents : [];

      if (!client.isConfigured || (incomingEntries.length === 0 && incomingLeadershipEvents.length === 0)) {
        return { attempted: 0, sent: 0, failed: 0, blockedBudget: 0, skipped: incomingEntries.length };
      }

      const eligibleEntries = incomingEntries.filter((entry) => entry?.credentialId && entry?.message?.whatsapp);
      const regularEntries = eligibleEntries.filter(
        (entry) => !LEADERSHIP_EVENT_KEY_SET.has(entry.message.whatsapp.eventKey),
      );
      const looseLeadershipEntries = eligibleEntries.filter((entry) =>
        LEADERSHIP_EVENT_KEY_SET.has(entry.message.whatsapp.eventKey),
      );
      const consolidatedLeadershipEvents = consolidateLeadershipEvents(
        looseLeadershipEntries,
        incomingLeadershipEvents,
      );

      if (regularEntries.length === 0 && consolidatedLeadershipEvents.length === 0) {
        return { attempted: 0, sent: 0, failed: 0, blockedBudget: 0, skipped: incomingEntries.length };
      }

      const regularCredentialIds = [...new Set(regularEntries.map((entry) => entry.credentialId))];
      const leadershipDepartmentIds = [
        ...new Set(consolidatedLeadershipEvents.map((item) => item.message.whatsapp.departmentId).filter(Boolean)),
      ];
      const departmentIds = [
        ...new Set([
          ...regularEntries.map((entry) => entry.message.whatsapp.departmentId).filter(Boolean),
          ...leadershipDepartmentIds,
        ]),
      ];

      const [config, policies, recipients, leadershipCandidates] = await Promise.all([
        repository.getConfig(),
        departmentIds.length > 0 ? repository.findDepartmentPolicies(departmentIds) : [],
        regularCredentialIds.length > 0 ? repository.findRecipientsByIds(regularCredentialIds) : [],
        consolidatedLeadershipEvents.length > 0
          ? repository.findLeadershipCandidatesByDepartments(leadershipDepartmentIds)
          : { departmentLeaders: [], administrators: [] },
      ]);

      const policyMap = new Map(policies.map((policy) => [policy.departmentId, policy]));
      const recipientMap = new Map(recipients.map((person) => [person.id, person]));

      const deliveriesToSend = regularEntries.map((entry) => ({
        credentialId: entry.credentialId,
        message: entry.message,
        notificationId: entry.notificationId ?? null,
        resolvedRecipient: recipientMap.get(entry.credentialId) ?? null,
      }));

      for (const item of consolidatedLeadershipEvents) {
        const meta = item.message.whatsapp;
        const winners = selectPriorityLeadershipRecipients({
          departmentId: meta.departmentId,
          departmentLeaders: leadershipCandidates.departmentLeaders,
          administrators: leadershipCandidates.administrators,
          except,
        });
        for (const winner of winners) {
          deliveriesToSend.push({
            credentialId: winner.id,
            message: item.message,
            notificationId: item.notificationIdsByCredential?.[winner.id] ?? null,
            resolvedRecipient: winner,
          });
        }
      }

      const currentTime = now();
      const yearMonth = currentYearMonth(currentTime);

      const stats = { attempted: 0, sent: 0, failed: 0, blockedBudget: 0, skipped: 0 };

      for (const entry of deliveriesToSend) {
        const meta = entry.message.whatsapp;
        const recipient = entry.resolvedRecipient;

        if (!recipient || !recipient.phone || recipient.whatsappNotificationsEnabled === false) {
          stats.skipped += 1;
          continue;
        }

        const policy = meta.departmentId ? (policyMap.get(meta.departmentId) ?? null) : null;
        if (!isEventEnabledForDepartment(config, policy, meta.eventKey)) {
          stats.skipped += 1;
          continue;
        }

        const recipientPhoneHash = hashRecipientPhone(recipient.phone);
        const bodyParameters = buildTemplateBodyParameters(meta.templateName, {
          nome: recipient.name,
          ...meta.params,
        });
        const idempotencyKey = entry.notificationId ? `notif:${entry.notificationId}` : null;

        const reservation = await repository.reserveDelivery({
          yearMonth,
          eventKey: meta.eventKey,
          templateName: meta.templateName,
          departmentId: meta.departmentId ?? null,
          credentialId: recipient.id,
          recipientPhoneHash,
          idempotencyKey,
          unitCostCents: config.unitCostCents,
          monthlyBudgetCents: config.monthlyBudgetCents,
        });

        if (reservation.duplicate) {
          stats.skipped += 1;
          continue;
        }
        if (reservation.blockedByBudget) {
          stats.attempted += 1;
          stats.blockedBudget += 1;
          continue;
        }
        if (!reservation.allowed || !reservation.delivery) {
          stats.skipped += 1;
          continue;
        }

        stats.attempted += 1;
        const result = await client.sendTemplateMessage({
          to: recipient.phone,
          templateName: meta.templateName,
          bodyParameters,
        });

        if (result.ok) {
          await repository.markSent(reservation.delivery.id, result.providerMessageId, now());
          stats.sent += 1;
        } else {
          await repository.markFailed(
            reservation.delivery.id,
            { errorCode: result.errorCode, errorMessage: result.errorMessage },
            now(),
          );
          stats.failed += 1;
        }
      }

      return stats;
    },

    verifyWebhook(query) {
      const mode = query?.["hub.mode"];
      const verifyToken = query?.["hub.verify_token"];
      const challenge = query?.["hub.challenge"];

      if (!client.webhookVerifyToken) {
        throw AppError.serviceUnavailable("Webhook do WhatsApp não configurado no servidor");
      }
      if (mode === "subscribe" && verifyToken === client.webhookVerifyToken && challenge) {
        return String(challenge);
      }
      throw AppError.forbidden("Token de verificação do webhook inválido");
    },

    async handleWebhook({ rawBody, signature, payload }) {
      if (!client.appSecret) {
        throw AppError.serviceUnavailable("Assinatura do webhook do WhatsApp não configurada no servidor");
      }
      if (!verifyWebhookSignature(rawBody, signature, client.appSecret)) {
        throw AppError.unauthorized("Assinatura do webhook inválida");
      }

      const entries = Array.isArray(payload?.entry) ? payload.entry : [];
      const fallbackNow = now();

      for (const entry of entries) {
        const changes = Array.isArray(entry?.changes) ? entry.changes : [];
        for (const change of changes) {
          const statuses = Array.isArray(change?.value?.statuses) ? change.value.statuses : [];
          for (const statusItem of statuses) {
            const providerMessageId = statusItem?.id;
            const status = formatWebhookStatus(statusItem?.status);
            if (!providerMessageId || !status) continue;

            const error = Array.isArray(statusItem?.errors) ? statusItem.errors[0] : null;
            await repository.applyWebhookStatus({
              providerMessageId,
              status,
              occurredAt: parseMetaTimestamp(statusItem?.timestamp, fallbackNow),
              billable: typeof statusItem?.pricing?.billable === "boolean" ? statusItem.pricing.billable : undefined,
              pricingCategory: statusItem?.pricing?.category ?? null,
              errorCode: error?.code ? String(error.code) : null,
              errorMessage: error?.title ?? error?.message ?? null,
            });
          }
        }
      }

      return { received: true };
    },

    async getReport(auth, { yearMonth, historyMonths = 6 } = {}) {
      assertCanViewReport(auth);

      const currentTime = now();
      const today = toZoned(currentTime).toPlainDate();
      const currentYm = today.toPlainYearMonth().toString();
      const selectedYm = yearMonth ?? currentYm;
      const isCurrentMonth = selectedYm === currentYm;

      const availableMonths = buildRecentYearMonths(currentYm, AVAILABLE_MONTHS_COUNT).reverse();
      const historyYearMonths = buildRecentYearMonths(currentYm, historyMonths);
      const pastHistoryMonths = historyYearMonths.filter((ym) => ym !== currentYm);

      const [config, monthDeliveries, summaries, liveHistoryDeliveries, pastPolicies] = await Promise.all([
        repository.getConfig(),
        repository.getMonthDeliveries(selectedYm),
        repository.getMonthlySummaries([selectedYm, ...pastHistoryMonths]),
        repository.getDeliveriesByMonths(historyYearMonths),
        repository.findDepartmentPolicies(),
      ]);

      const summaryMap = new Map(summaries.map((item) => [item.yearMonth, item]));
      const selectedSummary = monthDeliveries.length === 0 ? (summaryMap.get(selectedYm) ?? null) : null;

      let totals;
      let byDepartment;
      let byEvent;
      let spentCents;
      let confirmedDeliveredCostCents;
      let nonUtilityWarningCount = 0;

      if (selectedSummary) {
        const dispatched = Math.max(0, selectedSummary.totalAttempted - selectedSummary.totalBlockedBudget);
        totals = {
          attempted: selectedSummary.totalAttempted,
          queued: 0,
          sent: selectedSummary.totalSent,
          delivered: selectedSummary.totalDelivered,
          read: selectedSummary.totalRead,
          failed: selectedSummary.totalFailed,
          blockedBudget: selectedSummary.totalBlockedBudget,
          billableCount: selectedSummary.billableCount,
          deliveryRate: roundPercent(selectedSummary.totalDelivered, dispatched),
          readRate: roundPercent(selectedSummary.totalRead, selectedSummary.totalDelivered),
          failureRate: roundPercent(selectedSummary.totalFailed, dispatched),
          nonUtilityWarningCount: 0,
        };
        byDepartment = Array.isArray(selectedSummary.byDepartment) ? selectedSummary.byDepartment : [];
        byEvent = Array.isArray(selectedSummary.byEvent) ? selectedSummary.byEvent : [];
        spentCents = selectedSummary.estimatedCostCents;
        confirmedDeliveredCostCents = selectedSummary.estimatedCostCents;
      } else {
        const agg = aggregateDeliveries(monthDeliveries);
        totals = {
          attempted: agg.totalAttempted,
          queued: agg.queued,
          sent: agg.sent,
          delivered: agg.delivered,
          read: agg.read,
          failed: agg.failed,
          blockedBudget: agg.blockedBudget,
          billableCount: agg.billableCount,
          deliveryRate: agg.deliveryRate,
          readRate: agg.readRate,
          failureRate: agg.failureRate,
          nonUtilityWarningCount: agg.nonUtilityWarningCount,
        };
        byDepartment = agg.byDepartment;
        byEvent = agg.byEvent;
        spentCents = agg.estimatedCostCents;
        confirmedDeliveredCostCents = agg.confirmedDeliveredCostCents;
        nonUtilityWarningCount = agg.nonUtilityWarningCount;
      }

      const selectedMonthObj = Temporal.PlainYearMonth.from(selectedYm);
      const daysInMonth = selectedMonthObj.daysInMonth;
      const elapsedDays = isCurrentMonth ? Math.max(1, today.day) : daysInMonth;
      const policyMap = new Map(pastPolicies.map((policy) => [policy.departmentId, policy]));

      const activeRateSpentCents = isCurrentMonth
        ? monthDeliveries.reduce((sum, delivery) => {
            if (!delivery.billable || !ACTIVE_BUDGET_STATUSES.has(delivery.status)) return sum;
            const deptPolicy = delivery.departmentId ? (policyMap.get(delivery.departmentId) ?? null) : null;
            return isEventEnabledForDepartment(config, deptPolicy, delivery.eventKey)
              ? sum + delivery.estimatedCostCents
              : sum;
          }, 0)
        : spentCents;

      const remainingDays = isCurrentMonth ? Math.max(0, daysInMonth - elapsedDays) : 0;
      const dailyAverageCents = Math.round(activeRateSpentCents / elapsedDays);
      let projectedMonthCents = isCurrentMonth
        ? spentCents + Math.round((activeRateSpentCents / elapsedDays) * remainingDays)
        : spentCents;

      let upcomingScheduledRemindersCount = 0;
      let upcomingScheduledRemindersCostCents = 0;

      if (
        isCurrentMonth &&
        config.developerMasterEnabled &&
        config.adminMasterEnabled &&
        !config.developerDisabledEvents.includes("SCHEDULE_REMINDER") &&
        !config.adminDisabledEvents.includes("SCHEDULE_REMINDER")
      ) {
        const tomorrow = today.add({ days: 1 });
        const firstOfNextMonth = today.toPlainYearMonth().add({ months: 1 }).toPlainDate({ day: 1 });
        const targets =
          Temporal.PlainDate.compare(tomorrow, firstOfNextMonth) < 0
            ? await repository.listUpcomingMonthReminderTargets({
                from: startOfLocalDay(tomorrow),
                until: startOfLocalDay(firstOfNextMonth),
              })
            : [];
        const count = targets.filter((item) => {
          const deptPolicy = item.schedule?.departmentId ? (policyMap.get(item.schedule.departmentId) ?? null) : null;
          return isEventEnabledForDepartment(config, deptPolicy, "SCHEDULE_REMINDER");
        }).length;
        upcomingScheduledRemindersCount = count;
        upcomingScheduledRemindersCostCents = count * config.unitCostCents;
        projectedMonthCents = Math.max(projectedMonthCents, spentCents + upcomingScheduledRemindersCostCents);
      }

      const closedMonthSummary = isCurrentMonth ? null : summaryMap.get(selectedYm);
      const budgetCents = closedMonthSummary ? closedMonthSummary.budgetCentsSnapshot : config.monthlyBudgetCents;
      const hasBudget = budgetCents !== null && budgetCents !== undefined;
      const remainingCents = hasBudget ? Math.max(0, budgetCents - spentCents) : null;
      const percentUsed =
        hasBudget && budgetCents > 0
          ? Math.round((spentCents / budgetCents) * 100)
          : hasBudget
            ? spentCents > 0
              ? 100
              : 0
            : null;
      const limitReached = hasBudget ? spentCents >= budgetCents : false;
      const projectedExceedsBudget = hasBudget ? projectedMonthCents > budgetCents : false;

      let estimatedExhaustionDay = null;
      if (isCurrentMonth && hasBudget && dailyAverageCents > 0) {
        if (limitReached) {
          estimatedExhaustionDay = today.day;
        } else {
          const extraDays = Math.ceil((budgetCents - spentCents) / dailyAverageCents);
          const candidateDay = today.day + extraDays;
          if (candidateDay <= daysInMonth) {
            estimatedExhaustionDay = candidateDay;
          }
        }
      }

      const confidence = elapsedDays >= 15 || !isCurrentMonth ? "high" : elapsedDays >= 7 ? "medium" : "low";

      const dailyBuckets = Array.from({ length: daysInMonth }, (_, idx) => {
        const day = idx + 1;
        const date = `${selectedYm}-${String(day).padStart(2, "0")}`;
        return { day, date, sent: 0, failed: 0, blockedBudget: 0, estimatedCostCents: 0 };
      });
      for (const delivery of monthDeliveries) {
        const localDate = localDateOf(new Date(delivery.createdAt));
        if (!localDate.startsWith(selectedYm)) continue;
        const dayNum = Number(localDate.slice(8, 10));
        const bucket = dailyBuckets[dayNum - 1];
        if (!bucket) continue;
        if (delivery.status === "FAILED") {
          bucket.failed += 1;
        } else if (delivery.status === "BLOCKED_BUDGET") {
          bucket.blockedBudget += 1;
        } else {
          bucket.sent += 1;
          if (delivery.billable) bucket.estimatedCostCents += delivery.estimatedCostCents;
        }
      }

      const liveByMonth = new Map();
      for (const delivery of liveHistoryDeliveries) {
        if (!liveByMonth.has(delivery.yearMonth)) liveByMonth.set(delivery.yearMonth, []);
        liveByMonth.get(delivery.yearMonth).push(delivery);
      }

      const monthlyHistory = historyYearMonths.map((ym) => {
        const monthRows = liveByMonth.get(ym) ?? [];
        const isCurrent = ym === currentYm;
        if (monthRows.length > 0) {
          const agg = aggregateDeliveries(monthRows);
          return {
            yearMonth: ym,
            isCurrent,
            source: "live",
            totalAttempted: agg.totalAttempted,
            totalDelivered: agg.delivered,
            totalRead: agg.read,
            totalFailed: agg.failed,
            totalBlockedBudget: agg.blockedBudget,
            billableCount: agg.billableCount,
            estimatedCostCents: agg.estimatedCostCents,
            budgetCentsSnapshot: isCurrent
              ? config.monthlyBudgetCents
              : (summaryMap.get(ym)?.budgetCentsSnapshot ?? null),
          };
        }
        const summary = summaryMap.get(ym);
        if (summary) {
          return {
            yearMonth: ym,
            isCurrent,
            source: "summary",
            totalAttempted: summary.totalAttempted,
            totalDelivered: summary.totalDelivered,
            totalRead: summary.totalRead,
            totalFailed: summary.totalFailed,
            totalBlockedBudget: summary.totalBlockedBudget,
            billableCount: summary.billableCount,
            estimatedCostCents: summary.estimatedCostCents,
            budgetCentsSnapshot: summary.budgetCentsSnapshot ?? null,
          };
        }
        return {
          yearMonth: ym,
          isCurrent,
          source: "empty",
          totalAttempted: 0,
          totalDelivered: 0,
          totalRead: 0,
          totalFailed: 0,
          totalBlockedBudget: 0,
          billableCount: 0,
          estimatedCostCents: 0,
          budgetCentsSnapshot: isCurrent ? config.monthlyBudgetCents : null,
        };
      });

      return {
        yearMonth: selectedYm,
        isCurrentMonth,
        canEditBudget: isStrictAdmin(auth),
        integration: {
          configured: client.isConfigured,
          webhookConfigured: client.webhookConfigured,
          maxMonthlyLimitCents: client.maxMonthlyLimitCents,
        },
        budget: {
          monthlyBudgetCents: hasBudget ? budgetCents : null,
          spentCents,
          confirmedDeliveredCostCents,
          remainingCents,
          percentUsed,
          limitReached,
          unitCostCents: config.unitCostCents,
          adminUpdatedAt: toIsoOrNull(config.adminUpdatedAt),
        },
        projection: {
          elapsedDays,
          daysInMonth,
          dailyAverageCents,
          projectedMonthCents,
          projectedExceedsBudget,
          estimatedExhaustionDay,
          upcomingScheduledRemindersCount,
          upcomingScheduledRemindersCostCents,
          confidence,
        },
        totals: { ...totals, nonUtilityWarningCount },
        byDepartment,
        byEvent,
        dailyTrend: dailyBuckets,
        monthlyHistory,
        availableMonths,
      };
    },
  };
}

export const whatsappService = createWhatsAppService();
