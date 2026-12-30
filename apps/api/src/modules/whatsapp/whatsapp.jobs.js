import { toZoned } from "../../shared/time/zonedTime.js";
import { whatsappRepository } from "./whatsapp.repository.js";
import { aggregateDeliveries } from "./whatsapp.service.js";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const CLEANUP_INTERVAL_MS = 6 * HOUR;
const DETAILED_RETENTION_DAYS = 90;
const SUMMARY_RETENTION_MONTHS = 12;

export async function rollupAndPurgeWhatsAppDeliveries({ repository = whatsappRepository, now = new Date() } = {}) {
  const currentYm = toZoned(now).toPlainDate().toPlainYearMonth();
  const closedMonths = await repository.listDeliveryYearMonthsBefore(currentYm.toString());
  const [config, existingSummaries] = await Promise.all([
    repository.getConfig(),
    repository.getMonthlySummaries(closedMonths.map(({ yearMonth }) => yearMonth)),
  ]);
  const summaryByMonth = new Map(existingSummaries.map((summary) => [summary.yearMonth, summary]));

  let rolledUp = 0;
  for (const { yearMonth } of closedMonths) {
    const deliveries = await repository.getMonthDeliveries(yearMonth);
    if (deliveries.length === 0) continue;
    const agg = aggregateDeliveries(deliveries);
    const existingSummary = summaryByMonth.get(yearMonth);
    await repository.upsertMonthlySummary(yearMonth, {
      totalAttempted: agg.totalAttempted,
      totalSent: agg.sent,
      totalDelivered: agg.delivered,
      totalRead: agg.read,
      totalFailed: agg.failed,
      totalBlockedBudget: agg.blockedBudget,
      billableCount: agg.billableCount,
      estimatedCostCents: agg.estimatedCostCents,
      budgetCentsSnapshot: existingSummary ? existingSummary.budgetCentsSnapshot : config.monthlyBudgetCents,
      byDepartment: agg.byDepartment,
      byEvent: agg.byEvent,
    });
    rolledUp += 1;
  }

  const detailedUntilYearMonth = toZoned(new Date(now.getTime() - DETAILED_RETENTION_DAYS * DAY))
    .toPlainDate()
    .toPlainYearMonth()
    .toString();
  const summaryBeforeYearMonth = currentYm.subtract({ months: SUMMARY_RETENTION_MONTHS }).toString();
  const purged = await repository.purgeOldRecords({ detailedUntilYearMonth, summaryBeforeYearMonth });

  return { rolledUp, ...purged };
}

export function startWhatsAppCleanupJob() {
  const run = async () => {
    try {
      const result = await rollupAndPurgeWhatsAppDeliveries();
      if (result.rolledUp > 0 || result.deliveries > 0 || result.summaries > 0) {
        console.log(
          `Manutenção WhatsApp: ${result.rolledUp} mês(es) consolidado(s), ${result.deliveries} registro(s) e ${result.summaries} resumo(s) removido(s)`,
        );
      }
    } catch (error) {
      console.error("Falha na manutenção de registros do WhatsApp", error);
    }
  };

  run();
  return setInterval(run, CLEANUP_INTERVAL_MS).unref();
}
