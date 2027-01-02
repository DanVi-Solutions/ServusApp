import { createHmac } from "node:crypto";
import { describe, expect, jest, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

const { createNotifier } = require("../../notifications/notifications.notifier.js");
const { ROLES } = require("../../../shared/auth/roles.js");
const { messages } = require("../../notifications/notifications.messages.js");
const {
  WHATSAPP_EVENT_KEYS,
  WHATSAPP_TEMPLATES,
  buildTemplateBodyParameters,
  sanitizeTemplateParam,
} = require("../whatsapp.catalog.js");
const { verifyWebhookSignature } = require("../whatsapp.client.js");
const { createWhatsAppService } = require("../whatsapp.service.js");

const DEPT_1 = "11111111-1111-4111-8111-111111111111";
const DEPT_2 = "22222222-2222-4222-8222-222222222222";

const makeActor = (role, id, departmentIds = []) => ({
  id,
  role,
  status: "ACTIVE",
  departmentIds,
});

const dev = makeActor(ROLES.DEVELOPER, "dev-1");
const admin = makeActor(ROLES.ADMINISTRATOR, "admin-1");
const gm = makeActor(ROLES.GENERAL_MANAGER, "gm-1", [DEPT_1]);
const dm = makeActor(ROLES.DEPARTMENT_MANAGER, "dm-1", [DEPT_1]);
const scheduler = makeActor(ROLES.SCHEDULER_MANAGER, "sm-1", [DEPT_1]);
const volunteer = makeActor(ROLES.VOLUNTEER, "vol-1", [DEPT_1]);

function createInMemoryHarness({
  initialConfig = {},
  initialPolicies = [],
  recipients = [],
  clientConfigured = true,
  webhookVerifyToken = "verify-token",
  appSecret = "app-secret-123",
  maxMonthlyLimitCents = 50000,
  nowIso = "2026-12-10T15:00:00.000Z",
} = {}) {
  let config = {
    developerMasterEnabled: true,
    adminMasterEnabled: true,
    unitCostCents: 10,
    monthlyBudgetCents: null,
    developerDisabledEvents: [],
    adminDisabledEvents: [],
    developerUpdatedAt: null,
    adminUpdatedAt: null,
    updatedAt: null,
    ...initialConfig,
  };

  const departments = new Map([
    [DEPT_1, { id: DEPT_1, name: "Mídia" }],
    [DEPT_2, { id: DEPT_2, name: "Louvor" }],
  ]);

  const policies = new Map(initialPolicies.map((p) => [p.departmentId, { ...p }]));
  const deliveries = [];
  const summaries = new Map();
  let seq = 1;

  const repository = {
    async getConfig() {
      return { ...config };
    },
    async upsertDeveloperConfig(data) {
      config = {
        ...config,
        developerMasterEnabled: data.developerMasterEnabled,
        developerDisabledEvents: [...data.developerDisabledEvents],
        unitCostCents: data.unitCostCents,
        developerUpdatedAt: data.now,
      };
      return { ...config };
    },
    async upsertAdminConfig(data) {
      config = {
        ...config,
        adminMasterEnabled: data.adminMasterEnabled,
        adminDisabledEvents: [...data.adminDisabledEvents],
        monthlyBudgetCents: data.monthlyBudgetCents,
        adminUpdatedAt: data.now,
      };
      return { ...config };
    },
    async listDepartments(ids = null) {
      const list = [...departments.values()];
      return Array.isArray(ids) ? list.filter((d) => ids.includes(d.id)) : list;
    },
    async findDepartmentById(id) {
      return departments.get(id) ?? null;
    },
    async findDepartmentPolicies(ids = null) {
      const list = [...policies.values()];
      return Array.isArray(ids) ? list.filter((p) => ids.includes(p.departmentId)) : list;
    },
    async upsertDepartmentPolicy(departmentId, data) {
      const existing = policies.get(departmentId) ?? {
        departmentId,
        enabled: true,
        disabledEvents: [],
        adminEnabled: true,
        adminDisabledEvents: [],
      };
      const saved = {
        ...existing,
        ...(data.enabled !== undefined && { enabled: data.enabled }),
        ...(data.disabledEvents !== undefined && { disabledEvents: [...data.disabledEvents] }),
        ...(data.adminEnabled !== undefined && { adminEnabled: data.adminEnabled }),
        ...(data.adminDisabledEvents !== undefined && {
          adminDisabledEvents: [...data.adminDisabledEvents],
        }),
        updatedAt: new Date(nowIso),
      };
      policies.set(departmentId, saved);
      return saved;
    },
    async findRecipientsByIds(ids) {
      return recipients.filter((r) => ids.includes(r.id) && r.role !== "DEVELOPER");
    },
    async findLeadershipCandidatesByDepartments(departmentIds) {
      const uniqueIds = [...new Set((departmentIds ?? []).filter(Boolean))];
      const departmentLeaders = recipients.filter(
        (r) =>
          ["ACTIVE", "RECOVERING"].includes(r.status ?? "ACTIVE") &&
          ["SCHEDULER_MANAGER", "DEPARTMENT_MANAGER", "GENERAL_MANAGER"].includes(r.role) &&
          Array.isArray(r.departmentIds) &&
          r.departmentIds.some((deptId) => uniqueIds.includes(deptId)),
      );
      const administrators = recipients.filter(
        (r) => ["ACTIVE", "RECOVERING"].includes(r.status ?? "ACTIVE") && r.role === "ADMINISTRATOR",
      );
      return { departmentLeaders, administrators };
    },
    async reserveDelivery(payload) {
      if (payload.idempotencyKey && deliveries.some((d) => d.idempotencyKey === payload.idempotencyKey)) {
        return { allowed: false, duplicate: true, blockedByBudget: false, delivery: null };
      }
      if (payload.monthlyBudgetCents !== null && payload.monthlyBudgetCents !== undefined) {
        const spent = deliveries
          .filter(
            (d) =>
              d.yearMonth === payload.yearMonth &&
              d.billable &&
              ["QUEUED", "SENT", "DELIVERED", "READ"].includes(d.status),
          )
          .reduce((sum, d) => sum + d.estimatedCostCents, 0);
        if (spent + payload.unitCostCents > payload.monthlyBudgetCents) {
          const blocked = {
            id: `del-${seq++}`,
            ...payload,
            status: "BLOCKED_BUDGET",
            billable: false,
            estimatedCostCents: 0,
            department: departments.get(payload.departmentId) ?? null,
            createdAt: new Date(nowIso),
          };
          deliveries.push(blocked);
          return { allowed: false, duplicate: false, blockedByBudget: true, delivery: blocked };
        }
      }
      const delivery = {
        id: `del-${seq++}`,
        ...payload,
        status: "QUEUED",
        billable: true,
        estimatedCostCents: payload.unitCostCents,
        department: departments.get(payload.departmentId) ?? null,
        createdAt: new Date(nowIso),
        providerMessageId: null,
      };
      deliveries.push(delivery);
      return { allowed: true, duplicate: false, blockedByBudget: false, delivery };
    },
    async markSent(id, providerMessageId, sentAt) {
      const target = deliveries.find((d) => d.id === id);
      if (target) {
        target.status = "SENT";
        target.providerMessageId = providerMessageId;
        target.sentAt = sentAt;
      }
      return target;
    },
    async markFailed(id, { errorCode, errorMessage }, failedAt) {
      const target = deliveries.find((d) => d.id === id);
      if (target) {
        target.status = "FAILED";
        target.billable = false;
        target.estimatedCostCents = 0;
        target.errorCode = errorCode;
        target.errorMessage = errorMessage;
        target.failedAt = failedAt;
      }
      return target;
    },
    async applyWebhookStatus({
      providerMessageId,
      status,
      occurredAt,
      billable,
      pricingCategory,
      errorCode,
      errorMessage,
    }) {
      const rank = { BLOCKED_BUDGET: 0, QUEUED: 1, SENT: 2, DELIVERED: 3, READ: 4, FAILED: 5 };
      const target = deliveries.find((d) => d.providerMessageId === providerMessageId);
      if (!target) return null;
      const shouldAdvance =
        status === "FAILED"
          ? target.status !== "READ"
          : (rank[status] ?? 0) > (rank[target.status] ?? 0) && target.status !== "FAILED";
      if (shouldAdvance) target.status = status;
      if (status === "DELIVERED" && !target.deliveredAt) target.deliveredAt = occurredAt;
      if (status === "READ" && !target.readAt) target.readAt = occurredAt;
      if (status === "FAILED") {
        target.billable = false;
        target.estimatedCostCents = 0;
        target.errorCode = errorCode;
        target.errorMessage = errorMessage;
      } else if (typeof billable === "boolean") {
        target.billable = billable;
        if (!billable) target.estimatedCostCents = 0;
      }
      if (pricingCategory) target.pricingCategory = pricingCategory;
      return target;
    },
    async getCurrentMonthSpendSummary(yearMonth) {
      const monthRows = deliveries.filter((d) => d.yearMonth === yearMonth);
      const spentCents = monthRows
        .filter((d) => d.billable && ["QUEUED", "SENT", "DELIVERED", "READ"].includes(d.status))
        .reduce((sum, d) => sum + d.estimatedCostCents, 0);
      return {
        spentCents,
        billableCount: monthRows.filter((d) => d.billable && ["QUEUED", "SENT", "DELIVERED", "READ"].includes(d.status))
          .length,
        blockedCount: monthRows.filter((d) => d.status === "BLOCKED_BUDGET").length,
        totalCount: monthRows.length,
      };
    },
    async getMonthDeliveries(yearMonth) {
      return deliveries.filter((d) => d.yearMonth === yearMonth);
    },
    async getDeliveriesByMonths(yearMonths) {
      return deliveries.filter((d) => yearMonths.includes(d.yearMonth));
    },
    async getMonthlySummaries(yearMonths) {
      return yearMonths.map((ym) => summaries.get(ym)).filter(Boolean);
    },
    async syncAllDepartmentPolicies({ enabled, enableEvents = [] }) {
      const enableSet = new Set(enableEvents);
      for (const [id, policy] of policies.entries()) {
        const nextEnabled = typeof enabled === "boolean" ? enabled : policy.enabled;
        const nextAdminEnabled = typeof enabled === "boolean" ? enabled : (policy.adminEnabled ?? true);
        const nextDisabled =
          enableSet.size > 0
            ? policy.disabledEvents.filter((eventKey) => !enableSet.has(eventKey))
            : policy.disabledEvents;
        const currentAdminDisabled = Array.isArray(policy.adminDisabledEvents) ? policy.adminDisabledEvents : [];
        const nextAdminDisabled =
          enableSet.size > 0
            ? currentAdminDisabled.filter((eventKey) => !enableSet.has(eventKey))
            : currentAdminDisabled;
        policies.set(id, {
          ...policy,
          enabled: nextEnabled,
          adminEnabled: nextAdminEnabled,
          disabledEvents: nextDisabled,
          adminDisabledEvents: nextAdminDisabled,
        });
      }
    },
    async listUpcomingMonthReminderTargets() {
      return [
        { confirmedAt: null, schedule: { departmentId: DEPT_1 } },
        { confirmedAt: null, schedule: { departmentId: DEPT_1 } },
        { confirmedAt: new Date(nowIso), schedule: { departmentId: DEPT_1 } },
        { confirmedAt: null, schedule: { departmentId: DEPT_2 } },
        { confirmedAt: new Date(nowIso), schedule: { departmentId: DEPT_2 } },
        { confirmedAt: new Date(nowIso), schedule: { departmentId: DEPT_2 } },
      ];
    },
  };

  let msgSeq = 1;
  const client = {
    isConfigured: clientConfigured,
    webhookConfigured: true,
    apiVersion: "v27.0",
    maxMonthlyLimitCents,
    webhookVerifyToken,
    appSecret,
    sendTemplateMessage: jest.fn(async () => ({
      ok: true,
      providerMessageId: `wamid.${msgSeq++}`,
      errorCode: null,
      errorMessage: null,
    })),
  };

  const audit = { record: jest.fn() };
  const service = createWhatsAppService({ repository, client, audit, now: () => new Date(nowIso) });

  return { service, repository, client, audit, deliveries, summaries };
}

const sampleSchedule = (overrides = {}) => ({
  id: "sch-1",
  name: "Culto de Domingo",
  scheduleAt: new Date("2026-12-20T21:00:00.000Z"),
  department: { id: DEPT_1, name: "Mídia" },
  ...overrides,
});

describe("WhatsApp catalog and message mappings", () => {
  test("sanitizes newlines, tabs and repeated spaces in template parameters", () => {
    expect(sanitizeTemplateParam("Linha 1\n\tLinha  2\r\nLinha 3")).toBe("Linha 1 Linha 2 Linha 3");
    expect(sanitizeTemplateParam("")).toBe("-");
  });

  test("maps all 12 templates with named parameters and omits WhatsApp for scheduleRenamed", () => {
    expect(Object.keys(WHATSAPP_TEMPLATES)).toHaveLength(12);
    expect(WHATSAPP_EVENT_KEYS).toHaveLength(10);

    const schedule = sampleSchedule();
    const pendingReminder = messages.scheduleReminder(schedule, { confirmed: false });
    const confirmedReminder = messages.scheduleReminder(schedule, { confirmed: true });
    expect(pendingReminder.whatsapp.eventKey).toBe("SCHEDULE_REMINDER");
    expect(pendingReminder.whatsapp.templateName).toBe("servus_lembrete_escala_pendente");
    expect(pendingReminder.whatsapp.params).toEqual({
      escala: "Culto de Domingo",
      ministerio: "Mídia",
      hora: "18:00",
    });
    expect(confirmedReminder.whatsapp.eventKey).toBe("SCHEDULE_REMINDER");
    expect(confirmedReminder.whatsapp.templateName).toBe("servus_lembrete_escala_confirmada");
    expect(confirmedReminder.whatsapp.params).toEqual({
      escala: "Culto de Domingo",
      ministerio: "Mídia",
      hora: "18:00",
    });

    const pendingParams = buildTemplateBodyParameters("servus_lembrete_escala_pendente", {
      nome: "Lucas",
      ...pendingReminder.whatsapp.params,
    });
    const confirmedParams = buildTemplateBodyParameters("servus_lembrete_escala_confirmada", {
      nome: "Lucas",
      ...confirmedReminder.whatsapp.params,
    });
    expect(pendingParams.map((p) => p.parameter_name)).toEqual(["nome", "escala", "ministerio", "hora"]);
    expect(confirmedParams.map((p) => p.parameter_name)).toEqual(["nome", "escala", "ministerio", "hora"]);
    expect(pendingParams.find((p) => p.parameter_name === "hora").text).toBe("18:00");
    expect(confirmedParams.find((p) => p.parameter_name === "hora").text).toBe("18:00");

    expect(
      messages.scheduleReminder(schedule, { confirmed: false, now: new Date("2026-12-19T21:00:00.000Z") }).whatsapp,
    ).toBeDefined();
    expect(
      messages.scheduleReminder(schedule, { confirmed: false, now: new Date("2026-12-20T13:00:00.000Z") }).whatsapp,
    ).toBeUndefined();

    const mapped = [
      messages.scheduleAssigned(schedule),
      messages.schedulesAssigned([schedule, sampleSchedule({ id: "sch-2" })]),
      pendingReminder,
      confirmedReminder,
      messages.scheduleMoved(schedule),
      messages.scheduleCancelled(schedule),
      messages.scheduleUnassigned(schedule),
      messages.changeRequestReceived("Lucas", schedule),
      messages.changeRequestAccepted("Ana", schedule),
      messages.changeRequestRejected("Ana", schedule),
      messages.assignmentDeclined("Lucas", schedule),
      messages.unavailabilityConflict("Lucas", schedule),
    ];

    const seenTemplates = new Set();
    for (const msg of mapped) {
      expect(msg.whatsapp).toBeDefined();
      seenTemplates.add(msg.whatsapp.templateName);
      const params = buildTemplateBodyParameters(msg.whatsapp.templateName, {
        nome: "Maria",
        ...msg.whatsapp.params,
      });
      expect(params.every((p) => p.type === "text" && p.parameter_name && p.text)).toBe(true);
    }

    expect(seenTemplates.size).toBe(12);
    expect(messages.scheduleRenamed(schedule, "Antigo").whatsapp).toBeUndefined();
  });
});

describe("WhatsApp strict permissions and cascade", () => {
  test("enforces ethical separation between DEVELOPER and ADMINISTRATOR", async () => {
    const { service, audit } = createInMemoryHarness();

    await expect(service.getSettings(dm)).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.getSettings(scheduler)).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.getSettings(volunteer)).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.getReport(gm)).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.getReport(dm)).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      service.updateAdminSettings(dev, {
        adminMasterEnabled: true,
        adminDisabledEvents: [],
        monthlyBudgetCents: 1000,
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      service.updateDeveloperSettings(admin, {
        developerMasterEnabled: true,
        developerDisabledEvents: [],
        unitCostCents: 10,
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      service.updateAdminSettings(admin, {
        adminMasterEnabled: true,
        adminDisabledEvents: [],
        monthlyBudgetCents: 999999,
      }),
    ).rejects.toMatchObject({ statusCode: 422 });

    await service.updateDeveloperSettings(dev, {
      developerMasterEnabled: true,
      developerDisabledEvents: ["SCHEDULE_REMINDER"],
      unitCostCents: 8,
    });
    expect(audit.record).toHaveBeenCalledWith("whatsapp.developer_settings.updated", expect.any(Object));

    await service.updateAdminSettings(admin, {
      adminMasterEnabled: true,
      adminDisabledEvents: ["SCHEDULE_REMINDER", "SCHEDULE_CANCELLED"],
      monthlyBudgetCents: 5000,
    });

    await expect(
      service.updateAdminSettings(admin, {
        adminMasterEnabled: true,
        adminDisabledEvents: ["SCHEDULE_CANCELLED"],
        monthlyBudgetCents: 5000,
      }),
    ).rejects.toMatchObject({ statusCode: 409 });

    await expect(
      service.updateDepartmentSettings(dm, DEPT_1, {
        enabled: true,
        disabledEvents: [],
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    await service.updateDepartmentSettings(gm, DEPT_1, {
      enabled: true,
      disabledEvents: ["SCHEDULE_CANCELLED", "SCHEDULE_RESCHEDULED"],
    });

    await expect(
      service.updateDepartmentSettings(gm, DEPT_2, { enabled: true, disabledEvents: [] }),
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      service.updateDepartmentSettings(gm, DEPT_1, { enabled: true, disabledEvents: [] }),
    ).rejects.toMatchObject({ statusCode: 409 });

    await service.updateDepartmentSettings(admin, DEPT_2, {
      enabled: false,
      disabledEvents: ["SCHEDULE_RESCHEDULED"],
    });

    const allViewBefore = await service.getSettings(admin);
    expect(allViewBefore.selectedDepartmentId).toBeNull();
    expect(allViewBefore.admin.pausedDepartmentsCount).toBe(1);
    expect(allViewBefore.events.find((e) => e.key === "SCHEDULE_RESCHEDULED").departmentDisabledCount).toBe(2);

    const allViewAfter = await service.updateAdminSettings(admin, {
      adminMasterEnabled: true,
      adminDisabledEvents: ["SCHEDULE_REMINDER", "SCHEDULE_CANCELLED"],
      monthlyBudgetCents: 5000,
      applyToAllDepartments: true,
      syncMasterToAll: true,
      syncedEvents: ["SCHEDULE_RESCHEDULED"],
    });
    expect(allViewAfter.admin.pausedDepartmentsCount).toBe(0);
    expect(allViewAfter.events.find((e) => e.key === "SCHEDULE_RESCHEDULED").departmentDisabledCount).toBe(0);

    const devReport = await service.getReport(dev);
    const adminReport = await service.getReport(admin);
    expect(devReport.canEditBudget).toBe(false);
    expect(adminReport.canEditBudget).toBe(true);
  });

  test("projects remaining reminders and daily pace honoring per-department policies", async () => {
    const recipients = [
      {
        id: "vol-a",
        name: "Ana",
        phone: "+5561999990001",
        status: "ACTIVE",
        role: "VOLUNTEER",
        whatsappNotificationsEnabled: true,
      },
    ];
    const { service } = createInMemoryHarness({
      initialConfig: { unitCostCents: 100, monthlyBudgetCents: 5000 },
      initialPolicies: [
        { departmentId: DEPT_1, enabled: true, disabledEvents: [] },
        { departmentId: DEPT_2, enabled: false, disabledEvents: [] },
      ],
      recipients,
      nowIso: "2026-12-10T15:00:00.000Z",
    });

    await service.dispatchNotifications([
      { credentialId: "vol-a", message: messages.scheduleAssigned(sampleSchedule()), notificationId: "p-1" },
    ]);

    const beforeDisable = await service.getReport(admin);
    expect(beforeDisable.projection.upcomingScheduledRemindersCount).toBe(3);
    expect(beforeDisable.projection.upcomingScheduledRemindersCostCents).toBe(300);
    expect(beforeDisable.projection.dailyAverageCents).toBe(10);

    await service.updateDepartmentSettings(admin, DEPT_1, {
      enabled: true,
      disabledEvents: ["SCHEDULE_REMINDER", "SCHEDULE_ASSIGNED"],
    });

    const afterDisable = await service.getReport(admin);
    expect(afterDisable.projection.upcomingScheduledRemindersCount).toBe(0);
    expect(afterDisable.projection.dailyAverageCents).toBe(0);
    expect(afterDisable.projection.projectedMonthCents).toBe(100);
  });

  test("locks per-department options disabled by ADMINISTRATOR for GENERAL_MANAGER", async () => {
    const recipients = [
      {
        id: "vol-a",
        name: "Ana",
        phone: "+5561999990001",
        status: "ACTIVE",
        role: "VOLUNTEER",
        whatsappNotificationsEnabled: true,
      },
    ];
    const { service, client } = createInMemoryHarness({ recipients });

    await service.updateDepartmentSettings(admin, DEPT_1, {
      enabled: true,
      disabledEvents: ["SCHEDULE_ASSIGNED"],
    });

    const gmView = await service.getSettings(gm, { departmentId: DEPT_1 });
    const assignedEvent = gmView.events.find((e) => e.key === "SCHEDULE_ASSIGNED");
    expect(assignedEvent.adminEnabled).toBe(false);
    expect(assignedEvent.lockedBy).toBe("ADMIN");

    await expect(
      service.updateDepartmentSettings(gm, DEPT_1, {
        enabled: true,
        disabledEvents: [],
      }),
    ).rejects.toMatchObject({ statusCode: 409 });

    const skippedStats = await service.dispatchNotifications([
      { credentialId: "vol-a", message: messages.scheduleAssigned(sampleSchedule()), notificationId: "lock-1" },
    ]);
    expect(skippedStats.skipped).toBe(1);
    expect(client.sendTemplateMessage).not.toHaveBeenCalled();

    await service.updateDepartmentSettings(admin, DEPT_1, {
      enabled: false,
      disabledEvents: ["SCHEDULE_ASSIGNED"],
    });
    await expect(
      service.updateDepartmentSettings(gm, DEPT_1, {
        enabled: true,
        disabledEvents: ["SCHEDULE_ASSIGNED"],
      }),
    ).rejects.toMatchObject({ statusCode: 409 });

    await service.updateDepartmentSettings(admin, DEPT_1, {
      enabled: true,
      disabledEvents: [],
    });
    const gmUnlocked = await service.getSettings(gm, { departmentId: DEPT_1 });
    expect(gmUnlocked.events.find((e) => e.key === "SCHEDULE_ASSIGNED").lockedBy).toBeNull();
    await expect(
      service.updateDepartmentSettings(gm, DEPT_1, {
        enabled: true,
        disabledEvents: [],
      }),
    ).resolves.toMatchObject({ selectedDepartmentId: DEPT_1 });
  });
});

describe("WhatsApp dispatch, budget guard, webhook and report", () => {
  test("respects opt-out, cascade locks, budget cap and refunds failed sends", async () => {
    const recipients = [
      {
        id: "vol-a",
        name: "Ana",
        phone: "+5561999990001",
        status: "ACTIVE",
        role: "VOLUNTEER",
        whatsappNotificationsEnabled: true,
      },
      {
        id: "vol-b",
        name: "Bia",
        phone: "+5561999990002",
        status: "ACTIVE",
        role: "VOLUNTEER",
        whatsappNotificationsEnabled: true,
      },
      {
        id: "vol-optout",
        name: "Caio",
        phone: "+5561999990003",
        status: "ACTIVE",
        role: "VOLUNTEER",
        whatsappNotificationsEnabled: false,
      },
    ];
    const { service, client, deliveries } = createInMemoryHarness({
      initialConfig: { unitCostCents: 100, monthlyBudgetCents: 100 },
      recipients,
    });

    const msg = messages.scheduleAssigned(sampleSchedule());
    const result = await service.dispatchNotifications([
      { credentialId: "vol-optout", message: msg, notificationId: "n-0" },
      { credentialId: "vol-a", message: msg, notificationId: "n-1" },
      { credentialId: "vol-b", message: msg, notificationId: "n-2" },
    ]);

    expect(result).toEqual({ attempted: 2, sent: 1, failed: 0, blockedBudget: 1, skipped: 1 });
    expect(client.sendTemplateMessage).toHaveBeenCalledTimes(1);
    expect(deliveries.find((d) => d.idempotencyKey === "notif:n-2").status).toBe("BLOCKED_BUDGET");

    const dup = await service.dispatchNotifications([{ credentialId: "vol-a", message: msg, notificationId: "n-1" }]);
    expect(dup.skipped).toBe(1);

    const failHarness = createInMemoryHarness({
      initialConfig: { unitCostCents: 50, monthlyBudgetCents: 50 },
      recipients,
    });
    failHarness.client.sendTemplateMessage.mockResolvedValueOnce({
      ok: false,
      providerMessageId: null,
      errorCode: "131026",
      errorMessage: "Número indisponível",
    });

    const failStats = await failHarness.service.dispatchNotifications([
      { credentialId: "vol-a", message: msg, notificationId: "n-fail" },
      { credentialId: "vol-b", message: msg, notificationId: "n-after-fail" },
    ]);

    expect(failStats).toEqual({ attempted: 2, sent: 1, failed: 1, blockedBudget: 0, skipped: 0 });
    expect(failHarness.deliveries[0].billable).toBe(false);
    expect(failHarness.deliveries[0].estimatedCostCents).toBe(0);
    expect(failHarness.deliveries[1].status).toBe("SENT");
  });

  test("validates webhook verification, HMAC signature, status progression and pricing warnings", async () => {
    const recipients = [
      {
        id: "vol-a",
        name: "Ana",
        phone: "+5561999990001",
        status: "ACTIVE",
        role: "VOLUNTEER",
        whatsappNotificationsEnabled: true,
      },
    ];
    const { service, deliveries } = createInMemoryHarness({
      initialConfig: { unitCostCents: 10, monthlyBudgetCents: 500 },
      recipients,
    });

    expect(
      service.verifyWebhook({ "hub.mode": "subscribe", "hub.verify_token": "verify-token", "hub.challenge": "abc" }),
    ).toBe("abc");
    expect(() =>
      service.verifyWebhook({ "hub.mode": "subscribe", "hub.verify_token": "wrong", "hub.challenge": "abc" }),
    ).toThrow();

    await service.dispatchNotifications([
      { credentialId: "vol-a", message: messages.scheduleAssigned(sampleSchedule()), notificationId: "n-wh" },
    ]);
    const messageId = deliveries[0].providerMessageId;

    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                statuses: [
                  {
                    id: messageId,
                    status: "read",
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    pricing: { billable: true, category: "marketing" },
                  },
                  {
                    id: messageId,
                    status: "delivered",
                    timestamp: String(Math.floor(Date.now() / 1000)),
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const rawBody = Buffer.from(JSON.stringify(payload));
    const signature = `sha256=${createHmac("sha256", "app-secret-123").update(rawBody).digest("hex")}`;

    expect(verifyWebhookSignature(rawBody, signature, "app-secret-123")).toBe(true);
    await expect(service.handleWebhook({ rawBody, signature: "sha256=bad", payload })).rejects.toMatchObject({
      statusCode: 401,
    });

    await service.handleWebhook({ rawBody, signature, payload });
    expect(deliveries[0].status).toBe("READ");
    expect(deliveries[0].pricingCategory).toBe("marketing");

    const report = await service.getReport(admin, { historyMonths: 3 });
    expect(report.totals.read).toBe(1);
    expect(report.totals.nonUtilityWarningCount).toBe(1);
    expect(report.budget.remainingCents).toBe(490);
    expect(report.projection.upcomingScheduledRemindersCount).toBe(6);
    expect(report.byDepartment[0].departmentName).toBe("Mídia");
  });
});

describe("WhatsApp leadership priority cascade", () => {
  const makePerson = ({
    id,
    name,
    role,
    phone = "+5561999990001",
    whatsappNotificationsEnabled = true,
    departmentIds = [],
    status = "ACTIVE",
  }) => ({
    id,
    name,
    role,
    phone,
    whatsappNotificationsEnabled,
    departmentIds,
    status,
  });

  const sentToPhones = (client) => client.sendTemplateMessage.mock.calls.map(([payload]) => payload.to);

  test("sends only to SCHEDULER_MANAGER(s) when present, ignoring lower priority roles", async () => {
    const recipients = [
      makePerson({
        id: "sm-1",
        name: "Sofia",
        role: ROLES.SCHEDULER_MANAGER,
        phone: "+5561900000001",
        departmentIds: [DEPT_1],
      }),
      makePerson({
        id: "sm-2",
        name: "Sérgio",
        role: ROLES.SCHEDULER_MANAGER,
        phone: "+5561900000002",
        departmentIds: [DEPT_1],
      }),
      makePerson({
        id: "dm-1",
        name: "Davi",
        role: ROLES.DEPARTMENT_MANAGER,
        phone: "+5561900000003",
        departmentIds: [DEPT_1],
      }),
      makePerson({
        id: "gm-1",
        name: "Gabi",
        role: ROLES.GENERAL_MANAGER,
        phone: "+5561900000004",
        departmentIds: [DEPT_1],
      }),
      makePerson({ id: "admin-1", name: "Adm", role: ROLES.ADMINISTRATOR, phone: "+5561900000005" }),
      makePerson({ id: "dev-1", name: "Dev", role: ROLES.DEVELOPER, phone: "+5561900000006" }),
    ];
    const { service, client } = createInMemoryHarness({ recipients });

    const stats = await service.dispatchNotifications([
      {
        credentialId: "sm-1",
        message: messages.assignmentDeclined("Lucas", sampleSchedule()),
        notificationId: "prio-1",
      },
      {
        credentialId: "dm-1",
        message: messages.assignmentDeclined("Lucas", sampleSchedule()),
        notificationId: "prio-2",
      },
      {
        credentialId: "gm-1",
        message: messages.assignmentDeclined("Lucas", sampleSchedule()),
        notificationId: "prio-3",
      },
    ]);

    expect(stats).toEqual({ attempted: 2, sent: 2, failed: 0, blockedBudget: 0, skipped: 0 });
    expect(sentToPhones(client)).toEqual(["+5561900000001", "+5561900000002"]);
  });

  test("does NOT escalate when priority role exists with WhatsApp disabled or missing phone", async () => {
    const scenarios = [
      {
        name: "SCHEDULER_MANAGER opt-out",
        recipients: [
          makePerson({
            id: "sm-1",
            name: "Sofia",
            role: ROLES.SCHEDULER_MANAGER,
            phone: "+5561900000001",
            whatsappNotificationsEnabled: false,
            departmentIds: [DEPT_1],
          }),
          makePerson({
            id: "dm-1",
            name: "Davi",
            role: ROLES.DEPARTMENT_MANAGER,
            phone: "+5561900000002",
            departmentIds: [DEPT_1],
          }),
          makePerson({
            id: "gm-1",
            name: "Gabi",
            role: ROLES.GENERAL_MANAGER,
            phone: "+5561900000003",
            departmentIds: [DEPT_1],
          }),
          makePerson({ id: "admin-1", name: "Adm", role: ROLES.ADMINISTRATOR, phone: "+5561900000004" }),
        ],
      },
      {
        name: "SCHEDULER_MANAGER without phone",
        recipients: [
          makePerson({
            id: "sm-1",
            name: "Sofia",
            role: ROLES.SCHEDULER_MANAGER,
            phone: null,
            whatsappNotificationsEnabled: true,
            departmentIds: [DEPT_1],
          }),
          makePerson({
            id: "dm-1",
            name: "Davi",
            role: ROLES.DEPARTMENT_MANAGER,
            phone: "+5561900000002",
            departmentIds: [DEPT_1],
          }),
        ],
      },
      {
        name: "DEPARTMENT_MANAGER opt-out",
        recipients: [
          makePerson({
            id: "dm-1",
            name: "Davi",
            role: ROLES.DEPARTMENT_MANAGER,
            phone: "+5561900000002",
            whatsappNotificationsEnabled: false,
            departmentIds: [DEPT_1],
          }),
          makePerson({
            id: "gm-1",
            name: "Gabi",
            role: ROLES.GENERAL_MANAGER,
            phone: "+5561900000003",
            departmentIds: [DEPT_1],
          }),
          makePerson({ id: "admin-1", name: "Adm", role: ROLES.ADMINISTRATOR, phone: "+5561900000004" }),
        ],
      },
      {
        name: "GENERAL_MANAGER opt-out",
        recipients: [
          makePerson({
            id: "gm-1",
            name: "Gabi",
            role: ROLES.GENERAL_MANAGER,
            phone: "+5561900000003",
            whatsappNotificationsEnabled: false,
            departmentIds: [DEPT_1],
          }),
          makePerson({ id: "admin-1", name: "Adm", role: ROLES.ADMINISTRATOR, phone: "+5561900000004" }),
        ],
      },
    ];

    for (const scenario of scenarios) {
      const { service, client } = createInMemoryHarness({ recipients: scenario.recipients });
      const stats = await service.dispatchNotifications([], {
        leadershipEvents: [{ message: messages.unavailabilityConflict("Lucas", sampleSchedule()) }],
      });

      expect(stats).toEqual({ attempted: 0, sent: 0, failed: 0, blockedBudget: 0, skipped: 1 });
      expect(client.sendTemplateMessage).not.toHaveBeenCalled();
    }
  });

  test("falls back cleanly from DEPARTMENT_MANAGER to GENERAL_MANAGER to ADMINISTRATOR and excludes DEVELOPER", async () => {
    const dmOnly = createInMemoryHarness({
      recipients: [
        makePerson({
          id: "dm-1",
          name: "Davi",
          role: ROLES.DEPARTMENT_MANAGER,
          phone: "+5561900000010",
          departmentIds: [DEPT_1],
        }),
        makePerson({
          id: "gm-1",
          name: "Gabi",
          role: ROLES.GENERAL_MANAGER,
          phone: "+5561900000011",
          departmentIds: [DEPT_1],
        }),
        makePerson({ id: "admin-1", name: "Adm", role: ROLES.ADMINISTRATOR, phone: "+5561900000012" }),
      ],
    });
    await dmOnly.service.dispatchNotifications([], {
      leadershipEvents: [{ message: messages.assignmentDeclined("Lucas", sampleSchedule()) }],
    });
    expect(sentToPhones(dmOnly.client)).toEqual(["+5561900000010"]);

    const gmOnly = createInMemoryHarness({
      recipients: [
        makePerson({
          id: "gm-1",
          name: "Gabi",
          role: ROLES.GENERAL_MANAGER,
          phone: "+5561900000021",
          departmentIds: [DEPT_1],
        }),
        makePerson({
          id: "gm-other",
          name: "Outro",
          role: ROLES.GENERAL_MANAGER,
          phone: "+5561900000029",
          departmentIds: [DEPT_2],
        }),
        makePerson({ id: "admin-1", name: "Adm", role: ROLES.ADMINISTRATOR, phone: "+5561900000022" }),
      ],
    });
    await gmOnly.service.dispatchNotifications([], {
      leadershipEvents: [{ message: messages.unavailabilityConflict("Lucas", sampleSchedule()) }],
    });
    expect(sentToPhones(gmOnly.client)).toEqual(["+5561900000021"]);

    const adminFallback = createInMemoryHarness({
      recipients: [
        makePerson({ id: "admin-1", name: "Adm 1", role: ROLES.ADMINISTRATOR, phone: "+5561900000031" }),
        makePerson({
          id: "admin-2",
          name: "Adm 2",
          role: ROLES.ADMINISTRATOR,
          phone: "+5561900000032",
          whatsappNotificationsEnabled: false,
        }),
        makePerson({ id: "dev-1", name: "Dev", role: ROLES.DEVELOPER, phone: "+5561900000033" }),
        makePerson({
          id: "sm-other",
          name: "Sofia",
          role: ROLES.SCHEDULER_MANAGER,
          phone: "+5561900000034",
          departmentIds: [DEPT_2],
        }),
      ],
    });
    const notifier = createNotifier({
      repository: { createMany: jest.fn(async () => []) },
      subscriptions: { findDeliverable: jest.fn(async () => []), deleteMany: jest.fn(async () => {}) },
      push: jest.fn(async () => "sent"),
      whatsapp: adminFallback.service,
    });
    await notifier.to([], messages.assignmentDeclined("Lucas", sampleSchedule()));
    await Promise.resolve();
    await new Promise((resolve) => setImmediate(resolve));

    expect(sentToPhones(adminFallback.client)).toEqual(["+5561900000031"]);
  });

  test("excludes actor (except) and escalates to DEPARTMENT_MANAGER when actor is the sole SCHEDULER_MANAGER", async () => {
    const recipients = [
      makePerson({
        id: "sm-1",
        name: "Sofia",
        role: ROLES.SCHEDULER_MANAGER,
        phone: "+5561900000041",
        departmentIds: [DEPT_1],
      }),
      makePerson({
        id: "dm-1",
        name: "Davi",
        role: ROLES.DEPARTMENT_MANAGER,
        phone: "+5561900000042",
        departmentIds: [DEPT_1],
      }),
      makePerson({
        id: "gm-1",
        name: "Gabi",
        role: ROLES.GENERAL_MANAGER,
        phone: "+5561900000043",
        departmentIds: [DEPT_1],
      }),
    ];

    for (const message of [
      messages.assignmentDeclined("Sofia", sampleSchedule()),
      messages.unavailabilityConflict("Sofia", sampleSchedule()),
    ]) {
      const { service, client } = createInMemoryHarness({ recipients });
      const stats = await service.dispatchNotifications([], {
        except: "sm-1",
        leadershipEvents: [{ message }],
      });

      expect(stats).toEqual({ attempted: 1, sent: 1, failed: 0, blockedBudget: 0, skipped: 0 });
      expect(sentToPhones(client)).toEqual(["+5561900000042"]);
    }
  });
});
