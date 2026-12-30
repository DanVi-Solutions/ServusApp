import { z } from "zod";
import { WHATSAPP_EVENT_KEYS } from "./whatsapp.catalog.js";

const eventKey = z.enum(WHATSAPP_EVENT_KEYS);

const budgetSummary = z.object({
  yearMonth: z.string(),
  spentCents: z.number().int(),
  monthlyBudgetCents: z.number().int().nullable(),
  remainingCents: z.number().int().nullable(),
  percentUsed: z.number().nullable(),
  limitReached: z.boolean(),
  blockedCount: z.number().int(),
  billableCount: z.number().int(),
  totalCount: z.number().int(),
});

const eventItem = z.object({
  key: eventKey,
  label: z.string(),
  description: z.string(),
  audience: z.enum(["VOLUNTEER", "LEADERSHIP"]),
  templates: z.array(z.string()),
  developerEnabled: z.boolean(),
  adminEnabled: z.boolean(),
  departmentEnabled: z.boolean().nullable(),
  effectiveEnabled: z.boolean(),
  lockedBy: z.enum(["DEVELOPER", "ADMIN"]).nullable(),
  departmentDisabledCount: z.number().int().optional(),
});

export const whatsappSettingsResponse = z.object({
  integration: z.object({
    configured: z.boolean(),
    webhookConfigured: z.boolean(),
    apiVersion: z.string(),
    maxMonthlyLimitCents: z.number().int(),
  }),
  permissions: z.object({
    canEditDeveloper: z.boolean(),
    canEditAdmin: z.boolean(),
    canEditDepartment: z.boolean(),
    canViewReport: z.boolean(),
  }),
  developer: z.object({
    developerMasterEnabled: z.boolean(),
    developerDisabledEvents: z.array(eventKey),
    unitCostCents: z.number().int(),
    developerUpdatedAt: z.iso.datetime().nullable(),
  }),
  admin: z.object({
    adminMasterEnabled: z.boolean(),
    adminDisabledEvents: z.array(eventKey),
    monthlyBudgetCents: z.number().int().nullable(),
    adminUpdatedAt: z.iso.datetime().nullable(),
    pausedDepartmentsCount: z.number().int().optional(),
  }),
  currentMonthBudget: budgetSummary,
  departments: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      enabled: z.boolean(),
      disabledEvents: z.array(eventKey),
      adminEnabled: z.boolean(),
      adminDisabledEvents: z.array(eventKey),
      updatedAt: z.iso.datetime().nullable(),
    }),
  ),
  selectedDepartmentId: z.uuid().nullable(),
  events: z.array(eventItem),
});

const breakdownItem = z.object({
  total: z.number().int(),
  sent: z.number().int(),
  delivered: z.number().int(),
  read: z.number().int(),
  failed: z.number().int(),
  blockedBudget: z.number().int(),
  billableCount: z.number().int(),
  estimatedCostCents: z.number().int(),
});

export const whatsappReportResponse = z.object({
  yearMonth: z.string(),
  isCurrentMonth: z.boolean(),
  canEditBudget: z.boolean(),
  integration: z.object({
    configured: z.boolean(),
    webhookConfigured: z.boolean(),
    maxMonthlyLimitCents: z.number().int(),
  }),
  budget: z.object({
    monthlyBudgetCents: z.number().int().nullable(),
    spentCents: z.number().int(),
    confirmedDeliveredCostCents: z.number().int(),
    remainingCents: z.number().int().nullable(),
    percentUsed: z.number().nullable(),
    limitReached: z.boolean(),
    unitCostCents: z.number().int(),
    adminUpdatedAt: z.iso.datetime().nullable(),
  }),
  projection: z.object({
    elapsedDays: z.number().int(),
    daysInMonth: z.number().int(),
    dailyAverageCents: z.number().int(),
    projectedMonthCents: z.number().int(),
    projectedExceedsBudget: z.boolean(),
    estimatedExhaustionDay: z.number().int().nullable(),
    upcomingScheduledRemindersCount: z.number().int(),
    upcomingScheduledRemindersCostCents: z.number().int(),
    confidence: z.enum(["low", "medium", "high"]),
  }),
  totals: z.object({
    attempted: z.number().int(),
    queued: z.number().int(),
    sent: z.number().int(),
    delivered: z.number().int(),
    read: z.number().int(),
    failed: z.number().int(),
    blockedBudget: z.number().int(),
    billableCount: z.number().int(),
    deliveryRate: z.number().nullable(),
    readRate: z.number().nullable(),
    failureRate: z.number().nullable(),
    nonUtilityWarningCount: z.number().int(),
  }),
  byDepartment: z.array(
    breakdownItem.extend({
      departmentId: z.string().nullable(),
      departmentName: z.string(),
    }),
  ),
  byEvent: z.array(
    breakdownItem.extend({
      eventKey,
      label: z.string(),
      audience: z.enum(["VOLUNTEER", "LEADERSHIP"]),
    }),
  ),
  dailyTrend: z.array(
    z.object({
      day: z.number().int(),
      date: z.string(),
      sent: z.number().int(),
      failed: z.number().int(),
      blockedBudget: z.number().int(),
      estimatedCostCents: z.number().int(),
    }),
  ),
  monthlyHistory: z.array(
    z.object({
      yearMonth: z.string(),
      isCurrent: z.boolean(),
      source: z.enum(["live", "summary", "empty"]),
      totalAttempted: z.number().int(),
      totalDelivered: z.number().int(),
      totalRead: z.number().int(),
      totalFailed: z.number().int(),
      totalBlockedBudget: z.number().int(),
      billableCount: z.number().int(),
      estimatedCostCents: z.number().int(),
      budgetCentsSnapshot: z.number().int().nullable(),
    }),
  ),
  availableMonths: z.array(z.string()),
});

export const webhookAckResponse = z.object({ received: z.literal(true) });
