"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePrivateWorkspace } from "@/components/layout/PrivateShell";
import { HelpHint } from "@/components/ui/HelpHint";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AlertTriangleIcon,
  CalendarCheckIcon,
  CheckCircleIcon,
  ClipboardListIcon,
  FilterIcon,
  SearchIcon,
  TrendingUpIcon,
  UsersIcon,
} from "@/components/ui/icons";
import {
  HISTORY_MONTH_OPTIONS,
  REPORT_PERIOD_OPTIONS,
  fetchLeadershipReport,
  formatDayPeriodPt,
  formatMonthYearPt,
  formatRateDisplay,
  formatScheduleSlotPt,
  formatShortMonthPt,
  formatWeekdayPt,
} from "@/features/reports/services/reportsService";
import {
  canAccessReports,
  canViewLeadershipReports,
  canViewWhatsAppReport,
  getDepartmentIds,
  hasDemandManagementRole,
  isAdmin,
  isDeveloper,
} from "@/lib/roles";
import { ReportsSkeleton } from "./ReportsSkeleton";
import { WhatsAppReportTab } from "./WhatsAppReportTab";
import styles from "./ReportsView.module.css";

const CHART_METRICS = [
  { id: "coverage", label: "Cobertura", key: "coverageRate" },
  { id: "confirmation", label: "Confirmação", key: "confirmationRate" },
  { id: "attendance", label: "Comparecimento", key: "attendanceRate" },
];

const TEAM_FILTER_CHIPS = [
  { id: "all", label: "Todos" },
  { id: "overloaded", label: "Sobrecarregados" },
  { id: "idle", label: "Sem escala" },
  { id: "no_availability", label: "Sem grade" },
];

const LOAD_STATUS_META = {
  overloaded: { label: "Sobrecarga", tone: "warning" },
  idle: { label: "Sem escala", tone: "muted" },
  balanced: { label: "Equilibrado", tone: "success" },
};

const SEVERITY_LABEL = {
  critical: "Crítico",
  warning: "Atenção",
  ok: "Saudável",
};

