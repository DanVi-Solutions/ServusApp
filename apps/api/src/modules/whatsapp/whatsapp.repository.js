import { prisma } from "../../config/database.js";
import { env } from "../../config/env.js";

const DEFAULT_CONFIG_ID = "default";
const BUDGET_ADVISORY_LOCK_KEY = 927_418_503;

const ACTIVE_BUDGET_STATUSES = ["QUEUED", "SENT", "DELIVERED", "READ"];
const RECIPIENT_STATUSES = ["ACTIVE", "RECOVERING"];

const STATUS_RANK = Object.freeze({
  QUEUED: 1,
  SENT: 2,
  DELIVERED: 3,
  READ: 4,
  FAILED: 5,
  BLOCKED_BUDGET: 0,
});

function toConfig(row) {
  return {
    developerMasterEnabled: row?.developerMasterEnabled ?? true,
    adminMasterEnabled: row?.adminMasterEnabled ?? true,
    unitCostCents: row?.unitCostCents ?? env.WHATSAPP_DEFAULT_UNIT_COST_CENTS,
    monthlyBudgetCents: row?.monthlyBudgetCents ?? null,
    developerDisabledEvents: Array.isArray(row?.developerDisabledEvents) ? row.developerDisabledEvents : [],
    adminDisabledEvents: Array.isArray(row?.adminDisabledEvents) ? row.adminDisabledEvents : [],
    developerUpdatedAt: row?.developerUpdatedAt ?? null,
    adminUpdatedAt: row?.adminUpdatedAt ?? null,
    updatedAt: row?.updatedAt ?? null,
  };
}

