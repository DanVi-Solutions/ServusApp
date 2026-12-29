"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  LockIcon,
  MessageCircleIcon,
  WalletIcon,
} from "@/components/ui/icons";
import { formatCurrencyCentsPt } from "@/features/reports/services/reportsService";
import {
  fetchWhatsAppSettings,
  updateAdminWhatsAppSettings,
  updateDepartmentWhatsAppSettings,
  updateDeveloperWhatsAppSettings,
} from "@/features/settings/services/whatsappSettingsService";
import styles from "./WhatsAppSettingsCard.module.css";

function centsToInput(cents) {
  if (cents === null || cents === undefined) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}

function parseCurrencyToCents(raw) {
  const cleaned = String(raw ?? "")
    .trim()
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "");
  if (!cleaned) return null;
  let normalized = cleaned;
  if (cleaned.includes(",") && cleaned.includes(".")) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (cleaned.includes(",")) {
    normalized = cleaned.replace(",", ".");
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return NaN;
  return Math.round(Number(normalized) * 100);
}

const sameSet = (a, b) => {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((item) => setB.has(item));
};

function lockedTagText(lockedBy, isAdminViewingDept = false) {
  if (lockedBy === "DEVELOPER") return "Desabilitado temporariamente";
  if (lockedBy === "ADMIN") {
    return isAdminViewingDept
      ? "Desativado em todos os ministérios"
      : "Desabilitado pelo administrador";
  }
  return "";
}

const effectiveDeptEnabled = (dept) =>
  dept ? dept.adminEnabled !== false && dept.enabled !== false : true;

const effectiveDeptDisabled = (dept) =>
  dept
    ? [
        ...new Set([
          ...(dept.adminDisabledEvents ?? []),
          ...(dept.disabledEvents ?? []),
        ]),
      ]
    : [];