export function ReportsView() {
  const router = useRouter();
  const toast = useToast();
  const {
    currentUser,
    activeMinistry,
    schedulesVersion,
    demandsVersion,
    syncVersion,
  } = usePrivateWorkspace();

  const hasAccess = canAccessReports(currentUser);
  const userIsAdmin = isAdmin(currentUser);
  const userIsDeveloper = isDeveloper(currentUser);
  const userCanViewLeadership = canViewLeadershipReports(currentUser);
  const userCanViewWhatsApp = canViewWhatsAppReport(currentUser);
  const showSubTabs = userCanViewWhatsApp && userCanViewLeadership;
  const userDepartmentIds = useMemo(
    () => getDepartmentIds(currentUser),
    [currentUser],
  );

  const [activeTab, setActiveTab] = useState("whatsapp");
  const effectiveTab = userIsDeveloper
    ? "whatsapp"
    : showSubTabs
      ? activeTab
      : "ministries";

  const ministrySelectId = useId();
  const periodSelectId = useId();
  const searchInputId = useId();
  const historyTitleId = useId();
  const bottlenecksTitleId = useId();
  const alertsTitleId = useId();
  const teamTitleId = useId();

  const fetchSeqRef = useRef(0);
  const hasLoadedRef = useRef(false);
  const announceTimerRef = useRef(null);
  const chartScrollRef = useRef(null);

  const [selectedDepartmentId, setSelectedDepartmentId] = useState("");
  const [selectedPeriod, setSelectedPeriod] = useState("cycle");
  const [historyMonths, setHistoryMonths] = useState(6);
  const [chartMetric, setChartMetric] = useState("coverage");
  const [teamSearch, setTeamSearch] = useState("");
  const [teamChip, setTeamChip] = useState("all");

  const nonAdminDepartmentId = useMemo(() => {
    if (userIsAdmin) return "";
    if (
      activeMinistry?.id &&
      !activeMinistry.isGlobal &&
      userDepartmentIds.includes(activeMinistry.id)
    ) {
      return activeMinistry.id;
    }
    return userDepartmentIds[0] || "";
  }, [activeMinistry, userDepartmentIds, userIsAdmin]);

  const targetDepartmentId = userIsAdmin
    ? selectedDepartmentId
    : nonAdminDepartmentId;

  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  useEffect(() => {
    if (currentUser?.id && !hasAccess) {
      router.replace("/schedule");
    }
  }, [currentUser?.id, hasAccess, router]);

  useEffect(() => {
    return () => {
      if (announceTimerRef.current !== null) {
        window.clearTimeout(announceTimerRef.current);
      }
    };
  }, []);

  const announce = useCallback((message) => {
    if (announceTimerRef.current !== null) {
      window.clearTimeout(announceTimerRef.current);
    }
    setLiveAnnouncement("");
    if (!message) return;
    announceTimerRef.current = window.setTimeout(() => {
      setLiveAnnouncement(message);
    }, 180);
  }, []);

  const loadReport = useCallback(
    ({ departmentId, period, months }) => {
      const seq = ++fetchSeqRef.current;
      return fetchLeadershipReport({
        departmentId,
        period,
        historyMonths: months,
      }).then((res) => {
        if (seq !== fetchSeqRef.current) return;
        setIsLoading(false);
        setIsRefreshing(false);
        if (!res.ok || !res.data) {
          if (!hasLoadedRef.current) {
            setLoadError(
              res.error ||
                "Não foi possível carregar os relatórios de liderança.",
            );
          } else {
            toast.error(
              res.error || "Não foi possível atualizar os relatórios.",
            );
          }
          return;
        }
        hasLoadedRef.current = true;
        setLoadError("");
        setReport(res.data);
      });
    },
    [toast],
  );

  useEffect(() => {
    if (!hasAccess || !userCanViewLeadership) return undefined;
    let active = true;
    const seq = ++fetchSeqRef.current;

    fetchLeadershipReport({
      departmentId: targetDepartmentId,
      period: selectedPeriod,
      historyMonths,
    }).then((res) => {
      if (!active || seq !== fetchSeqRef.current) return;
      setIsLoading(false);
      setIsRefreshing(false);
      if (!res.ok || !res.data) {
        if (!hasLoadedRef.current) {
          setLoadError(
            res.error ||
              "Não foi possível carregar os relatórios de liderança.",
          );
        } else {
          toast.error(res.error || "Não foi possível atualizar os relatórios.");
        }
        return;
      }
      hasLoadedRef.current = true;
      setLoadError("");
      setReport(res.data);
    });

    return () => {
      active = false;
    };
  }, [
    hasAccess,
    userCanViewLeadership,
    targetDepartmentId,
    selectedPeriod,
    historyMonths,
    schedulesVersion,
    demandsVersion,
    syncVersion,
    toast,
  ]);

  const handleRetry = () => {
    setIsLoading(true);
    setLoadError("");
    loadReport({
      departmentId: targetDepartmentId,
      period: selectedPeriod,
      months: historyMonths,
    });
  };

  const handleDepartmentChange = (nextId) => {
    if (!userIsAdmin) return;
    setIsRefreshing(true);
    setSelectedDepartmentId(nextId);
    const dept = report?.scope?.availableDepartments?.find(
      (d) => d.id === nextId,
    );
    announce(
      dept
        ? `Exibindo relatório do ministério ${dept.name}.`
        : "Exibindo visão consolidada dos ministérios.",
    );
  };

  const handlePeriodChange = (nextPeriod) => {
    setIsRefreshing(true);
    setSelectedPeriod(nextPeriod);
    const option = REPORT_PERIOD_OPTIONS.find((p) => p.id === nextPeriod);
    if (option) announce(`Período alterado para ${option.label}.`);
  };

  const handleHistoryMonthsChange = (nextMonths) => {
    if (nextMonths === historyMonths) return;
    setIsRefreshing(true);
    setHistoryMonths(nextMonths);
    announce(`Série histórica ajustada para ${nextMonths} meses.`);
  };

  const availableDepartments = useMemo(
    () => report?.scope?.availableDepartments || [],
    [report?.scope?.availableDepartments],
  );

  const canFilterDepartments = userIsAdmin && availableDepartments.length > 1;
  const effectiveDepartmentValue = availableDepartments.some(
    (d) => d.id === selectedDepartmentId,
  )
    ? selectedDepartmentId
    : "";

  const activeMetric = useMemo(
    () => CHART_METRICS.find((m) => m.id === chartMetric) || CHART_METRICS[0],
    [chartMetric],
  );

  const historyBars = useMemo(() => {
    const list = report?.monthlyHistory || [];
    const showYear = list.length > 6;
    return list.map((item) => {
      const rawRate = item[activeMetric.key];
      const hasValue = typeof rawRate === "number";
      return {
        key: item.yearMonth,
        monthLabel: showYear
          ? formatMonthYearPt(item.yearMonth)
          : formatShortMonthPt(item.yearMonth),
        subLabel:
          item.schedulesCount > 0
            ? `${item.schedulesCount} esc.`
            : item.source === "snapshot"
              ? "hist."
              : "0 esc.",
        value: hasValue ? rawRate : 0,
        displayValue: hasValue ? `${rawRate}%` : "—",
        isCurrent: item.isCurrent,
        isSnapshot: item.source === "snapshot",
        isEmpty: !hasValue,
      };
    });
  }, [activeMetric.key, report?.monthlyHistory]);

  const hasSnapshotBars = useMemo(
    () => historyBars.some((b) => b.isSnapshot),
    [historyBars],
  );

  const filteredMembers = useMemo(() => {
    const members = report?.memberLoad || [];
    const q = teamSearch.trim().toLowerCase();
    return members.filter((member) => {
      if (teamChip === "overloaded" && member.loadStatus !== "overloaded") {
        return false;
      }
      if (teamChip === "idle" && member.loadStatus !== "idle") {
        return false;
      }
      if (teamChip === "no_availability" && member.hasWeeklyAvailability) {
        return false;
      }
      if (!q) return true;
      const haystack = `${member.name} ${member.username || ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [report?.memberLoad, teamChip, teamSearch]);

  useEffect(() => {
    const scroller = chartScrollRef.current;
    if (!scroller) return;
    if (scroller.scrollWidth > scroller.clientWidth) {
      scroller.scrollLeft = scroller.scrollWidth;
    }
  }, [
    isLoading,
    historyBars.length,
    historyMonths,
    targetDepartmentId,
    selectedPeriod,
  ]);

  if (!hasAccess) {
    return null;
  }

  const summary = report?.summary;
  const demands = report?.demands;
  const alerts = report?.alerts;
  const showDemandsAlertGroup = Boolean(
    alerts?.demandsEnabled && hasDemandManagementRole(currentUser),
  );
  const demandAlertsCount =
    (alerts?.totals?.overdueDemands ?? 0) +
    (alerts?.totals?.dueSoonDemands ?? 0);
  const overdueDemandAlerts = alerts?.overdueDemands ?? [];
  const dueSoonDemandAlerts = alerts?.dueSoonDemands ?? [];

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headerLead}>
          <h1 className={styles.pageTitle}>Relatórios</h1>
          <p className={styles.pageSubtitle}>
            {userIsDeveloper
              ? "Consumo, projeções de gasto e acompanhamento técnico dos envios pelo WhatsApp."
              : showSubTabs
                ? "Acompanhe os gastos e envios de WhatsApp e os indicadores operacionais dos ministérios."
                : "Comparecimento real, confirmações, gargalos de escala e equilíbrio da equipe para decisões da liderança."}
          </p>
        </div>
      </header>

      {showSubTabs && (
        <div
          className={styles.tabsBar}
          role="tablist"
          aria-label="Seções de relatórios"
        >
          <button
            type="button"
            role="tab"
            id="reports-tab-whatsapp"
            aria-selected={effectiveTab === "whatsapp"}
            aria-controls="reports-panel-whatsapp"
            className={`${styles.tabButton} ${
              effectiveTab === "whatsapp" ? styles.tabButtonActive : ""
            }`}
            onClick={() => setActiveTab("whatsapp")}
          >
            WhatsApp e gastos
          </button>
          <button
            type="button"
            role="tab"
            id="reports-tab-ministries"
            aria-selected={effectiveTab === "ministries"}
            aria-controls="reports-panel-ministries"
            className={`${styles.tabButton} ${
              effectiveTab === "ministries" ? styles.tabButtonActive : ""
            }`}
            onClick={() => setActiveTab("ministries")}
          >
            Ministérios e escalas
          </button>
        </div>
      )}

      <div className="visually-hidden" aria-live="polite" role="status">
        {liveAnnouncement}
      </div>

      {effectiveTab === "whatsapp" ? (
        <div
          role={showSubTabs ? "tabpanel" : undefined}
          id={showSubTabs ? "reports-panel-whatsapp" : undefined}
          aria-labelledby={showSubTabs ? "reports-tab-whatsapp" : undefined}
        >
          <WhatsAppReportTab refreshKey={syncVersion} />
        </div>
      ) : (
        <div
          role={showSubTabs ? "tabpanel" : undefined}
          id={showSubTabs ? "reports-panel-ministries" : undefined}
          aria-labelledby={showSubTabs ? "reports-tab-ministries" : undefined}
          className={styles.panelStack}
        >
          <section
            className={styles.filterCard}
            aria-label="Filtros do relatório"
          >
            <div className={styles.filterLead}>
              <span className={styles.filterIconWrap} aria-hidden="true">
                <FilterIcon />
              </span>
              <div className={styles.filterMeta}>
                <span className={styles.filterCurrentLabel}>
                  {!userIsAdmin && activeMinistry && !activeMinistry.isGlobal
                    ? report?.scope?.departmentName || activeMinistry.name
                    : report?.scope?.departmentName ||
                      (activeMinistry?.isGlobal
                        ? "Todos os ministérios"
                        : activeMinistry?.name || "Carregando escopo...")}
                </span>
                <span className={styles.filterMetaHint}>
                  {report?.period?.label || "Ciclo atual"}
                  {report?.period?.includesHistoricalSnapshots
                    ? " · Inclui histórico salvo"
                    : ""}
                  {isRefreshing ? " · Atualizando..." : ""}
                </span>
              </div>
            </div>

            <div className={styles.filterControlWrap}>
              {canFilterDepartments && (
                <>
                  <label htmlFor={ministrySelectId} className="visually-hidden">
                    Filtrar por ministério
                  </label>
                  <select
                    id={ministrySelectId}
                    name="reportDepartment"
                    value={effectiveDepartmentValue}
                    className={styles.filterSelect}
                    onChange={(event) =>
                      handleDepartmentChange(event.currentTarget.value)
                    }
                  >
                    <option value="">Todos os ministérios</option>
                    {availableDepartments.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name}
                      </option>
                    ))}
                  </select>
                </>
              )}

              <label htmlFor={periodSelectId} className="visually-hidden">
                Período do relatório
              </label>
              <select
                id={periodSelectId}
                name="reportPeriod"
                value={selectedPeriod}
                className={styles.filterSelect}
                onChange={(event) =>
                  handlePeriodChange(event.currentTarget.value)
                }
              >
                {REPORT_PERIOD_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {isLoading ? (
            <ReportsSkeleton />
          ) : loadError ? (
            <div className={styles.stateBox} role="alert">
              <p className={styles.stateTitle}>{loadError}</p>
              <button
                type="button"
                className={styles.retryButton}
                onClick={handleRetry}
              >
                Tentar novamente
              </button>
            </div>
          ) : !report || !summary ? (
            <div className={styles.stateBox}>
              <p className={styles.stateTitle}>
                Nenhum dado disponível para este filtro ainda.
              </p>
            </div>
          ) : (
            <>
              <section
                className={styles.kpiGrid}
                aria-label="Indicadores principais de liderança"
              >
                <article className={`${styles.kpiCard} ${styles.kpiCardDark}`}>
                  <div className={styles.kpiTopRow}>
                    <span className={styles.kpiLabelWithHelp}>
                      <h2 className={styles.kpiLabelDark}>
                        Comparecimento (Check-in)
                      </h2>
                      <HelpHint
                        tone="inverse"
                        label="Como entender Comparecimento"
                        title="Comparecimento (Check-in)"
                      >
                        Percentual de check-ins realizados nas escalas
                        publicadas já iniciadas no período, além das faltas após
                        confirmação.
                      </HelpHint>
                    </span>
                    <span className={styles.kpiBadgeAccent} aria-hidden="true">
                      <CalendarCheckIcon />
                    </span>
                  </div>
                  <p className={styles.kpiValueDark}>
                    {formatRateDisplay(summary.attendance.rate)}
                  </p>
                  <p className={styles.kpiDeltaDark}>
                    {summary.attendance.eligible > 0
                      ? `${summary.attendance.checkedIn} de ${summary.attendance.eligible} check-in(s) · ${summary.attendance.confirmedNoShow} falta(s) após confirmar`
                      : "Aguardando escalas iniciadas no período"}
                  </p>
                </article>

                <article className={styles.kpiCard}>
                  <div className={styles.kpiTopRow}>
                    <span className={styles.kpiLabelWithHelp}>
                      <h2 className={styles.kpiLabel}>Confirmação real</h2>
                      <HelpHint
                        label="Como entender Confirmação real"
                        title="Confirmação real"
                      >
                        Percentual de atribuições ativas em escalas publicadas
                        já confirmadas pelos participantes, descontando recusas.
                      </HelpHint>
                    </span>
                    <span className={styles.kpiBadgeNeutral} aria-hidden="true">
                      <CheckCircleIcon />
                    </span>
                  </div>
                  <p className={styles.kpiValue}>
                    {formatRateDisplay(summary.confirmation.rate)}
                  </p>
                  <p className={styles.kpiDetail}>
                    {summary.confirmation.totalActive > 0
                      ? `${summary.confirmation.confirmed} confirmada(s) · ${summary.confirmation.pending} pendente(s) · ${summary.confirmation.declined} recusa(s)`
                      : "Nenhuma atribuição publicada no período"}
                  </p>
                </article>

                <article className={styles.kpiCard}>
                  <div className={styles.kpiTopRow}>
                    <span className={styles.kpiLabelWithHelp}>
                      <h2 className={styles.kpiLabel}>Cobertura das escalas</h2>
                      <HelpHint
                        label="Como entender Cobertura das escalas"
                        title="Cobertura das escalas"
                      >
                        Proporção de escalas publicadas com vagas preenchidas no
                        período. Rascunhos não entram neste cálculo.
                      </HelpHint>
                    </span>
                    <span className={styles.kpiBadgeNeutral} aria-hidden="true">
                      <TrendingUpIcon />
                    </span>
                  </div>
                  <p className={styles.kpiValue}>
                    {formatRateDisplay(summary.coverage.rate)}
                  </p>
                  <p className={styles.kpiDetail}>
                    {summary.coverage.publishedSchedules > 0
                      ? `${summary.coverage.filledSchedules}/${summary.coverage.publishedSchedules} publicada(s) preenchida(s) · ${summary.coverage.draftSchedules} rascunho(s) · ${summary.confirmation.pendingChanges} troca(s)`
                      : summary.coverage.draftSchedules > 0
                        ? `Nenhuma escala publicada · ${summary.coverage.draftSchedules} rascunho(s)`
                        : "Nenhuma escala cadastrada no período"}
                  </p>
                </article>

                <article className={styles.kpiCard}>
                  <div className={styles.kpiTopRow}>
                    <span className={styles.kpiLabelWithHelp}>
                      <h2 className={styles.kpiLabel}>Participantes ativos</h2>
                      <HelpHint
                        label="Como entender Participantes ativos"
                        title="Participantes ativos"
                      >
                        Total de membros ativos no filtro, destacando quem está
                        sem grade semanal, sem escala no período ou com carga
                        muito acima da média.
                      </HelpHint>
                    </span>
                    <span className={styles.kpiBadgeNeutral} aria-hidden="true">
                      <UsersIcon />
                    </span>
                  </div>
                  <p className={styles.kpiValue}>
                    {summary.team.activeMembers}
                  </p>
                  <p className={styles.kpiDetail}>
                    {summary.team.activeMembers === 0
                      ? "Nenhum participante ativo neste filtro"
                      : summary.team.withoutAvailability === 0 &&
                          summary.team.idleMembers === 0 &&
                          summary.team.overloadedMembers === 0
                        ? "Todos com grade preenchida e carga equilibrada"
                        : `${summary.team.withoutAvailability} sem grade · ${summary.team.idleMembers} sem escala · ${summary.team.overloadedMembers} em sobrecarga`}
                  </p>
                </article>
              </section>

              {demands?.enabled && (
                <section
                  className={styles.demandsStrip}
                  aria-label="Resumo de demandas"
                >
                  <div className={styles.demandsLead}>
                    <span className={styles.demandsIcon} aria-hidden="true">
                      <ClipboardListIcon />
                    </span>
                    <div>
                      <h2 className={styles.demandsTitle}>
                        Demandas do ministério
                      </h2>
                      <p className={styles.demandsSubtitle}>
                        Acompanhamento de tarefas internas abertas e entregas.
                      </p>
                    </div>
                  </div>

                  <div className={styles.demandsStats}>
                    <div className={styles.demandStat}>
                      <span className={styles.demandStatValue}>
                        {demands.inProgress}
                      </span>
                      <span className={styles.demandStatLabel}>
                        Em andamento
                      </span>
                    </div>
                    <div
                      className={`${styles.demandStat} ${
                        demands.overdue > 0 ? styles.demandStatDanger : ""
                      }`}
                    >
                      <span className={styles.demandStatValue}>
                        {demands.overdue}
                      </span>
                      <span className={styles.demandStatLabel}>Atrasadas</span>
                    </div>
                    <div className={styles.demandStat}>
                      <span className={styles.demandStatValue}>
                        {demands.unassigned}
                      </span>
                      <span className={styles.demandStatLabel}>
                        Sem responsável
                      </span>
                    </div>
                    <div className={styles.demandStat}>
                      <span className={styles.demandStatValue}>
                        {demands.completed}
                      </span>
                      <span className={styles.demandStatLabel}>Concluídas</span>
                    </div>
                  </div>

                  <Link href="/demands" className={styles.demandsActionLink}>
                    Abrir Demandas
                  </Link>
                </section>
              )}

              <section
                className={styles.panelCard}
                aria-labelledby={alertsTitleId}
              >
                <div className={styles.panelHeaderRow}>
                  <div>
                    <h2 id={alertsTitleId} className={styles.panelTitle}>
                      Pontos de atenção
                    </h2>
                    <p className={styles.panelSubtitle}>
                      Itens práticos que pedem ação da liderança agora.
                    </p>
                  </div>
                  <span
                    className={`${styles.alertTotalBadge} ${
                      alerts.totals.total > 0
                        ? styles.alertTotalBadgeWarn
                        : styles.alertTotalBadgeOk
                    }`}
                  >
                    <AlertTriangleIcon />
                    <span>
                      {alerts.totals.total === 0
                        ? "Tudo em dia"
                        : `${alerts.totals.total} pendência(s)`}
                    </span>
                  </span>
                </div>

                {alerts.totals.total === 0 ? (
                  <p className={styles.allClearText}>
                    {showDemandsAlertGroup
                      ? "Nenhuma pendência crítica neste filtro: sem recusas em aberto, escalas publicadas futuras cobertas e demandas em dia."
                      : "Nenhuma pendência crítica neste filtro: sem recusas em aberto e escalas publicadas futuras cobertas."}
                  </p>
                ) : (
                  <div
                    className={`${styles.alertsGrid} ${
                      showDemandsAlertGroup ? "" : styles.alertsGridTwoCols
                    }`}
                  >
                    <div className={styles.alertGroup}>
                      <div className={styles.alertGroupHeader}>
                        <span className={styles.alertGroupTitle}>
                          Substituições e vagas (
                          {alerts.totals.declined + alerts.totals.unfilled})
                        </span>
                        <Link
                          href="/schedule"
                          className={styles.alertGroupLink}
                        >
                          Resolver em Escalas
                        </Link>
                      </div>
                      {alerts.declinedAssignments.length === 0 &&
                      alerts.unfilledSchedules.length === 0 ? (
                        <p className={styles.alertEmpty}>
                          Nenhuma escala publicada futura sem cobertura.
                        </p>
                      ) : (
                        <ul className={styles.alertList}>
                          {alerts.declinedAssignments
                            .slice(0, 4)
                            .map((item, idx) => (
                              <li
                                key={`${item.scheduleId}-dec-${idx}`}
                                className={`${styles.alertItem} ${styles.alertItemDanger}`}
                              >
                                <span className={styles.alertItemTitle}>
                                  {item.memberName} recusou ·{" "}
                                  {item.scheduleName}
                                </span>
                                <span className={styles.alertItemMeta}>
                                  {item.departmentName} ·{" "}
                                  {formatScheduleSlotPt(item.scheduleAt)}
                                </span>
                              </li>
                            ))}
                          {alerts.unfilledSchedules.slice(0, 4).map((item) => (
                            <li
                              key={`${item.scheduleId}-unfilled`}
                              className={`${styles.alertItem} ${styles.alertItemWarning}`}
                            >
                              <span className={styles.alertItemTitle}>
                                {item.scheduleName} ({item.missingSlots} vaga
                                {item.missingSlots > 1 ? "s" : ""})
                              </span>
                              <span className={styles.alertItemMeta}>
                                {item.departmentName} ·{" "}
                                {formatScheduleSlotPt(item.scheduleAt)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className={styles.alertGroup}>
                      <div className={styles.alertGroupHeader}>
                        <span className={styles.alertGroupTitle}>
                          Pendências próximas ({alerts.totals.unconfirmedSoon})
                        </span>
                        <Link
                          href="/schedule"
                          className={styles.alertGroupLink}
                        >
                          Ver escalas
                        </Link>
                      </div>
                      {alerts.unconfirmedSoon.length === 0 ? (
                        <p className={styles.alertEmpty}>
                          Todas as escalas publicadas dos próximos 7 dias estão
                          confirmadas.
                        </p>
                      ) : (
                        <ul className={styles.alertList}>
                          {alerts.unconfirmedSoon.slice(0, 5).map((item) => (
                            <li
                              key={item.scheduleId}
                              className={styles.alertItem}
                            >
                              <span className={styles.alertItemTitle}>
                                {item.scheduleName}
                              </span>
                              <span className={styles.alertItemMeta}>
                                {item.departmentName} ·{" "}
                                {formatScheduleSlotPt(item.scheduleAt)} ·{" "}
                                {item.unconfirmedCount}/{item.totalActive} sem
                                confirmação
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {showDemandsAlertGroup && (
                      <div className={styles.alertGroup}>
                        <div className={styles.alertGroupHeader}>
                          <span className={styles.alertGroupTitle}>
                            Demandas ({demandAlertsCount})
                          </span>
                          <Link
                            href="/demands"
                            className={styles.alertGroupLink}
                          >
                            Ver demandas
                          </Link>
                        </div>
                        {overdueDemandAlerts.length === 0 &&
                        dueSoonDemandAlerts.length === 0 ? (
                          <p className={styles.alertEmpty}>
                            Nenhuma demanda vencida ou vencendo nos próximos 7
                            dias.
                          </p>
                        ) : (
                          <ul className={styles.alertList}>
                            {overdueDemandAlerts.slice(0, 4).map((d) => (
                              <li
                                key={d.id}
                                className={`${styles.alertItem} ${styles.alertItemDanger}`}
                              >
                                <span className={styles.alertItemTitle}>
                                  Vencida · {d.title}
                                </span>
                                <span className={styles.alertItemMeta}>
                                  {d.departmentName} · Prazo{" "}
                                  {formatScheduleSlotPt(d.dueAt)}
                                </span>
                              </li>
                            ))}
                            {dueSoonDemandAlerts.slice(0, 4).map((d) => (
                              <li
                                key={d.id}
                                className={`${styles.alertItem} ${styles.alertItemWarning}`}
                              >
                                <span className={styles.alertItemTitle}>
                                  Vence em breve · {d.title}
                                </span>
                                <span className={styles.alertItemMeta}>
                                  {d.departmentName} · Prazo{" "}
                                  {formatScheduleSlotPt(d.dueAt)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </section>

              <div className={styles.analyticsGrid}>
                <section
                  className={styles.panelCard}
                  aria-labelledby={historyTitleId}
                >
                  <div className={styles.panelHeaderRow}>
                    <div>
                      <h2 id={historyTitleId} className={styles.panelTitle}>
                        Evolução mensal — {activeMetric.label}
                      </h2>
                      <p className={styles.panelSubtitle}>
                        {hasSnapshotBars
                          ? "Inclui meses encerrados preservados por snapshot."
                          : "Baseado nas escalas registradas em cada mês."}
                      </p>
                    </div>

                    <div className={styles.chartControls}>
                      <div
                        className={styles.segmentedGroup}
                        role="group"
                        aria-label="Indicador do gráfico"
                      >
                        {CHART_METRICS.map((metric) => (
                          <button
                            key={metric.id}
                            type="button"
                            aria-pressed={chartMetric === metric.id}
                            className={`${styles.segmentButton} ${
                              chartMetric === metric.id
                                ? styles.segmentButtonActive
                                : ""
                            }`}
                            onClick={() => setChartMetric(metric.id)}
                          >
                            {metric.label}
                          </button>
                        ))}
                      </div>

                      <div
                        className={styles.segmentedGroup}
                        role="group"
                        aria-label="Janela de meses"
                      >
                        {HISTORY_MONTH_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            aria-pressed={historyMonths === opt.value}
                            className={`${styles.segmentButton} ${
                              historyMonths === opt.value
                                ? styles.segmentButtonActive
                                : ""
                            }`}
                            onClick={() => handleHistoryMonthsChange(opt.value)}
                          >
                            {opt.value}m
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div ref={chartScrollRef} className={styles.barChartScroll}>
                    <ul
                      className={styles.barChart}
                      style={{
                        "--bar-columns": Math.max(1, historyBars.length),
                      }}
                      aria-label={`Evolução mensal de ${activeMetric.label}`}
                    >
                      {historyBars.map((item) => (
                        <li key={item.key} className={styles.barColumn}>
                          <span className={styles.barValue}>
                            {item.displayValue}
                          </span>
                          <div className={styles.barTrack}>
                            <span
                              className={`${styles.barFill} ${
                                item.isCurrent ? styles.barFillCurrent : ""
                              } ${item.isSnapshot ? styles.barFillSnapshot : ""} ${
                                item.isEmpty ? styles.barFillEmpty : ""
                              }`}
                              style={{ "--bar-height": `${item.value}%` }}
                            />
                          </div>
                          <span className={styles.barMonth}>
                            {item.monthLabel}
                          </span>
                          <span className={styles.barSubLabel}>
                            {item.subLabel}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>

                <section
                  className={styles.panelCard}
                  aria-labelledby={bottlenecksTitleId}
                >
                  <div className={styles.panelHeaderStacked}>
                    <span className={styles.panelTitleWithHelp}>
                      <h2 id={bottlenecksTitleId} className={styles.panelTitle}>
                        Gargalos por dia e turno
                      </h2>
                      <HelpHint
                        label="Como entender Gargalos por dia e turno"
                        title="Gargalos por dia e turno"
                      >
                        Cruza os turnos com escalas no período e a
                        disponibilidade semanal da equipe (abaixo de 20% é
                        crítico; abaixo de 40%, atenção).
                      </HelpHint>
                    </span>
                    <p className={styles.panelSubtitle}>
                      Cruza as escalas com a disponibilidade semanal da equipe.
                    </p>
                  </div>

                  {report.availabilityBottlenecks.length === 0 ? (
                    <p className={styles.panelEmptyHint}>
                      Nenhuma escala no período para mapear disponibilidade por
                      turno.
                    </p>
                  ) : (
                    <ul className={styles.coverageList}>
                      {report.availabilityBottlenecks.map((slot) => (
                        <li
                          key={`${slot.weekday}-${slot.period}`}
                          className={styles.coverageItem}
                        >
                          <div className={styles.coverageLabels}>
                            <div className={styles.coverageHeadingCol}>
                              <span className={styles.coverageName}>
                                {formatWeekdayPt(slot.weekday)} ·{" "}
                                {formatDayPeriodPt(slot.period)}
                              </span>
                              <span className={styles.coverageMeta}>
                                {slot.schedulesCount} escala(s) ·{" "}
                                {slot.availableMembers} de {slot.totalMembers}{" "}
                                disponível(is)
                              </span>
                            </div>
                            <div className={styles.coverageRight}>
                              <span
                                className={`${styles.severityBadge} ${
                                  styles[`severity_${slot.severity}`]
                                }`}
                              >
                                {SEVERITY_LABEL[slot.severity]}
                              </span>
                              <span className={styles.coveragePercent}>
                                {slot.availabilityRate}%
                              </span>
                            </div>
                          </div>
                          <progress
                            max={100}
                            value={slot.availabilityRate}
                            aria-label={`${formatWeekdayPt(slot.weekday)} ${formatDayPeriodPt(slot.period)}: ${slot.availabilityRate}% disponíveis`}
                            className={`${styles.coverageProgress} ${
                              styles[`progress_${slot.severity}`]
                            }`}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              {userIsAdmin && report.departmentBreakdown.length > 1 && (
                <section
                  className={styles.panelCard}
                  aria-label="Desempenho por ministério"
                >
                  <div className={styles.panelHeaderRow}>
                    <div>
                      <h2 className={styles.panelTitle}>
                        Desempenho por ministério
                      </h2>
                      <p className={styles.panelSubtitle}>
                        Clique em um ministério para filtrar todo o painel.
                      </p>
                    </div>
                  </div>

                  <div className={styles.deptGrid}>
                    {report.departmentBreakdown.map((dept) => (
                      <button
                        key={dept.id}
                        type="button"
                        className={styles.deptCard}
                        onClick={() => handleDepartmentChange(dept.id)}
                      >
                        <div className={styles.deptCardTop}>
                          <span className={styles.deptName}>{dept.name}</span>
                          <span className={styles.deptMeta}>
                            {dept.schedulesCount} esc. ·{" "}
                            {dept.activeMembersCount} ativos
                          </span>
                        </div>
                        <div className={styles.deptMetrics}>
                          <div>
                            <span className={styles.deptMetricVal}>
                              {formatRateDisplay(dept.coverageRate)}
                            </span>
                            <span className={styles.deptMetricLabel}>
                              Cobertura
                            </span>
                          </div>
                          <div>
                            <span className={styles.deptMetricVal}>
                              {formatRateDisplay(dept.confirmationRate)}
                            </span>
                            <span className={styles.deptMetricLabel}>
                              Confirmação
                            </span>
                          </div>
                          <div>
                            <span className={styles.deptMetricVal}>
                              {formatRateDisplay(dept.attendanceRate)}
                            </span>
                            <span className={styles.deptMetricLabel}>
                              Check-in
                            </span>
                          </div>
                          <div>
                            <span className={styles.deptMetricVal}>
                              {dept.declinedCount}
                            </span>
                            <span className={styles.deptMetricLabel}>
                              Recusas
                            </span>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section
                className={styles.panelCard}
                aria-labelledby={teamTitleId}
              >
                <div className={styles.panelHeaderRow}>
                  <div>
                    <h2 id={teamTitleId} className={styles.panelTitle}>
                      Equilíbrio de carga da equipe
                    </h2>
                    <p className={styles.panelSubtitle}>
                      Média do filtro: {summary.team.averageAssignments}{" "}
                      escala(s) por participante ativo.
                    </p>
                  </div>

                  <div className={styles.teamToolbar}>
                    <div className={styles.searchWrap}>
                      <SearchIcon className={styles.searchIcon} />
                      <label
                        htmlFor={searchInputId}
                        className="visually-hidden"
                      >
                        Buscar participante
                      </label>
                      <input
                        id={searchInputId}
                        type="search"
                        value={teamSearch}
                        onChange={(event) => setTeamSearch(event.target.value)}
                        placeholder="Buscar por nome ou @apelido"
                        className={styles.searchInput}
                      />
                    </div>

                    <div
                      className={styles.chipsRow}
                      role="group"
                      aria-label="Filtrar equipe"
                    >
                      {TEAM_FILTER_CHIPS.map((chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          aria-pressed={teamChip === chip.id}
                          className={`${styles.filterChip} ${
                            teamChip === chip.id ? styles.filterChipActive : ""
                          }`}
                          onClick={() => setTeamChip(chip.id)}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {filteredMembers.length === 0 ? (
                  <p className={styles.panelEmptyHint}>
                    Nenhum participante encontrado com os filtros aplicados.
                  </p>
                ) : (
                  <div className={styles.tableWrap}>
                    <table className={styles.memberTable} role="table">
                      <thead>
                        <tr>
                          <th scope="col">Participante</th>
                          <th scope="col">Escalas</th>
                          <th scope="col">Confirmação</th>
                          <th scope="col">Check-in</th>
                          <th scope="col">Recusas</th>
                          <th scope="col">Grade</th>
                          <th scope="col">Carga</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredMembers.map((member) => {
                          const statusMeta =
                            LOAD_STATUS_META[member.loadStatus] ||
                            LOAD_STATUS_META.balanced;
                          return (
                            <tr key={member.id}>
                              <td data-label="Participante">
                                <div className={styles.memberCell}>
                                  <span className={styles.memberName}>
                                    {member.name}
                                  </span>
                                  <span className={styles.memberMeta}>
                                    {member.username
                                      ? `@${member.username} · `
                                      : ""}
                                    {member.departments
                                      .map((d) => d.name)
                                      .join(", ")}
                                  </span>
                                </div>
                              </td>
                              <td
                                data-label="Escalas"
                                className={styles.numCell}
                              >
                                {member.assignmentsCount}
                              </td>
                              <td
                                data-label="Confirmação"
                                className={styles.numCell}
                              >
                                {formatRateDisplay(member.confirmationRate)}
                              </td>
                              <td
                                data-label="Check-in"
                                className={styles.numCell}
                              >
                                {formatRateDisplay(member.attendanceRate)}
                              </td>
                              <td
                                data-label="Recusas"
                                className={styles.numCell}
                              >
                                {member.declinedCount}
                              </td>
                              <td data-label="Grade">
                                {member.hasWeeklyAvailability ? (
                                  <span className={styles.availOk}>
                                    {member.availableDaysCount}/7 dias
                                  </span>
                                ) : (
                                  <span className={styles.availMissing}>
                                    Sem grade
                                  </span>
                                )}
                              </td>
                              <td data-label="Carga">
                                <span
                                  className={`${styles.loadPill} ${
                                    styles[`load_${statusMeta.tone}`]
                                  }`}
                                >
                                  {statusMeta.label}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
}
