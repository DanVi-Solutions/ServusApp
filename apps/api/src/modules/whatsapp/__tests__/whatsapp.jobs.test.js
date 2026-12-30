import { describe, expect, test } from "@jest/globals";

process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://postgres:postgres@localhost:5432/midiasbn_test";
process.env.JWT_SECRET ??= "test-jwt-secret-with-more-than-32-characters";
process.env.CREDENTIAL_NUMBER_SECRET ??= "test-credential-secret-with-more-than-32-characters";

const { ROLES } = require("../../../shared/auth/roles.js");
const { rollupAndPurgeWhatsAppDeliveries } = require("../whatsapp.jobs.js");
const { createWhatsAppService } = require("../whatsapp.service.js");

const DAY_MS = 24 * 60 * 60 * 1000;
const JOB_INTERVAL_MS = 6 * 60 * 60 * 1000;
const UNIT_COST_CENTS = 10;

const makeDelivery = (createdAt, overrides = {}) => ({
  yearMonth: createdAt.slice(0, 7),
  eventKey: "SCHEDULE_ASSIGNED",
  departmentId: "dept-1",
  department: { id: "dept-1", name: "Mídia" },
  status: "DELIVERED",
  billable: true,
  pricingCategory: "utility",
  estimatedCostCents: UNIT_COST_CENTS,
  createdAt: new Date(createdAt),
  ...overrides,
});

function createRepository({ deliveries, monthlyBudgetCents = 5000 }) {
  const state = { deliveries, monthlyBudgetCents, summaries: new Map() };

  return {
    state,
    getConfig: async () => ({
      developerMasterEnabled: true,
      adminMasterEnabled: true,
      developerDisabledEvents: [],
      adminDisabledEvents: [],
      unitCostCents: UNIT_COST_CENTS,
      monthlyBudgetCents: state.monthlyBudgetCents,
    }),
    findDepartmentPolicies: async () => [],
    listUpcomingMonthReminderTargets: async () => [],
    listDeliveryYearMonthsBefore: async (cutoff) =>
      [...new Set(state.deliveries.map((row) => row.yearMonth))]
        .filter((yearMonth) => yearMonth < cutoff)
        .map((yearMonth) => ({ yearMonth })),
    getMonthDeliveries: async (yearMonth) => state.deliveries.filter((row) => row.yearMonth === yearMonth),
    getDeliveriesByMonths: async (months) => state.deliveries.filter((row) => months.includes(row.yearMonth)),
    getMonthlySummaries: async (months) =>
      [...state.summaries.values()].filter((row) => months.includes(row.yearMonth)),
    upsertMonthlySummary: async (yearMonth, data) => {
      state.summaries.set(yearMonth, { ...state.summaries.get(yearMonth), yearMonth, ...data });
    },
    purgeOldRecords: async ({ detailedUntilYearMonth, summaryBeforeYearMonth }) => {
      const before = state.deliveries.length;
      state.deliveries = state.deliveries.filter((row) => row.yearMonth > detailedUntilYearMonth);
      for (const yearMonth of state.summaries.keys()) {
        if (yearMonth < summaryBeforeYearMonth) state.summaries.delete(yearMonth);
      }
      return { deliveries: before - state.deliveries.length, summaries: 0 };
    },
  };
}

const deliveriesAcrossJanuary = () =>
  Array.from({ length: 31 }, (_, index) => makeDelivery(`2026-01-${String(index + 1).padStart(2, "0")}T15:00:00.000Z`));

async function runJobBetween(repository, from, until) {
  for (let at = new Date(from).getTime(); at <= new Date(until).getTime(); at += JOB_INTERVAL_MS) {
    await rollupAndPurgeWhatsAppDeliveries({ repository, now: new Date(at) });
  }
}

describe("rollupAndPurgeWhatsAppDeliveries", () => {
  test("keeps the closed month totals after its deliveries are purged", async () => {
    const repository = createRepository({ deliveries: deliveriesAcrossJanuary() });

    await runJobBetween(repository, "2026-02-01T12:00:00.000Z", "2026-05-15T12:00:00.000Z");

    expect(repository.state.deliveries).toHaveLength(0);
    expect(repository.state.summaries.get("2026-01")).toMatchObject({
      totalAttempted: 31,
      totalDelivered: 31,
      estimatedCostCents: 31 * UNIT_COST_CENTS,
    });
  });

  test("never keeps a delivery for more than 90 days", async () => {
    const repository = createRepository({ deliveries: deliveriesAcrossJanuary() });

    for (let day = 0; day < 120; day += 1) {
      const now = new Date(new Date("2026-02-01T12:00:00.000Z").getTime() + day * DAY_MS);
      await rollupAndPurgeWhatsAppDeliveries({ repository, now });
      const oldest = Math.min(...repository.state.deliveries.map((row) => row.createdAt.getTime()));
      expect(now.getTime() - oldest).toBeLessThanOrEqual(90 * DAY_MS);
    }
  });

  test("still absorbs late status updates while the month is intact", async () => {
    const repository = createRepository({
      deliveries: [makeDelivery("2026-01-31T15:00:00.000Z", { status: "SENT" })],
    });
    await rollupAndPurgeWhatsAppDeliveries({ repository, now: new Date("2026-02-01T12:00:00.000Z") });

    repository.state.deliveries[0].status = "READ";
    await rollupAndPurgeWhatsAppDeliveries({ repository, now: new Date("2026-02-03T12:00:00.000Z") });

    expect(repository.state.summaries.get("2026-01")).toMatchObject({ totalSent: 0, totalRead: 1 });
  });

  test.each([5000, null])("preserves the closed month budget of %p when the limit changes", async (closedBudget) => {
    const repository = createRepository({
      deliveries: deliveriesAcrossJanuary(),
      monthlyBudgetCents: closedBudget,
    });
    const now = new Date("2026-02-01T12:00:00.000Z");
    await rollupAndPurgeWhatsAppDeliveries({ repository, now });

    repository.state.monthlyBudgetCents = 20000;
    const later = new Date("2026-02-10T12:00:00.000Z");
    await rollupAndPurgeWhatsAppDeliveries({ repository, now: later });

    expect(repository.state.summaries.get("2026-01").budgetCentsSnapshot).toBe(closedBudget);

    const service = createWhatsAppService({ repository, client: { isConfigured: true }, now: () => later });
    const report = await service.getReport({ id: "admin-1", role: ROLES.ADMINISTRATOR }, { yearMonth: "2026-01" });
    expect(report.budget.monthlyBudgetCents).toBe(closedBudget);
  });
});