export const whatsappRepository = {
  async getConfig() {
    const row = await prisma.whatsAppConfig.findUnique({ where: { id: DEFAULT_CONFIG_ID } });
    return toConfig(row);
  },

  async upsertDeveloperConfig({ developerMasterEnabled, developerDisabledEvents, unitCostCents, now = new Date() }) {
    const row = await prisma.whatsAppConfig.upsert({
      where: { id: DEFAULT_CONFIG_ID },
      create: {
        id: DEFAULT_CONFIG_ID,
        developerMasterEnabled,
        developerDisabledEvents,
        unitCostCents,
        developerUpdatedAt: now,
      },
      update: {
        developerMasterEnabled,
        developerDisabledEvents,
        unitCostCents,
        developerUpdatedAt: now,
      },
    });
    return toConfig(row);
  },

  async upsertAdminConfig({ adminMasterEnabled, adminDisabledEvents, monthlyBudgetCents, now = new Date() }) {
    const row = await prisma.whatsAppConfig.upsert({
      where: { id: DEFAULT_CONFIG_ID },
      create: {
        id: DEFAULT_CONFIG_ID,
        unitCostCents: env.WHATSAPP_DEFAULT_UNIT_COST_CENTS,
        adminMasterEnabled,
        adminDisabledEvents,
        monthlyBudgetCents,
        adminUpdatedAt: now,
      },
      update: {
        adminMasterEnabled,
        adminDisabledEvents,
        monthlyBudgetCents,
        adminUpdatedAt: now,
      },
    });
    return toConfig(row);
  },

  async listDepartments(ids = null) {
    return prisma.department.findMany({
      where: Array.isArray(ids) ? { id: { in: ids } } : undefined,
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
  },

  findDepartmentById(id) {
    return prisma.department.findUnique({
      where: { id },
      select: { id: true, name: true },
    });
  },

  findDepartmentPolicies(departmentIds = null) {
    return prisma.departmentWhatsAppPolicy.findMany({
      where: Array.isArray(departmentIds) ? { departmentId: { in: departmentIds } } : undefined,
    });
  },

  upsertDepartmentPolicy(departmentId, data) {
    const createData = {
      departmentId,
      enabled: data.enabled ?? true,
      disabledEvents: data.disabledEvents ?? [],
      adminEnabled: data.adminEnabled ?? true,
      adminDisabledEvents: data.adminDisabledEvents ?? [],
    };
    const updateData = {
      ...(data.enabled !== undefined && { enabled: data.enabled }),
      ...(data.disabledEvents !== undefined && { disabledEvents: data.disabledEvents }),
      ...(data.adminEnabled !== undefined && { adminEnabled: data.adminEnabled }),
      ...(data.adminDisabledEvents !== undefined && { adminDisabledEvents: data.adminDisabledEvents }),
    };
    return prisma.departmentWhatsAppPolicy.upsert({
      where: { departmentId },
      create: createData,
      update: updateData,
    });
  },

  async syncAllDepartmentPolicies({ enabled, enableEvents = [] }) {
    const enableSet = new Set(enableEvents);
    await prisma.$transaction(async (tx) => {
      const rows = await tx.departmentWhatsAppPolicy.findMany();
      for (const row of rows) {
        const nextEnabled = typeof enabled === "boolean" ? enabled : row.enabled;
        const nextAdminEnabled = typeof enabled === "boolean" ? enabled : row.adminEnabled;
        const nextDisabled =
          enableSet.size > 0 ? row.disabledEvents.filter((eventKey) => !enableSet.has(eventKey)) : row.disabledEvents;
        const currentAdminDisabled = Array.isArray(row.adminDisabledEvents) ? row.adminDisabledEvents : [];
        const nextAdminDisabled =
          enableSet.size > 0
            ? currentAdminDisabled.filter((eventKey) => !enableSet.has(eventKey))
            : currentAdminDisabled;

        if (
          nextEnabled !== row.enabled ||
          nextAdminEnabled !== row.adminEnabled ||
          nextDisabled.length !== row.disabledEvents.length ||
          nextAdminDisabled.length !== currentAdminDisabled.length
        ) {
          await tx.departmentWhatsAppPolicy.update({
            where: { departmentId: row.departmentId },
            data: {
              enabled: nextEnabled,
              adminEnabled: nextAdminEnabled,
              disabledEvents: nextDisabled,
              adminDisabledEvents: nextAdminDisabled,
            },
          });
        }
      }
    });
  },

  findRecipientsByIds(credentialIds) {
    if (!credentialIds || credentialIds.length === 0) return [];
    return prisma.credential.findMany({
      where: {
        id: { in: credentialIds },
        status: { in: RECIPIENT_STATUSES },
        role: { not: "DEVELOPER" },
      },
      select: {
        id: true,
        name: true,
        phone: true,
        status: true,
        role: true,
        whatsappNotificationsEnabled: true,
      },
    });
  },

  async findLeadershipCandidatesByDepartments(departmentIds) {
    const uniqueDepartmentIds = [...new Set((departmentIds ?? []).filter(Boolean))];
    const [departmentLeaderRows, administrators] = await Promise.all([
      uniqueDepartmentIds.length > 0
        ? prisma.credential.findMany({
            where: {
              status: { in: RECIPIENT_STATUSES },
              role: { in: ["SCHEDULER_MANAGER", "DEPARTMENT_MANAGER", "GENERAL_MANAGER"] },
              departments: { some: { departmentId: { in: uniqueDepartmentIds }, pending: false } },
            },
            select: {
              id: true,
              name: true,
              phone: true,
              status: true,
              role: true,
              whatsappNotificationsEnabled: true,
              departments: {
                where: { departmentId: { in: uniqueDepartmentIds }, pending: false },
                select: { departmentId: true },
              },
            },
          })
        : [],
      prisma.credential.findMany({
        where: {
          status: { in: RECIPIENT_STATUSES },
          role: "ADMINISTRATOR",
        },
        select: {
          id: true,
          name: true,
          phone: true,
          status: true,
          role: true,
          whatsappNotificationsEnabled: true,
        },
      }),
    ]);

    const departmentLeaders = departmentLeaderRows.map(({ departments, ...person }) => ({
      ...person,
      departmentIds: departments.map((dept) => dept.departmentId),
    }));

    return { departmentLeaders, administrators };
  },

  async reserveDelivery({
    yearMonth,
    eventKey,
    templateName,
    departmentId,
    credentialId,
    recipientPhoneHash,
    idempotencyKey,
    unitCostCents,
    monthlyBudgetCents,
  }) {
    return prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${BUDGET_ADVISORY_LOCK_KEY})`;

      if (idempotencyKey) {
        const existing = await tx.whatsAppDelivery.findUnique({
          where: { idempotencyKey },
          select: { id: true },
        });
        if (existing) {
          return { allowed: false, duplicate: true, blockedByBudget: false, delivery: null };
        }
      }

      if (monthlyBudgetCents !== null && monthlyBudgetCents !== undefined) {
        const agg = await tx.whatsAppDelivery.aggregate({
          where: {
            yearMonth,
            billable: true,
            status: { in: ACTIVE_BUDGET_STATUSES },
          },
          _sum: { estimatedCostCents: true },
        });
        const currentSpent = agg._sum.estimatedCostCents ?? 0;

        if (currentSpent + unitCostCents > monthlyBudgetCents) {
          const delivery = await tx.whatsAppDelivery.create({
            data: {
              yearMonth,
              eventKey,
              templateName,
              departmentId: departmentId ?? null,
              credentialId: credentialId ?? null,
              recipientPhoneHash,
              idempotencyKey: idempotencyKey ?? null,
              status: "BLOCKED_BUDGET",
              billable: false,
              estimatedCostCents: 0,
            },
          });
          return { allowed: false, duplicate: false, blockedByBudget: true, delivery };
        }
      }

      const delivery = await tx.whatsAppDelivery.create({
        data: {
          yearMonth,
          eventKey,
          templateName,
          departmentId: departmentId ?? null,
          credentialId: credentialId ?? null,
          recipientPhoneHash,
          idempotencyKey: idempotencyKey ?? null,
          status: "QUEUED",
          billable: true,
          estimatedCostCents: unitCostCents,
        },
      });
      return { allowed: true, duplicate: false, blockedByBudget: false, delivery };
    });
  },

  markSent(id, providerMessageId, now = new Date()) {
    return prisma.whatsAppDelivery.update({
      where: { id },
      data: {
        status: "SENT",
        providerMessageId,
        sentAt: now,
      },
    });
  },

  markFailed(id, { errorCode, errorMessage }, now = new Date()) {
    return prisma.whatsAppDelivery.update({
      where: { id },
      data: {
        status: "FAILED",
        billable: false,
        estimatedCostCents: 0,
        errorCode: errorCode ? String(errorCode).slice(0, 40) : null,
        errorMessage: errorMessage ? String(errorMessage).slice(0, 255) : null,
        failedAt: now,
      },
    });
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
    const existing = await prisma.whatsAppDelivery.findUnique({ where: { providerMessageId } });
    if (!existing) return null;

    const currentRank = STATUS_RANK[existing.status] ?? 0;
    const nextRank = STATUS_RANK[status] ?? 0;
    const shouldAdvanceStatus =
      status === "FAILED" ? existing.status !== "READ" : nextRank > currentRank && existing.status !== "FAILED";

    const data = {};
    if (shouldAdvanceStatus) {
      data.status = status;
    }

    if (status === "SENT" && !existing.sentAt) data.sentAt = occurredAt;
    if (status === "DELIVERED" && !existing.deliveredAt) data.deliveredAt = occurredAt;
    if (status === "READ" && !existing.readAt) {
      data.readAt = occurredAt;
      if (!existing.deliveredAt) data.deliveredAt = occurredAt;
    }
    if (status === "FAILED") {
      data.failedAt = occurredAt;
      data.billable = false;
      data.estimatedCostCents = 0;
      if (errorCode) data.errorCode = String(errorCode).slice(0, 40);
      if (errorMessage) data.errorMessage = String(errorMessage).slice(0, 255);
    }

    if (typeof billable === "boolean" && status !== "FAILED") {
      data.billable = billable;
      if (!billable) {
        data.estimatedCostCents = 0;
      }
    }

    if (pricingCategory) {
      data.pricingCategory = String(pricingCategory).slice(0, 32);
    }

    if (Object.keys(data).length === 0) return existing;

    return prisma.whatsAppDelivery.update({
      where: { id: existing.id },
      data,
    });
  },

  async getCurrentMonthSpendSummary(yearMonth) {
    const [spentAgg, blockedCount, totalCount] = await Promise.all([
      prisma.whatsAppDelivery.aggregate({
        where: {
          yearMonth,
          billable: true,
          status: { in: ACTIVE_BUDGET_STATUSES },
        },
        _sum: { estimatedCostCents: true },
        _count: { id: true },
      }),
      prisma.whatsAppDelivery.count({
        where: { yearMonth, status: "BLOCKED_BUDGET" },
      }),
      prisma.whatsAppDelivery.count({
        where: { yearMonth },
      }),
    ]);

    return {
      spentCents: spentAgg._sum.estimatedCostCents ?? 0,
      billableCount: spentAgg._count.id ?? 0,
      blockedCount,
      totalCount,
    };
  },

  getMonthDeliveries(yearMonth) {
    return prisma.whatsAppDelivery.findMany({
      where: { yearMonth },
      select: {
        id: true,
        yearMonth: true,
        eventKey: true,
        templateName: true,
        departmentId: true,
        status: true,
        billable: true,
        pricingCategory: true,
        estimatedCostCents: true,
        createdAt: true,
        department: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "asc" },
    });
  },

  getDeliveriesByMonths(yearMonths) {
    if (!yearMonths || yearMonths.length === 0) return [];
    return prisma.whatsAppDelivery.findMany({
      where: { yearMonth: { in: yearMonths } },
      select: {
        id: true,
        yearMonth: true,
        eventKey: true,
        departmentId: true,
        status: true,
        billable: true,
        pricingCategory: true,
        estimatedCostCents: true,
        department: { select: { id: true, name: true } },
      },
    });
  },

  getMonthlySummaries(yearMonths) {
    if (!yearMonths || yearMonths.length === 0) return [];
    return prisma.whatsAppMonthlySummary.findMany({
      where: { yearMonth: { in: yearMonths } },
      orderBy: { yearMonth: "asc" },
    });
  },

  listDeliveryYearMonthsBefore(cutoffYearMonth) {
    return prisma.whatsAppDelivery.findMany({
      where: { yearMonth: { lt: cutoffYearMonth } },
      select: { yearMonth: true },
      distinct: ["yearMonth"],
      orderBy: { yearMonth: "asc" },
    });
  },

  listUpcomingMonthReminderTargets({ from, until }) {
    return prisma.credentialSchedule.findMany({
      where: {
        reminderSentAt: null,
        changeStatus: { not: "DECLINED" },
        credential: {
          status: { in: RECIPIENT_STATUSES },
          role: { notIn: ["ADMINISTRATOR", "DEVELOPER"] },
          whatsappNotificationsEnabled: true,
          phone: { not: null },
        },
        schedule: {
          published: true,
          scheduleAt: { gte: from, lt: until },
        },
      },
      select: {
        confirmedAt: true,
        schedule: { select: { departmentId: true } },
      },
    });
  },

  upsertMonthlySummary(yearMonth, data) {
    return prisma.whatsAppMonthlySummary.upsert({
      where: { yearMonth },
      create: { yearMonth, ...data },
      update: data,
    });
  },

  async purgeOldRecords({ detailedUntilYearMonth, summaryBeforeYearMonth }) {
    const [deliveries, summaries] = await prisma.$transaction([
      prisma.whatsAppDelivery.deleteMany({ where: { yearMonth: { lte: detailedUntilYearMonth } } }),
      prisma.whatsAppMonthlySummary.deleteMany({ where: { yearMonth: { lt: summaryBeforeYearMonth } } }),
    ]);
    return { deliveries: deliveries.count, summaries: summaries.count };
  },
};