export const WhatsAppSettingsCard = forwardRef(function WhatsAppSettingsCard(
  {
    onDirtyChange,
    onSaveSuccess,
    onSaveError,
    headingAs = "h2",
    scopeTag = "",
  },
  ref,
) {
  const HeadingTag = headingAs;
  const headingId = useId();
  const masterSwitchId = useId();
  const budgetSwitchId = useId();
  const budgetInputId = useId();
  const unitCostInputId = useId();
  const departmentSelectId = useId();
  const fetchSeqRef = useRef(0);

  const [data, setData] = useState(null);
  const [selectedDeptId, setSelectedDeptId] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [devMaster, setDevMaster] = useState(true);
  const [devDisabled, setDevDisabled] = useState([]);
  const [unitCostInput, setUnitCostInput] = useState("0,05");
  const [unitCostError, setUnitCostError] = useState("");

  const [adminMaster, setAdminMaster] = useState(true);
  const [adminDisabled, setAdminDisabled] = useState([]);
  const [syncMasterToAll, setSyncMasterToAll] = useState(false);
  const [syncedEvents, setSyncedEvents] = useState([]);
  const [budgetEnabled, setBudgetEnabled] = useState(false);
  const [budgetInput, setBudgetInput] = useState("");
  const [budgetError, setBudgetError] = useState("");

  const [deptMaster, setDeptMaster] = useState(true);
  const [deptDisabled, setDeptDisabled] = useState([]);

  const applyServerState = useCallback((payload) => {
    setData(payload);
    setSelectedDeptId(payload.selectedDepartmentId ?? "");

    setDevMaster(Boolean(payload.developer.developerMasterEnabled));
    setDevDisabled([...(payload.developer.developerDisabledEvents ?? [])]);
    setUnitCostInput(centsToInput(payload.developer.unitCostCents));
    setUnitCostError("");

    setAdminMaster(Boolean(payload.admin.adminMasterEnabled));
    setAdminDisabled([...(payload.admin.adminDisabledEvents ?? [])]);
    setSyncMasterToAll(false);
    setSyncedEvents([]);
    const hasBudget =
      payload.admin.monthlyBudgetCents !== null &&
      payload.admin.monthlyBudgetCents !== undefined;
    setBudgetEnabled(hasBudget);
    setBudgetInput(
      hasBudget ? centsToInput(payload.admin.monthlyBudgetCents) : "",
    );
    setBudgetError("");

    const activeDept = (payload.departments ?? []).find(
      (dept) => dept.id === payload.selectedDepartmentId,
    );
    setDeptMaster(effectiveDeptEnabled(activeDept));
    setDeptDisabled(effectiveDeptDisabled(activeDept));
  }, []);

  const loadSettings = useCallback(
    async (departmentId = "", { silent = false } = {}) => {
      const seq = ++fetchSeqRef.current;
      if (!silent) setIsLoading(true);
      setLoadError("");
      const result = await fetchWhatsAppSettings({ departmentId });
      if (seq !== fetchSeqRef.current) return;
      if (!silent) setIsLoading(false);
      if (!result.ok || !result.data) {
        if (!silent) {
          setLoadError(
            result.error ||
              "Não foi possível carregar as configurações de WhatsApp.",
          );
        }
        return;
      }
      applyServerState(result.data);
    },
    [applyServerState],
  );

  useEffect(() => {
    let active = true;
    const seq = ++fetchSeqRef.current;

    fetchWhatsAppSettings().then((result) => {
      if (!active || seq !== fetchSeqRef.current) return;
      setIsLoading(false);
      if (!result.ok || !result.data) {
        setLoadError(
          result.error ||
            "Não foi possível carregar as configurações de WhatsApp.",
        );
        return;
      }
      applyServerState(result.data);
    });

    return () => {
      active = false;
    };
  }, [applyServerState]);

  const activeDepartment = useMemo(() => {
    if (!data?.departments?.length || !selectedDeptId) return null;
    return data.departments.find((dept) => dept.id === selectedDeptId) ?? null;
  }, [data?.departments, selectedDeptId]);

  const parsedUnitCost = parseCurrencyToCents(unitCostInput);
  const parsedBudget = budgetEnabled ? parseCurrencyToCents(budgetInput) : null;

  const isDevMode = Boolean(data?.permissions.canEditDeveloper);
  const isAdminMode = Boolean(data?.permissions.canEditAdmin);
  const isAdminViewingDept = isAdminMode && Boolean(activeDepartment);
  const isAdminAllScope = isAdminMode && !activeDepartment;
  const isDeptMode =
    Boolean(data?.permissions.canEditDepartment) && !isAdminMode;

  const adminPolicyDirty = useMemo(() => {
    if (!data || !isAdminMode) return false;
    return (
      adminMaster !== Boolean(data.admin.adminMasterEnabled) ||
      !sameSet(adminDisabled, data.admin.adminDisabledEvents ?? []) ||
      syncMasterToAll ||
      syncedEvents.length > 0
    );
  }, [
    adminDisabled,
    adminMaster,
    data,
    isAdminMode,
    syncMasterToAll,
    syncedEvents.length,
  ]);

  const adminBudgetDirty = useMemo(() => {
    if (!data || !isAdminMode) return false;
    const savedBudget = data.admin.monthlyBudgetCents;
    return budgetEnabled
      ? savedBudget === null ||
          !Number.isFinite(parsedBudget) ||
          parsedBudget !== savedBudget
      : savedBudget !== null;
  }, [budgetEnabled, data, isAdminMode, parsedBudget]);

  const deptPolicyDirty = useMemo(() => {
    if (!data || !activeDepartment) return false;
    return (
      deptMaster !== effectiveDeptEnabled(activeDepartment) ||
      !sameSet(deptDisabled, effectiveDeptDisabled(activeDepartment))
    );
  }, [activeDepartment, data, deptDisabled, deptMaster]);

  const isDirty = useMemo(() => {
    if (!data) return false;
    if (isDevMode) {
      return (
        devMaster !== Boolean(data.developer.developerMasterEnabled) ||
        !sameSet(devDisabled, data.developer.developerDisabledEvents ?? []) ||
        (Number.isFinite(parsedUnitCost)
          ? parsedUnitCost !== data.developer.unitCostCents
          : unitCostInput !== centsToInput(data.developer.unitCostCents))
      );
    }
    if (isAdminMode) {
      return (
        adminBudgetDirty ||
        (isAdminAllScope ? adminPolicyDirty : deptPolicyDirty)
      );
    }
    if (isDeptMode && activeDepartment) {
      return deptPolicyDirty;
    }
    return false;
  }, [
    activeDepartment,
    adminBudgetDirty,
    adminPolicyDirty,
    data,
    deptPolicyDirty,
    devDisabled,
    devMaster,
    isAdminAllScope,
    isAdminMode,
    isDeptMode,
    isDevMode,
    parsedUnitCost,
    unitCostInput,
  ]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const save = useCallback(async () => {
    if (!data || !isDirty) return { ok: true };

    if (data.permissions.canEditDeveloper) {
      if (
        !Number.isFinite(parsedUnitCost) ||
        parsedUnitCost < 0 ||
        parsedUnitCost > 10000
      ) {
        const msg = "Informe uma tarifa válida entre R$ 0,00 e R$ 100,00.";
        setUnitCostError(msg);
        onSaveError?.(msg);
        return { ok: false, error: msg };
      }
      setUnitCostError("");
      const result = await updateDeveloperWhatsAppSettings({
        developerMasterEnabled: devMaster,
        developerDisabledEvents: devDisabled,
        unitCostCents: parsedUnitCost,
      });
      if (!result.ok || !result.data) {
        const msg =
          result.error ||
          "Não foi possível salvar as travas técnicas de WhatsApp.";
        onSaveError?.(msg);
        return { ok: false, error: msg };
      }
      applyServerState(result.data);
      const msg = "Configurações técnicas de WhatsApp salvas.";
      onSaveSuccess?.(msg);
      return { ok: true };
    }

    if (isAdminMode) {
      if (adminBudgetDirty && budgetEnabled) {
        if (!Number.isFinite(parsedBudget) || parsedBudget < 0) {
          const msg = "Informe um limite mensal válido em reais (ex.: 50,00).";
          setBudgetError(msg);
          onSaveError?.(msg);
          return { ok: false, error: msg };
        }
        if (parsedBudget > data.integration.maxMonthlyLimitCents) {
          const msg = `O limite máximo permitido pelo servidor é ${formatCurrencyCentsPt(data.integration.maxMonthlyLimitCents)}.`;
          setBudgetError(msg);
          onSaveError?.(msg);
          return { ok: false, error: msg };
        }
      }
      setBudgetError("");

      if (isAdminViewingDept && activeDepartment) {
        let lastPayload = null;
        if (deptPolicyDirty) {
          const deptResult = await updateDepartmentWhatsAppSettings(
            activeDepartment.id,
            {
              enabled: deptMaster,
              disabledEvents: deptDisabled,
            },
          );
          if (!deptResult.ok || !deptResult.data) {
            const msg =
              deptResult.error ||
              "Não foi possível salvar as preferências de WhatsApp do ministério.";
            onSaveError?.(msg);
            return { ok: false, error: msg };
          }
          lastPayload = deptResult.data;
        }

        if (adminBudgetDirty) {
          const adminResult = await updateAdminWhatsAppSettings({
            adminMasterEnabled: data.admin.adminMasterEnabled,
            adminDisabledEvents: data.admin.adminDisabledEvents,
            monthlyBudgetCents: budgetEnabled ? parsedBudget : null,
            applyToAllDepartments: false,
          });
          if (!adminResult.ok || !adminResult.data) {
            const msg =
              adminResult.error ||
              "Não foi possível salvar o limite mensal de WhatsApp.";
            onSaveError?.(msg);
            return { ok: false, error: msg };
          }
          const refreshed = await fetchWhatsAppSettings({
            departmentId: activeDepartment.id,
          });
          lastPayload =
            refreshed.ok && refreshed.data ? refreshed.data : adminResult.data;
        }

        if (lastPayload) applyServerState(lastPayload);
        const msg = deptPolicyDirty
          ? `Configurações de WhatsApp de ${activeDepartment.name} salvas.`
          : "Limite mensal de WhatsApp salvo.";
        onSaveSuccess?.(msg);
        return { ok: true };
      }

      const result = await updateAdminWhatsAppSettings({
        adminMasterEnabled: adminMaster,
        adminDisabledEvents: adminDisabled,
        monthlyBudgetCents: budgetEnabled ? parsedBudget : null,
        applyToAllDepartments: adminPolicyDirty,
        syncMasterToAll,
        syncedEvents,
      });
      if (!result.ok || !result.data) {
        const msg =
          result.error ||
          "Não foi possível salvar as configurações de WhatsApp da igreja.";
        onSaveError?.(msg);
        return { ok: false, error: msg };
      }
      applyServerState(result.data);
      const msg = adminPolicyDirty
        ? "Configurações aplicadas a todos os ministérios."
        : "Limite mensal de WhatsApp salvo.";
      onSaveSuccess?.(msg);
      return { ok: true };
    }

    if (isDeptMode && activeDepartment) {
      const result = await updateDepartmentWhatsAppSettings(
        activeDepartment.id,
        {
          enabled: deptMaster,
          disabledEvents: deptDisabled,
        },
      );
      if (!result.ok || !result.data) {
        const msg =
          result.error ||
          "Não foi possível salvar as preferências de WhatsApp do ministério.";
        onSaveError?.(msg);
        return { ok: false, error: msg };
      }
      applyServerState(result.data);
      const msg = `Configurações de WhatsApp de ${activeDepartment.name} salvas.`;
      onSaveSuccess?.(msg);
      return { ok: true };
    }

    return { ok: true };
  }, [
    activeDepartment,
    adminBudgetDirty,
    adminDisabled,
    adminMaster,
    adminPolicyDirty,
    applyServerState,
    budgetEnabled,
    data,
    deptDisabled,
    deptMaster,
    deptPolicyDirty,
    devDisabled,
    devMaster,
    isAdminMode,
    isAdminViewingDept,
    isDeptMode,
    isDirty,
    onSaveError,
    onSaveSuccess,
    parsedBudget,
    parsedUnitCost,
    syncMasterToAll,
    syncedEvents,
  ]);

  useImperativeHandle(ref, () => ({ save, isDirty }), [isDirty, save]);

  const handleToggleEvent = (eventKey, checked) => {
    if (!data) return;
    if (isDevMode) {
      setDevDisabled((prev) =>
        checked
          ? prev.filter((item) => item !== eventKey)
          : [...new Set([...prev, eventKey])],
      );
      return;
    }
    if (isAdminAllScope) {
      setAdminDisabled((prev) =>
        checked
          ? prev.filter((item) => item !== eventKey)
          : [...new Set([...prev, eventKey])],
      );
      if (!checked) {
        setSyncedEvents((prev) => prev.filter((item) => item !== eventKey));
      }
      return;
    }
    setDeptDisabled((prev) =>
      checked
        ? prev.filter((item) => item !== eventKey)
        : [...new Set([...prev, eventKey])],
    );
  };

  const handleSelectDepartment = (event) => {
    const nextId = event.currentTarget.value;
    setSelectedDeptId(nextId);
    setSyncMasterToAll(false);
    setSyncedEvents([]);
    const dept = data?.departments?.find((item) => item.id === nextId);
    if (dept) {
      setDeptMaster(effectiveDeptEnabled(dept));
      setDeptDisabled(effectiveDeptDisabled(dept));
    }
    loadSettings(nextId, { silent: true });
  };

  const volunteerEvents = (data?.events ?? []).filter(
    (event) => event.audience === "VOLUNTEER",
  );
  const leadershipEvents = (data?.events ?? []).filter(
    (event) => event.audience === "LEADERSHIP",
  );

  const isEditingDeptScope = isDeptMode || isAdminViewingDept;

  const masterChecked = isDevMode
    ? devMaster
    : isAdminAllScope
      ? adminMaster
      : deptMaster;

  const masterLabel = isDevMode
    ? "Liberar envios de WhatsApp"
    : isAdminAllScope
      ? "Ativar envios em todos os ministérios"
      : activeDepartment
        ? `Ativar envios no ministério ${activeDepartment.name}`
        : "Ativar envios no ministério";

  const masterDesc = isDevMode
    ? "Se desligado, ninguém conseguirá disparar mensagens pelo WhatsApp."
    : isAdminAllScope
      ? "Alterar e salvar aqui liga ou pausa os envios em todos os ministérios de uma vez."
      : "Quando desligado, este ministério deixa de enviar mensagens pelo WhatsApp.";

  const masterLockedBy = isAdminAllScope
    ? !devMaster
      ? "DEVELOPER"
      : null
    : isAdminViewingDept
      ? !devMaster
        ? "DEVELOPER"
        : !adminMaster
          ? "ADMIN"
          : null
      : isDeptMode
        ? !devMaster
          ? "DEVELOPER"
          : !adminMaster || activeDepartment?.adminEnabled === false
            ? "ADMIN"
            : null
        : null;

  const pausedDeptsCount = isAdminAllScope
    ? (data?.admin?.pausedDepartmentsCount ?? 0)
    : 0;

  const subtitle = isDevMode
    ? "Travas técnicas globais e tarifa unitária estimada. O limite mensal e as preferências da igreja pertencem exclusivamente aos administradores."
    : isAdminMode
      ? "Defina o limite mensal em reais e controle os avisos de todos os ministérios ou de cada um separadamente."
      : "Escolha quais avisos de WhatsApp o seu ministério pode enviar. Opções bloqueadas pela administração ou tecnicamente ficam travadas.";

  const renderEventRow = (event) => {
    const devOn = isDevMode
      ? !devDisabled.includes(event.key)
      : event.developerEnabled;
    const adminGlobalOn =
      (data?.admin?.adminMasterEnabled ?? true) &&
      !(isAdminAllScope
        ? adminDisabled.includes(event.key)
        : (data?.admin?.adminDisabledEvents ?? []).includes(event.key));
    const adminOn = isAdminAllScope
      ? !adminDisabled.includes(event.key)
      : isAdminViewingDept
        ? adminGlobalOn
        : event.adminEnabled;
    const deptOn = isEditingDeptScope
      ? !deptDisabled.includes(event.key)
      : event.departmentEnabled;

    const lockedBy = isDevMode
      ? null
      : !devOn
        ? "DEVELOPER"
        : isEditingDeptScope && !adminOn
          ? "ADMIN"
          : null;

    const checked = isDevMode
      ? devOn
      : isAdminAllScope
        ? devOn && adminOn
        : isDeptMode && !adminOn
          ? false
          : devOn && adminGlobalOn && Boolean(deptOn);

    const disabledInCount =
      isAdminAllScope && checked && !syncedEvents.includes(event.key)
        ? (event.departmentDisabledCount ?? 0)
        : 0;

    const switchId = `wa-event-${event.key}`;
    const descId = `wa-event-desc-${event.key}`;
    const showSyncedTag = isAdminAllScope && syncedEvents.includes(event.key);
    const hasFooter = Boolean(lockedBy) || disabledInCount > 0 || showSyncedTag;

    return (
      <div
        key={event.key}
        className={`${styles.optionRow} ${lockedBy ? styles.optionRowLocked : ""}`}
      >
        <div className={styles.optionMain}>
          <span className={styles.optionText}>
            <label htmlFor={switchId} className={styles.optionTitle}>
              {event.label}
            </label>
            <span id={descId} className={styles.optionDesc}>
              {event.description}
            </span>
          </span>
          <input
            id={switchId}
            type="checkbox"
            role="switch"
            checked={checked}
            disabled={Boolean(lockedBy)}
            aria-describedby={descId}
            className={styles.switchInput}
            onChange={(e) =>
              handleToggleEvent(event.key, e.currentTarget.checked)
            }
          />
        </div>
        {hasFooter && (
          <div className={styles.optionFooter}>
            {lockedBy && (
              <span className={`${styles.tag} ${styles.tagWarning}`}>
                <LockIcon />
                {lockedTagText(lockedBy, isAdminViewingDept)}
              </span>
            )}
            {disabledInCount > 0 && (
              <>
                <span className={`${styles.tag} ${styles.tagWarning}`}>
                  Desativado em {disabledInCount}{" "}
                  {disabledInCount === 1 ? "ministério" : "ministérios"}
                </span>
                <button
                  type="button"
                  className={styles.inlineActionLink}
                  onClick={() =>
                    setSyncedEvents((prev) => [
                      ...new Set([...prev, event.key]),
                    ])
                  }
                >
                  Ativar em todos
                </button>
              </>
            )}
            {showSyncedTag && (
              <span className={`${styles.tag} ${styles.tagAccent}`}>
                Será ativado em todos ao salvar
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <section className={styles.card} aria-labelledby={headingId}>
      <div className={styles.cardHeader}>
        <div className={styles.cardHeaderLead}>
          <HeadingTag id={headingId} className={styles.cardTitle}>
            Notificações pelo WhatsApp
          </HeadingTag>
          <p className={styles.cardSubtitle}>{subtitle}</p>
        </div>
        {(scopeTag || data) && (
          <div className={styles.headerBadges}>
            {scopeTag && (
              <span className={`${styles.tag} ${styles.tagAccent}`}>
                {scopeTag}
              </span>
            )}
            {data && (
              <span
                className={`${styles.tag} ${
                  data.integration.configured
                    ? styles.tagSuccess
                    : styles.tagWarning
                }`}
              >
                {data.integration.configured
                  ? "Integração ativa"
                  : "Aguardando credenciais"}
              </span>
            )}
          </div>
        )}
      </div>

      {isLoading && !data ? (
        <div
          className={styles.skeletonList}
          role="status"
          aria-label="Carregando configurações de WhatsApp"
        >
          <div className={styles.skeletonBar} />
          <div className={styles.skeletonBar} />
          <div className={styles.skeletonBar} />
        </div>
      ) : loadError ? (
        <div className={styles.errorBanner} role="alert">
          <AlertCircleIcon className={styles.errorIcon} />
          <span>{loadError}</span>
          <button
            type="button"
            className={styles.retryButton}
            onClick={() => loadSettings(selectedDeptId)}
          >
            Tentar novamente
          </button>
        </div>
      ) : !data ? null : (
        <>
          {!data.integration.configured && (
            <div
              className={`${styles.notice} ${styles.noticeWarning}`}
              role="status"
            >
              <span className={styles.noticeIcon} aria-hidden="true">
                <AlertTriangleIcon />
              </span>
              <span>
                O envio pelo WhatsApp ainda não foi configurado no servidor.
                Você já pode deixar as regras e o limite prontos agora — nenhuma
                mensagem será enviada até a ativação técnica.
              </span>
            </div>
          )}

          {isAdminMode && (
            <div id="whatsapp-limite-mensal" className={styles.subBlock}>
              <div className={styles.subBlockHeader}>
                <div>
                  <h3 className={styles.subBlockTitle}>
                    Limite mensal de gastos
                  </h3>
                  <p className={styles.subBlockDesc}>
                    Quando o gasto estimado do mês atingir este valor, novos
                    envios no WhatsApp são pausados até o próximo mês (o sino e
                    as notificações no celular continuam normais).
                  </p>
                </div>
                <span className={styles.optionIcon} aria-hidden="true">
                  <WalletIcon />
                </span>
              </div>

              <div className={styles.optionRow}>
                <div className={styles.optionMain}>
                  <span className={styles.optionText}>
                    <label
                      htmlFor={budgetSwitchId}
                      className={styles.optionTitle}
                    >
                      Limitar o gasto mensal
                    </label>
                    <span className={styles.optionDesc}>
                      Te protege contra gastos inesperados.
                    </span>
                  </span>
                  <input
                    id={budgetSwitchId}
                    type="checkbox"
                    role="switch"
                    checked={budgetEnabled}
                    className={styles.switchInput}
                    onChange={(e) => {
                      const next = e.currentTarget.checked;
                      setBudgetEnabled(next);
                      if (next && !budgetInput) setBudgetInput("50,00");
                      setBudgetError("");
                    }}
                  />
                </div>
              </div>

              {budgetEnabled && (
                <div className={styles.fieldRow}>
                  <div className={styles.fieldGroup}>
                    <label
                      htmlFor={budgetInputId}
                      className={styles.fieldLabel}
                    >
                      Teto mensal (R$)
                    </label>
                    <input
                      id={budgetInputId}
                      type="text"
                      inputMode="decimal"
                      value={budgetInput}
                      placeholder="50,00"
                      aria-invalid={budgetError ? "true" : "false"}
                      className={styles.input}
                      onChange={(e) => {
                        setBudgetInput(e.currentTarget.value);
                        if (budgetError) setBudgetError("");
                      }}
                    />
                    <span className={styles.fieldHint}>
                      Tarifa de referência atual:{" "}
                      {formatCurrencyCentsPt(data.developer.unitCostCents)} por
                      mensagem cobrável.
                    </span>
                    {budgetError && (
                      <span className={styles.fieldError} role="alert">
                        <AlertCircleIcon />
                        {budgetError}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <Link href="/reports" className={styles.metaLink}>
                Ver relatório de gastos
              </Link>
            </div>
          )}

          {(isAdminMode || (isDeptMode && data.departments.length > 1)) && (
            <div className={styles.fieldGroup}>
              <label htmlFor={departmentSelectId} className={styles.fieldLabel}>
                {isAdminMode ? "Aplicar configurações em" : "Ministério"}
              </label>
              <select
                id={departmentSelectId}
                value={selectedDeptId}
                className={styles.select}
                onChange={handleSelectDepartment}
              >
                {isAdminMode && <option value="">Todos os ministérios</option>}
                {data.departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div
            className={`${styles.optionRow} ${masterLockedBy ? styles.optionRowLocked : ""}`}
          >
            <div className={styles.optionMain}>
              <span className={styles.optionIcon} aria-hidden="true">
                <MessageCircleIcon />
              </span>
              <span className={styles.optionText}>
                <label htmlFor={masterSwitchId} className={styles.optionTitle}>
                  {masterLabel}
                </label>
                <span className={styles.optionDesc}>{masterDesc}</span>
              </span>
              <input
                id={masterSwitchId}
                type="checkbox"
                role="switch"
                checked={masterLockedBy ? false : masterChecked}
                disabled={Boolean(masterLockedBy)}
                className={styles.switchInput}
                onChange={(event) => {
                  const next = event.currentTarget.checked;
                  if (isDevMode) setDevMaster(next);
                  else if (isAdminAllScope) {
                    setAdminMaster(next);
                    if (!next) setSyncMasterToAll(false);
                  } else setDeptMaster(next);
                }}
              />
            </div>
            {(Boolean(masterLockedBy) ||
              (isAdminAllScope &&
                !masterLockedBy &&
                adminMaster &&
                pausedDeptsCount > 0 &&
                !syncMasterToAll) ||
              (isAdminAllScope && syncMasterToAll)) && (
              <div className={styles.optionFooter}>
                {masterLockedBy && (
                  <span className={`${styles.tag} ${styles.tagWarning}`}>
                    <LockIcon />
                    {lockedTagText(masterLockedBy, isAdminViewingDept)}
                  </span>
                )}
                {isAdminAllScope &&
                  !masterLockedBy &&
                  adminMaster &&
                  pausedDeptsCount > 0 &&
                  !syncMasterToAll && (
                    <>
                      <span className={`${styles.tag} ${styles.tagWarning}`}>
                        Pausado em {pausedDeptsCount}{" "}
                        {pausedDeptsCount === 1 ? "ministério" : "ministérios"}
                      </span>
                      <button
                        type="button"
                        className={styles.inlineActionLink}
                        onClick={() => setSyncMasterToAll(true)}
                      >
                        Ativar em todos
                      </button>
                    </>
                  )}
                {isAdminAllScope && syncMasterToAll && (
                  <span className={`${styles.tag} ${styles.tagAccent}`}>
                    Será ativado em todos ao salvar
                  </span>
                )}
              </div>
            )}
          </div>

          {isDevMode && (
            <div className={styles.subBlock}>
              <div className={styles.subBlockHeader}>
                <div>
                  <h3 className={styles.subBlockTitle}>
                    Tarifa unitária de referência (R$)
                  </h3>
                  <p className={styles.subBlockDesc}>
                    Usada para estimar os gastos em reais (incluindo câmbio e
                    IOF). O webhook confirma a entrega, mas não retorna o valor
                    convertido.
                  </p>
                </div>
              </div>
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label
                    htmlFor={unitCostInputId}
                    className={styles.fieldLabel}
                  >
                    Valor por mensagem cobrável (R$)
                  </label>
                  <input
                    id={unitCostInputId}
                    type="text"
                    inputMode="decimal"
                    value={unitCostInput}
                    placeholder="0,05"
                    aria-invalid={unitCostError ? "true" : "false"}
                    className={styles.input}
                    onChange={(e) => {
                      setUnitCostInput(e.currentTarget.value);
                      if (unitCostError) setUnitCostError("");
                    }}
                  />
                  {unitCostError && (
                    <span className={styles.fieldError} role="alert">
                      <AlertCircleIcon />
                      {unitCostError}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className={styles.eventGroup}>
            <h3 className={styles.eventGroupTitle}>Avisos para voluntários</h3>
            <div className={styles.eventList}>
              {volunteerEvents.map(renderEventRow)}
            </div>
          </div>

          <div className={styles.eventGroup}>
            <h3 className={styles.eventGroupTitle}>
              Avisos para a liderança de escalas
            </h3>
            <div className={styles.eventList}>
              {leadershipEvents.map(renderEventRow)}
            </div>
          </div>
        </>
      )}
    </section>
  );
});
