"use client";

import { useCallback, useEffect, useId, useState } from "react";
import Link from "next/link";
import { HelpHint } from "@/components/ui/HelpHint";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
  FilterIcon,
  MessageCircleIcon,
  ShieldCheckIcon,
  TrendingUpIcon,
  WalletIcon,
} from "@/components/ui/icons";
import {
  HISTORY_MONTH_OPTIONS,
  fetchWhatsAppReport,
  formatCurrencyCentsPt,
  formatMonthYearPt,
  formatRateDisplay,
  formatShortMonthPt,
} from "@/features/reports/services/reportsService";
import styles from "./WhatsAppReportTab.module.css";

const CONFIDENCE_LABELS = {
  low: "Início do mês (estimativa inicial)",
  medium: "Ritmo parcial do mês",
  high: "Base histórica consistente",
};

export function WhatsAppReportTab({ refreshKey }) {
  const monthSelectId = useId();
  const budgetSectionId = useId();
  const historyTitleId = useId();
  const deptTitleId = useId();
  const eventTitleId = useId();

  const [selectedMonth, setSelectedMonth] = useState("");
  const [historyMonths, setHistoryMonths] = useState(6);
  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadReport = useCallback(async (yearMonth, months) => {
    setIsLoading(true);
    setLoadError("");
    const result = await fetchWhatsAppReport({
      yearMonth,
      historyMonths: months,
    });
    setIsLoading(false);

    if (!result.ok || !result.data) {
      setLoadError(
        result.error ||
          "Não foi possível carregar o relatório de gastos do WhatsApp.",
      );
      return;
    }

    setReport(result.data);
  }, []);

  useEffect(() => {
    let active = true;

    fetchWhatsAppReport({
      yearMonth: selectedMonth,
      historyMonths,
    }).then((result) => {
      if (!active) return;
      setIsLoading(false);

      if (!result.ok || !result.data) {
        setLoadError(
          result.error ||
            "Não foi possível carregar o relatório de gastos do WhatsApp.",
        );
        return;
      }

      setLoadError("");
      setReport(result.data);
    });

    return () => {
      active = false;
    };
  }, [historyMonths, refreshKey, selectedMonth]);

  if (isLoading && !report) {
    return (
      <div
        className={styles.wrapper}
        role="status"
        aria-label="Carregando relatório de WhatsApp"
      >
        <div className={styles.skeletonGrid}>
          <div className={styles.skeletonCard} />
          <div className={styles.skeletonCard} />
          <div className={styles.skeletonCard} />
          <div className={styles.skeletonCard} />
        </div>
      </div>
    );
  }

  if (loadError && !report) {
    return (
      <div className={styles.stateBox} role="alert">
        <p className={styles.stateTitle}>{loadError}</p>
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={() => loadReport(selectedMonth, historyMonths)}
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  if (!report) return null;

  const { budget, projection, totals, monthlyHistory } = report;
  const maxHistoryCost = Math.max(
    1,
    ...monthlyHistory.map((item) => item.estimatedCostCents),
  );
  const percentUsed = budget.percentUsed ?? 0;
  const progressClass =
    budget.limitReached || percentUsed >= 100
      ? styles.progressFillDanger
      : percentUsed >= 80
        ? styles.progressFillWarning
        : styles.progressFill;

  return (
    <div className={styles.wrapper}>
      <section
        className={styles.filterCard}
        aria-label="Filtros de gastos do WhatsApp"
      >
        <div className={styles.filterLead}>
          <span className={styles.filterIconWrap} aria-hidden="true">
            <FilterIcon />
          </span>
          <div className={styles.filterMeta}>
            <span className={styles.filterCurrentLabel}>
              {formatMonthYearPt(report.yearMonth)}
              {report.isCurrentMonth ? " (mês atual)" : ""}
            </span>
            <span className={styles.filterMetaHint}>
              Tarifa de referência:{" "}
              {formatCurrencyCentsPt(budget.unitCostCents)} por mensagem
              cobrável
              {isLoading ? " · Atualizando..." : ""}
            </span>
          </div>
        </div>

        <div className={styles.filterControlWrap}>
          <label htmlFor={monthSelectId} className="visually-hidden">
            Selecionar mês
          </label>
          <select
            id={monthSelectId}
            value={selectedMonth || report.yearMonth}
            className={styles.filterSelect}
            onChange={(event) => {
              setIsLoading(true);
              setSelectedMonth(event.currentTarget.value);
            }}
          >
            {report.availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatMonthYearPt(ym)}
              </option>
            ))}
          </select>
        </div>
      </section>

      {!report.integration.configured && (
        <div
          className={`${styles.notice} ${styles.noticeWarning}`}
          role="status"
        >
          <span className={styles.noticeIcon} aria-hidden="true">
            <AlertTriangleIcon />
          </span>
          <span>
            O envio pelo WhatsApp ainda não está configurado neste servidor. Os
            valores exibidos refletem apenas o histórico salvo e o limite mensal
            já pode ser definido.
          </span>
        </div>
      )}

      {totals.nonUtilityWarningCount > 0 && (
        <div className={`${styles.notice} ${styles.noticeDanger}`} role="alert">
          <span className={styles.noticeIcon} aria-hidden="true">
            <AlertTriangleIcon />
          </span>
          <span>
            Atenção: {totals.nonUtilityWarningCount} mensagem(ns) deste mês
            foram cobradas fora da categoria Utilidade, o que pode elevar o
            custo real. Revise os modelos de mensagem no painel do WhatsApp.
          </span>
        </div>
      )}

      <section className={styles.panelCard} aria-labelledby={budgetSectionId}>
        <div className={styles.panelHeaderRow}>
          <div>
            <h2 id={budgetSectionId} className={styles.panelTitle}>
              Limite mensal de gastos
            </h2>
            <p className={styles.panelSubtitle}>
              Acompanha quanto já foi consumido e quanto falta para atingir o
              teto.
            </p>
          </div>
          {report.canEditBudget ? (
            <Link
              href="/settings#whatsapp-limite-mensal"
              className={styles.budgetActionLink}
            >
              {budget.monthlyBudgetCents !== null
                ? "Ajustar limite"
                : "Definir limite"}
            </Link>
          ) : (
            <span className={`${styles.tag} ${styles.tagAccent}`}>
              <ShieldCheckIcon />
              Somente leitura
            </span>
          )}
        </div>

        {budget.monthlyBudgetCents === null ? (
          <div className={styles.notice} role="status">
            <span className={styles.noticeIcon} aria-hidden="true">
              <WalletIcon />
            </span>
            <span>
              {report.canEditBudget
                ? "Nenhum limite mensal definido. Os envios seguem sem teto de gastos — clique em Definir limite para configurar um valor máximo em reais."
                : "Nenhum limite mensal definido pela administração. Os envios seguem sem teto de gastos."}
            </span>
          </div>
        ) : (
          <>
            <div className={styles.budgetStatsGrid}>
              <div className={styles.budgetStat}>
                <span className={styles.budgetStatLabel}>Limite do mês</span>
                <span className={styles.budgetStatValue}>
                  {formatCurrencyCentsPt(budget.monthlyBudgetCents)}
                </span>
              </div>
              <div className={styles.budgetStat}>
                <span className={styles.budgetStatLabel}>Gasto estimado</span>
                <span className={styles.budgetStatValue}>
                  {formatCurrencyCentsPt(budget.spentCents)}
                </span>
              </div>
              <div className={styles.budgetStat}>
                <span className={styles.budgetStatLabel}>
                  Falta para o limite
                </span>
                <span className={styles.budgetStatValue}>
                  {budget.remainingCents !== null
                    ? formatCurrencyCentsPt(budget.remainingCents)
                    : "—"}
                </span>
              </div>
              <div className={styles.budgetStat}>
                <span className={styles.budgetStatLabel}>Uso do orçamento</span>
                <span className={styles.budgetStatValue}>
                  {budget.percentUsed !== null ? `${budget.percentUsed}%` : "—"}
                </span>
              </div>
            </div>

            <div
              className={styles.progressTrack}
              role="progressbar"
              aria-valuenow={Math.min(100, percentUsed)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Percentual utilizado do limite mensal"
            >
              <div
                className={progressClass}
                style={{ width: `${Math.min(100, percentUsed)}%` }}
              />
            </div>
          </>
        )}

        {budget.limitReached && (
          <div
            className={`${styles.notice} ${styles.noticeDanger}`}
            role="status"
          >
            <span className={styles.noticeIcon} aria-hidden="true">
              <AlertCircleIcon />
            </span>
            <span>
              Limite mensal atingido. Novos disparos pelo WhatsApp estão
              pausados até o próximo mês; sino e notificações no dispositivo
              continuam ativos.
            </span>
          </div>
        )}

        {!budget.limitReached &&
          report.isCurrentMonth &&
          projection.projectedExceedsBudget && (
            <div
              className={`${styles.notice} ${styles.noticeWarning}`}
              role="status"
            >
              <span className={styles.noticeIcon} aria-hidden="true">
                <AlertTriangleIcon />
              </span>
              <span>
                No ritmo atual, a estimativa de{" "}
                <strong>
                  {formatCurrencyCentsPt(projection.projectedMonthCents)}
                </strong>{" "}
                ultrapassa o limite mensal
                {projection.estimatedExhaustionDay
                  ? ` por volta do dia ${projection.estimatedExhaustionDay}.`
                  : "."}
              </span>
            </div>
          )}
      </section>

      <section className={styles.kpiGrid} aria-label="Indicadores de WhatsApp">
        <article className={`${styles.kpiCard} ${styles.kpiCardDark}`}>
          <div className={styles.kpiTopRow}>
            <span className={styles.kpiLabelWithHelp}>
              <h2 className={styles.kpiLabelDark}>Gasto estimado no mês</h2>
              <HelpHint
                tone="inverse"
                label="Como entender Gasto estimado no mês"
                title="Gasto estimado no mês"
              >
                Valor estimado das mensagens cobráveis enviadas no mês,
                calculado com a tarifa unitária de referência. Mensagens que
                falham não entram na conta.
              </HelpHint>
            </span>
            <span className={styles.kpiBadgeAccent} aria-hidden="true">
              <WalletIcon />
            </span>
          </div>
          <p className={styles.kpiValueDark}>
            {formatCurrencyCentsPt(budget.spentCents)}
          </p>
          <p className={styles.kpiDeltaDark}>
            {totals.billableCount} mensagem(ns) cobrável(is) ·{" "}
            {formatCurrencyCentsPt(budget.confirmedDeliveredCostCents)}{" "}
            confirmado em entrega
          </p>
        </article>

        <article className={styles.kpiCard}>
          <div className={styles.kpiTopRow}>
            <span className={styles.kpiLabelWithHelp}>
              <h2 className={styles.kpiLabel}>Projeção até o fim do mês</h2>
              <HelpHint
                label="Como entender Projeção até o fim do mês"
                title="Projeção até o fim do mês"
              >
                Estimativa do gasto total até o último dia do mês, combinando o
                ritmo diário dos avisos ativos com os lembretes das escalas já
                publicadas.
              </HelpHint>
            </span>
            <span className={styles.kpiBadgeNeutral} aria-hidden="true">
              <TrendingUpIcon />
            </span>
          </div>
          <p className={styles.kpiValue}>
            {formatCurrencyCentsPt(projection.projectedMonthCents)}
          </p>
          <p className={styles.kpiDetail}>
            {CONFIDENCE_LABELS[projection.confidence]} · média de{" "}
            {formatCurrencyCentsPt(projection.dailyAverageCents)}/dia
            {report.isCurrentMonth &&
            projection.upcomingScheduledRemindersCount > 0
              ? ` · ${projection.upcomingScheduledRemindersCount} lembrete(s) já previsto(s) (${formatCurrencyCentsPt(projection.upcomingScheduledRemindersCostCents)})`
              : ""}
          </p>
        </article>

        <article className={styles.kpiCard}>
          <div className={styles.kpiTopRow}>
            <span className={styles.kpiLabelWithHelp}>
              <h2 className={styles.kpiLabel}>Entrega e leitura</h2>
              <HelpHint
                label="Como entender Entrega e leitura"
                title="Entrega e leitura"
              >
                Percentual de mensagens entregues no WhatsApp sobre o total
                disparado no mês, junto com a taxa de leitura e eventuais
                falhas.
              </HelpHint>
            </span>
            <span className={styles.kpiBadgeNeutral} aria-hidden="true">
              <CheckCircleIcon />
            </span>
          </div>
          <p className={styles.kpiValue}>
            {formatRateDisplay(totals.deliveryRate)}
          </p>
          <p className={styles.kpiDetail}>
            {totals.delivered} entregue(s) · {totals.read} lida(s) (
            {formatRateDisplay(totals.readRate)}) · {totals.failed} falha(s)
          </p>
        </article>

        <article className={styles.kpiCard}>
          <div className={styles.kpiTopRow}>
            <span className={styles.kpiLabelWithHelp}>
              <h2 className={styles.kpiLabel}>Pausados pelo limite</h2>
              <HelpHint
                label="Como entender Pausados pelo limite"
                title="Pausados pelo limite"
              >
                Quantidade de mensagens de WhatsApp que deixaram de ser enviadas
                após atingir o limite mensal. O sino e as notificações no
                celular continuam ativos.
              </HelpHint>
            </span>
            <span className={styles.kpiBadgeNeutral} aria-hidden="true">
              <MessageCircleIcon />
            </span>
          </div>
          <p className={styles.kpiValue}>{totals.blockedBudget}</p>
          <p className={styles.kpiDetail}>
            {totals.attempted} tentativa(s) no mês ·{" "}
            {budget.remainingCents !== null
              ? `restam ${formatCurrencyCentsPt(budget.remainingCents)}`
              : "sem limite ativo"}
          </p>
        </article>
      </section>

      <section className={styles.panelCard} aria-labelledby={historyTitleId}>
        <div className={styles.panelHeaderRow}>
          <div>
            <h2 id={historyTitleId} className={styles.panelTitle}>
              Evolução mensal de gastos
            </h2>
            <p className={styles.panelSubtitle}>
              Comparativo dos últimos meses entre gasto estimado e quantidade de
              mensagens cobráveis.
            </p>
          </div>
          <div
            className={styles.segmentedRow}
            role="group"
            aria-label="Janela histórica"
          >
            {HISTORY_MONTH_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={historyMonths === option.value}
                className={`${styles.segmentButton} ${
                  historyMonths === option.value
                    ? styles.segmentButtonActive
                    : ""
                }`}
                onClick={() => {
                  if (historyMonths === option.value) return;
                  setIsLoading(true);
                  setHistoryMonths(option.value);
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.chartScroll}>
          <div className={styles.chartRow}>
            {monthlyHistory.map((item) => {
              const heightPct =
                item.estimatedCostCents > 0
                  ? Math.max(
                      8,
                      Math.round(
                        (item.estimatedCostCents / maxHistoryCost) * 100,
                      ),
                    )
                  : 0;
              return (
                <div key={item.yearMonth} className={styles.chartCol}>
                  <span className={styles.chartValue}>
                    {formatCurrencyCentsPt(item.estimatedCostCents)}
                  </span>
                  <div className={styles.chartBarTrack}>
                    <div
                      className={`${styles.chartBarFill} ${
                        item.isCurrent ? styles.chartBarFillCurrent : ""
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className={styles.chartLabel}>
                    {monthlyHistory.length > 6
                      ? formatMonthYearPt(item.yearMonth)
                      : formatShortMonthPt(item.yearMonth)}
                  </span>
                  <span className={styles.chartSubLabel}>
                    {item.billableCount} msg
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <div className={styles.twoColGrid}>
        <section className={styles.panelCard} aria-labelledby={deptTitleId}>
          <div>
            <h2 id={deptTitleId} className={styles.panelTitle}>
              Gasto por ministério
            </h2>
            <p className={styles.panelSubtitle}>
              Distribuição das mensagens e do custo estimado entre os
              ministérios.
            </p>
          </div>
          {report.byDepartment.length === 0 ? (
            <p className={styles.emptyHint}>
              Nenhum envio registrado neste mês.
            </p>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th scope="col">Ministério</th>
                    <th scope="col" className={styles.numCell}>
                      Cobráveis
                    </th>
                    <th scope="col" className={styles.numCell}>
                      Falhas
                    </th>
                    <th scope="col" className={styles.numCell}>
                      Custo est.
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {report.byDepartment.map((item) => (
                    <tr key={item.departmentId ?? "none"}>
                      <td>{item.departmentName}</td>
                      <td className={styles.numCell}>{item.billableCount}</td>
                      <td className={styles.numCell}>{item.failed}</td>
                      <td className={styles.numCell}>
                        {formatCurrencyCentsPt(item.estimatedCostCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className={styles.panelCard} aria-labelledby={eventTitleId}>
          <div>
            <h2 id={eventTitleId} className={styles.panelTitle}>
              Gasto por tipo de aviso
            </h2>
            <p className={styles.panelSubtitle}>
              Identifique quais avisos mais consomem o orçamento mensal.
            </p>
          </div>
          {report.byEvent.length === 0 ? (
            <p className={styles.emptyHint}>
              Nenhum envio registrado neste mês.
            </p>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th scope="col">Aviso</th>
                    <th scope="col" className={styles.numCell}>
                      Cobráveis
                    </th>
                    <th scope="col" className={styles.numCell}>
                      Custo est.
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {report.byEvent.map((item) => (
                    <tr key={item.eventKey}>
                      <td>{item.label}</td>
                      <td className={styles.numCell}>{item.billableCount}</td>
                      <td className={styles.numCell}>
                        {formatCurrencyCentsPt(item.estimatedCostCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
