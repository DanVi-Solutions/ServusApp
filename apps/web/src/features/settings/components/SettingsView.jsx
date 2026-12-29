"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { usePrivateWorkspace } from "@/components/layout/PrivateShell";
import { ActionDialog } from "@/components/ui/ActionDialog";
import { FloatingSaveButton } from "@/components/ui/FloatingSaveButton";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  ClockIcon,
  DownloadIcon,
  IdCardIcon,
  LayersIcon,
  LogOutIcon,
  QrCodeIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  WrenchIcon,
} from "@/components/ui/icons";
import { generateQrMatrix } from "@/lib/qrCode";
import {
  endAllSessions,
  fetchCheckInQr,
  fetchSystemConfig,
  rotateCheckInQr,
  updateSystemConfig,
} from "@/features/settings/services/systemService";
import {
  exportRawCheckInQr,
  exportServusCheckInPoster,
} from "@/features/settings/utils/exportCheckInQrPoster";
import {
  ROLES,
  canAccessSettings,
  canManageWhatsAppSettings,
  canRotateCheckInQr,
  canViewCheckInQr,
  isDeveloper,
  resolveRoleCode,
} from "@/lib/roles";
import { WhatsAppSettingsCard } from "./WhatsAppSettingsCard";
import styles from "./SettingsView.module.css";

const ROTATE_CONFIRM_WORD = "REDEFINIR";
const END_SESSIONS_CONFIRM_PHRASE = "ENCERRAR TODAS AS SESSÕES";

const CHECK_IN_GUIDE = [
  {
    icon: <SmartphoneIcon />,
    text: "O check-in é feito com a câmera do celular. Computadores ficam bloqueados.",
  },
  {
    icon: <LayersIcon />,
    text: "Um único código vale para todos os ministérios e escalas.",
  },
  {
    icon: <RefreshCwIcon />,
    text: "Se for redefinido, o cartaz antigo para de funcionar na hora.",
  },
];

const ROTATE_FACTS = [
  { icon: <RefreshCwIcon />, text: "Um novo QR Code é gerado na hora." },
  {
    icon: <AlertTriangleIcon />,
    tone: "danger",
    text: "O código atual deixa de funcionar.",
  },
  {
    icon: <QrCodeIcon />,
    tone: "muted",
    text: "O cartaz impresso precisa ser trocado.",
  },
];

const END_SESSIONS_FACTS = [
  {
    icon: <LogOutIcon />,
    tone: "danger",
    text: "Todos são desconectados de todos os aparelhos.",
  },
  {
    icon: <IdCardIcon />,
    tone: "muted",
    text: "Cada pessoa entra de novo com o código de acesso.",
  },
  {
    icon: <ShieldCheckIcon />,
    tone: "success",
    text: "Só este aparelho continua conectado.",
  },
];

const normalizePhrase = (value) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();

function describeEndedSessions(count) {
  if (!count) return "Nenhuma outra sessão estava aberta.";
  if (count === 1) return "1 sessão foi encerrada.";
  return `${count} sessões foram encerradas.`;
}

function formatUpdatedAt(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

function TypedPhraseField({ inputRef, phrase, value, hasError, onChange }) {
  const inputId = useId();

  return (
    <div className={styles.confirmField}>
      <label htmlFor={inputId} className={styles.fieldLabel}>
        Digite <strong>{phrase}</strong> para confirmar
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        value={value}
        placeholder={phrase}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="characters"
        spellCheck={false}
        aria-invalid={hasError ? "true" : "false"}
        className={`${styles.input} ${hasError ? styles.inputError : ""}`}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    </div>
  );
}

export function SettingsView() {
  const router = useRouter();
  const toast = useToast();
  const {
    currentUser,
    maintenanceMode,
    setMaintenanceMode,
    broadcastWorkspaceSync,
    setUnsavedChangesNotice,
  } = usePrivateWorkspace();

  const systemHeadingId = useId();
  const maintenanceSwitchId = useId();
  const maintenanceHintId = useId();
  const qrHeadingId = useId();
  const generalGroupHeadingId = useId();
  const ministryGroupHeadingId = useId();
  const dangerHeadingId = useId();

  const announceTimerRef = useRef(null);
  const rotateDialogRef = useRef(null);
  const rotateInputRef = useRef(null);
  const endSessionsDialogRef = useRef(null);
  const endSessionsInputRef = useRef(null);
  const whatsappCardRef = useRef(null);

  const userCanAccessSettings = canAccessSettings(currentUser);
  const userCanViewQr = canViewCheckInQr(currentUser);
  const userCanManageWhatsApp = canManageWhatsAppSettings(currentUser);
  const userCanRotateQr = canRotateCheckInQr(currentUser);
  const userIsDeveloper = isDeveloper(currentUser);
  const userIsGeneralManager =
    resolveRoleCode(currentUser) === ROLES.GENERAL_MANAGER;

  const [draftMaintenanceMode, setDraftMaintenanceMode] =
    useState(maintenanceMode);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [whatsappDirty, setWhatsappDirty] = useState(false);

  const [qrCode, setQrCode] = useState("");
  const [qrUpdatedAt, setQrUpdatedAt] = useState(null);
  const [isLoadingQr, setIsLoadingQr] = useState(true);
  const [qrLoadError, setQrLoadError] = useState("");
  const [exportingKind, setExportingKind] = useState("");

  const [rotateTyped, setRotateTyped] = useState("");
  const [rotateError, setRotateError] = useState("");
  const [isRotatingQr, setIsRotatingQr] = useState(false);
  const [endSessionsTyped, setEndSessionsTyped] = useState("");
  const [endSessionsError, setEndSessionsError] = useState("");
  const [isEndingSessions, setIsEndingSessions] = useState(false);

  const maintenanceDirty =
    userIsDeveloper && !isLoading && draftMaintenanceMode !== maintenanceMode;
  const hasUnsavedChanges = maintenanceDirty || whatsappDirty;

  useEffect(() => {
    if (currentUser?.id && !userCanAccessSettings) {
      router.replace("/schedule");
    }
  }, [currentUser?.id, router, userCanAccessSettings]);

  useEffect(() => {
    return () => {
      if (announceTimerRef.current !== null) {
        window.clearTimeout(announceTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setUnsavedChangesNotice(
      hasUnsavedChanges
        ? {
            title: "Alterações não salvas.",
            description: 'Clique em "Salvar alterações" para aplicar.',
          }
        : null,
    );
    return () => setUnsavedChangesNotice(null);
  }, [hasUnsavedChanges, setUnsavedChangesNotice]);

  useEffect(() => {
    if (!userIsDeveloper) {
      return undefined;
    }

    let active = true;

    fetchSystemConfig().then((result) => {
      if (!active) return;
      setIsLoading(false);

      if (result.ok && result.data) {
        const persistedValue = Boolean(result.data.maintenanceMode);
        setMaintenanceMode(persistedValue);
        setDraftMaintenanceMode(persistedValue);
        setUpdatedAt(result.data.updatedAt ?? null);
        setLoadError("");
      } else {
        setLoadError(
          result.error ||
            "Não foi possível carregar as configurações do sistema.",
        );
      }
    });

    return () => {
      active = false;
    };
  }, [setMaintenanceMode, userIsDeveloper]);

  useEffect(() => {
    if (!userCanViewQr) return undefined;
    let active = true;

    fetchCheckInQr().then((result) => {
      if (!active) return;
      setIsLoadingQr(false);

      if (result.ok && result.data?.code) {
        setQrCode(result.data.code);
        setQrUpdatedAt(result.data.updatedAt ?? null);
        setQrLoadError("");
      } else {
        setQrLoadError(
          result.error || "Não foi possível carregar o QR Code de check-in.",
        );
      }
    });

    return () => {
      active = false;
    };
  }, [userCanViewQr]);

  const qrMatrix = useMemo(() => {
    if (!qrCode) return null;
    try {
      return generateQrMatrix(qrCode);
    } catch {
      return null;
    }
  }, [qrCode]);

  const announce = (message) => {
    if (announceTimerRef.current !== null) {
      window.clearTimeout(announceTimerRef.current);
    }
    setLiveAnnouncement("");
    if (!message) return;

    announceTimerRef.current = window.setTimeout(() => {
      setLiveAnnouncement(message);
    }, 180);
  };

  const handleToggleMaintenance = (event) => {
    if (isLoading || isSaving) return;
    setDraftMaintenanceMode(event.currentTarget.checked);
    setLoadError("");
  };

  const handleSave = async () => {
    if (isSaving || !hasUnsavedChanges) return;

    setIsSaving(true);
    setLoadError("");

    let maintenanceSavedMessage = "";
    if (maintenanceDirty) {
      const targetValue = draftMaintenanceMode;
      const result = await updateSystemConfig({ maintenanceMode: targetValue });

      if (!result.ok || !result.data) {
        setIsSaving(false);
        const errMsg =
          result.error || "Não foi possível atualizar o modo de manutenção.";
        setLoadError(errMsg);
        toast.error(errMsg);
        announce(errMsg);
        return;
      }

      const savedValue = Boolean(result.data.maintenanceMode);
      setMaintenanceMode(savedValue);
      setDraftMaintenanceMode(savedValue);
      setUpdatedAt(result.data.updatedAt ?? null);
      broadcastWorkspaceSync();

      maintenanceSavedMessage = savedValue
        ? "Modo de manutenção ativado. Novos logins foram bloqueados."
        : "Modo de manutenção desativado. O acesso ao sistema foi liberado.";
    }

    if (whatsappDirty && whatsappCardRef.current) {
      const waResult = await whatsappCardRef.current.save();
      setIsSaving(false);
      if (!waResult?.ok) return;
      if (maintenanceSavedMessage) {
        announce(maintenanceSavedMessage);
        toast.success(maintenanceSavedMessage);
      }
      return;
    }

    setIsSaving(false);
    if (maintenanceSavedMessage) {
      announce(maintenanceSavedMessage);
      toast.success(maintenanceSavedMessage);
    }
  };

  const handleExportServus = async () => {
    if (!qrCode || exportingKind) return;
    setExportingKind("servus");
    try {
      await exportServusCheckInPoster(qrCode);
      toast.success("Banner de check-in baixado.");
    } catch (error) {
      toast.error(error?.message || "Não foi possível gerar o banner.");
    } finally {
      setExportingKind("");
    }
  };

  const handleExportRaw = async () => {
    if (!qrCode || exportingKind) return;
    setExportingKind("raw");
    try {
      await exportRawCheckInQr(qrCode);
      toast.success("QR Code baixado.");
    } catch (error) {
      toast.error(error?.message || "Não foi possível exportar o QR Code.");
    } finally {
      setExportingKind("");
    }
  };

  const openDialog = (dialogRef, inputRef) => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.returnValue = "";
    dialog.showModal();
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  const openRotateModal = () => {
    if (!userCanRotateQr || isLoadingQr || isRotatingQr) return;
    setRotateTyped("");
    setRotateError("");
    openDialog(rotateDialogRef, rotateInputRef);
  };

  const handleConfirmRotate = async (event) => {
    event.preventDefault();
    if (!userCanRotateQr || isRotatingQr) return;
    if (normalizePhrase(rotateTyped) !== ROTATE_CONFIRM_WORD) return;

    setIsRotatingQr(true);
    setRotateError("");

    const result = await rotateCheckInQr();
    setIsRotatingQr(false);

    if (!result.ok || !result.data?.code) {
      const errMsg =
        result.error || "Não foi possível redefinir o QR Code de check-in.";
      setRotateError(errMsg);
      toast.error(errMsg);
      return;
    }

    setQrCode(result.data.code);
    setQrUpdatedAt(result.data.updatedAt ?? null);
    setQrLoadError("");
    rotateDialogRef.current?.close("confirm");
    broadcastWorkspaceSync();

    const msg =
      "Novo QR Code gerado. Imprima e substitua o cartaz exibido na igreja.";
    announce(msg);
    toast.success(msg);
  };

  const openEndSessionsModal = () => {
    if (!userIsDeveloper || isEndingSessions) return;
    setEndSessionsTyped("");
    setEndSessionsError("");
    openDialog(endSessionsDialogRef, endSessionsInputRef);
  };

  const handleConfirmEndSessions = async (event) => {
    event.preventDefault();
    if (!userIsDeveloper || isEndingSessions) return;
    if (
      normalizePhrase(endSessionsTyped) !==
      normalizePhrase(END_SESSIONS_CONFIRM_PHRASE)
    ) {
      return;
    }

    setIsEndingSessions(true);
    setEndSessionsError("");
    const result = await endAllSessions();
    setIsEndingSessions(false);

    if (!result.ok || !result.data) {
      const errMsg = result.error || "Não foi possível encerrar as sessões.";
      setEndSessionsError(errMsg);
      toast.error(errMsg);
      return;
    }

    endSessionsDialogRef.current?.close("confirm");
    const msg = `${describeEndedSessions(result.data.ended)} Todos precisarão entrar de novo.`;
    announce(msg);
    toast.success(msg);
  };

  if (!userCanAccessSettings) {
    return null;
  }

  const formattedUpdatedAt = formatUpdatedAt(updatedAt);
  const formattedQrUpdatedAt = formatUpdatedAt(qrUpdatedAt);
  const canDownloadQr = !isLoadingQr && Boolean(qrMatrix) && !exportingKind;
  const headerSubtitle = userIsDeveloper
    ? "Acesso ao sistema, travas técnicas de WhatsApp e QR Code oficial de check-in."
    : "Envios pelo WhatsApp e QR Code oficial que os voluntários usam para confirmar presença.";
  const systemStatus = isLoading
    ? { tone: "muted", label: "Verificando..." }
    : maintenanceMode
      ? { tone: "warning", label: "Em manutenção" }
      : { tone: "success", label: "Sistema online" };

  const whatsappCard = userCanManageWhatsApp ? (
    <WhatsAppSettingsCard
      ref={whatsappCardRef}
      headingAs={userIsGeneralManager ? "h3" : "h2"}
      scopeTag={userIsGeneralManager ? "Por ministério" : ""}
      onDirtyChange={setWhatsappDirty}
      onSaveSuccess={(msg) => {
        broadcastWorkspaceSync();
        announce(msg);
        toast.success(msg);
      }}
      onSaveError={(msg) => {
        announce(msg);
        toast.error(msg);
      }}
    />
  ) : null;

  const QrHeadingTag = userIsGeneralManager ? "h3" : "h2";

  const qrCard = userCanViewQr ? (
    <section className={styles.card} aria-labelledby={qrHeadingId}>
      <div className={styles.cardHeader}>
        <div>
          <QrHeadingTag id={qrHeadingId} className={styles.cardTitle}>
            QR Code de check-in
          </QrHeadingTag>
          <p className={styles.cardSubtitle}>
            Imprima e fixe em um lugar visível da igreja. No dia, o voluntário
            lê o código para confirmar presença.
          </p>
        </div>
        {userIsGeneralManager && (
          <span className={styles.scopeTag}>Geral da igreja</span>
        )}
      </div>

      {qrLoadError && (
        <div className={styles.errorBanner} role="alert">
          <AlertCircleIcon className={styles.errorIcon} />
          <span>{qrLoadError}</span>
        </div>
      )}

      <div className={styles.qrLayout}>
        <div className={styles.qrStage}>
          {isLoadingQr ? (
            <div
              className={styles.qrSkeleton}
              role="status"
              aria-label="Carregando QR Code de check-in"
            />
          ) : qrMatrix ? (
            <div className={styles.qrFrame}>
              <svg
                role="img"
                aria-label="QR Code oficial de check-in da igreja"
                viewBox={`0 0 ${qrMatrix.size + 8} ${qrMatrix.size + 8}`}
                className={styles.qrSvg}
                shapeRendering="crispEdges"
              >
                <rect
                  width={qrMatrix.size + 8}
                  height={qrMatrix.size + 8}
                  fill="#ffffff"
                />
                {qrMatrix.modules.map((row, rIdx) =>
                  row.map((isDark, cIdx) =>
                    isDark ? (
                      <rect
                        key={`${rIdx}-${cIdx}`}
                        x={cIdx + 4}
                        y={rIdx + 4}
                        width={1}
                        height={1}
                        fill="#0f172a"
                      />
                    ) : null,
                  ),
                )}
              </svg>
            </div>
          ) : (
            <div className={styles.qrUnavailable}>
              <QrCodeIcon />
              <span>QR Code indisponível</span>
            </div>
          )}

          {formattedQrUpdatedAt && (
            <p className={styles.metaText}>
              <ClockIcon />
              <span>Gerado em {formattedQrUpdatedAt}</span>
            </p>
          )}
        </div>

        <div className={styles.qrSide}>
          <ul className={styles.guideList} aria-label="Como funciona">
            {CHECK_IN_GUIDE.map((item) => (
              <li key={item.text} className={styles.guideItem}>
                <span className={styles.guideIcon} aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>

          <div className={styles.downloadList}>
            <div className={styles.downloadRow}>
              <span className={styles.optionIcon} aria-hidden="true">
                <DownloadIcon />
              </span>
              <span className={styles.optionText}>
                <span className={styles.optionTitle}>Banner do Servus</span>
                <span className={styles.optionDesc}>
                  Cartaz pronto para imprimir.
                </span>
              </span>
              <button
                type="button"
                className={styles.primaryPill}
                disabled={!canDownloadQr}
                aria-busy={exportingKind === "servus"}
                onClick={handleExportServus}
              >
                {exportingKind === "servus" ? "Gerando..." : "Baixar"}
              </button>
            </div>

            <div className={styles.downloadRow}>
              <span className={styles.optionIcon} aria-hidden="true">
                <QrCodeIcon />
              </span>
              <span className={styles.optionText}>
                <span className={styles.optionTitle}>Só o QR Code</span>
                <span className={styles.optionDesc}>
                  Em alta resolução, para usar em artes próprias.
                </span>
              </span>
              <button
                type="button"
                className={styles.pillButton}
                disabled={!canDownloadQr}
                aria-busy={exportingKind === "raw"}
                onClick={handleExportRaw}
              >
                {exportingKind === "raw" ? "Baixando..." : "Baixar"}
              </button>
            </div>
          </div>

          {!userCanRotateQr && (
            <p className={styles.metaText}>
              <ShieldCheckIcon />
              <span>Só administradores podem redefinir o QR Code.</span>
            </p>
          )}
        </div>
      </div>
    </section>
  ) : null;

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headerLead}>
          <h1 className={styles.pageTitle}>Configurações</h1>
          <p className={styles.pageSubtitle}>{headerSubtitle}</p>
        </div>

        {userCanAccessSettings && (
          <FloatingSaveButton
            isSaving={isSaving}
            disabled={
              (userIsDeveloper && isLoading && !whatsappDirty) ||
              !hasUnsavedChanges
            }
            onClick={handleSave}
          />
        )}
      </header>

      <div className="visually-hidden" aria-live="polite" role="status">
        {liveAnnouncement}
      </div>

      {userIsDeveloper && (
        <section className={styles.card} aria-labelledby={systemHeadingId}>
          <div className={styles.cardHeader}>
            <div>
              <h2 id={systemHeadingId} className={styles.cardTitle}>
                Sistema
              </h2>
              <p className={styles.cardSubtitle}>
                Controle quem consegue entrar na plataforma.
              </p>
            </div>
            <span className={styles.statusChip} data-tone={systemStatus.tone}>
              <span className={styles.statusDot} aria-hidden="true" />
              {systemStatus.label}
            </span>
          </div>

          {loadError && (
            <div className={styles.errorBanner} role="alert">
              <AlertCircleIcon className={styles.errorIcon} />
              <span>{loadError}</span>
            </div>
          )}

          <div
            className={styles.optionRow}
            data-active={draftMaintenanceMode ? "" : undefined}
          >
            <span className={styles.optionIcon} aria-hidden="true">
              <WrenchIcon />
            </span>
            <span className={styles.optionText}>
              <label
                htmlFor={maintenanceSwitchId}
                className={styles.optionTitle}
              >
                Modo de manutenção
              </label>
              <span id={maintenanceHintId} className={styles.optionDesc}>
                Bloqueia o login de todos, inclusive administradores.
              </span>
            </span>
            <input
              id={maintenanceSwitchId}
              type="checkbox"
              role="switch"
              name="maintenanceMode"
              checked={draftMaintenanceMode}
              disabled={isLoading || isSaving}
              aria-describedby={maintenanceHintId}
              className={styles.switchInput}
              onChange={handleToggleMaintenance}
            />
          </div>

          {draftMaintenanceMode && (
            <div className={styles.warningNote} role="status">
              <AlertTriangleIcon />
              <span>
                Só contas de desenvolvedor conseguem entrar enquanto o modo de
                manutenção estiver ligado.
              </span>
            </div>
          )}

          {formattedUpdatedAt && (
            <p className={styles.metaText}>
              <ClockIcon />
              <span>Atualizado em {formattedUpdatedAt}</span>
            </p>
          )}
        </section>
      )}

      {userIsGeneralManager ? (
        <>
          <section
            className={styles.settingsGroup}
            aria-labelledby={generalGroupHeadingId}
          >
            <div className={styles.groupHeader}>
              <h2 id={generalGroupHeadingId} className={styles.groupTitle}>
                Geral da igreja
              </h2>
              <p className={styles.groupSubtitle}>
                Configurações válidas para toda a igreja.
              </p>
            </div>
            {qrCard}
          </section>

          <section
            className={`${styles.settingsGroup} ${styles.settingsGroupSeparated}`}
            aria-labelledby={ministryGroupHeadingId}
          >
            <div className={styles.groupHeader}>
              <h2 id={ministryGroupHeadingId} className={styles.groupTitle}>
                Por ministério
              </h2>
              <p className={styles.groupSubtitle}>
                Preferências individuais para cada ministério que você lidera.
              </p>
            </div>
            {whatsappCard}
          </section>
        </>
      ) : (
        <>
          {whatsappCard}
          {qrCard}
        </>
      )}

      {(userCanRotateQr || userIsDeveloper) && (
        <section
          className={`${styles.card} ${styles.dangerCard}`}
          aria-labelledby={dangerHeadingId}
        >
          <h2 id={dangerHeadingId} className={styles.cardTitle}>
            Zona de perigo
          </h2>

          <div className={styles.dangerList}>
            {userCanRotateQr && (
              <div className={styles.dangerRow}>
                <div className={styles.dangerText}>
                  <h3 className={styles.cardTitle}>Redefinir QR Code</h3>
                  <p className={styles.cardSubtitle}>
                    O código atual para de funcionar e o cartaz precisa ser
                    trocado.
                  </p>
                </div>
                <button
                  type="button"
                  className={styles.dangerButton}
                  disabled={isLoadingQr || isRotatingQr}
                  onClick={openRotateModal}
                >
                  <RefreshCwIcon />
                  <span>Redefinir QR Code</span>
                </button>
              </div>
            )}

            {userIsDeveloper && (
              <div className={styles.dangerRow}>
                <div className={styles.dangerText}>
                  <h3 className={styles.cardTitle}>Encerrar sessões</h3>
                  <p className={styles.cardSubtitle}>
                    Desconecta todo mundo de todos os aparelhos, menos este.
                  </p>
                </div>
                <button
                  type="button"
                  className={styles.dangerButton}
                  disabled={isEndingSessions}
                  onClick={openEndSessionsModal}
                >
                  <LogOutIcon />
                  <span>Encerrar todas as sessões</span>
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {userCanRotateQr && (
        <ActionDialog
          dialogRef={rotateDialogRef}
          tone="danger"
          icon={<RefreshCwIcon />}
          title="Redefinir o QR Code?"
          facts={ROTATE_FACTS}
          error={rotateError}
          confirmLabel="Redefinir QR Code"
          confirmDisabled={normalizePhrase(rotateTyped) !== ROTATE_CONFIRM_WORD}
          isBusy={isRotatingQr}
          onConfirm={handleConfirmRotate}
          onClose={() => {
            setRotateTyped("");
            setRotateError("");
          }}
        >
          <TypedPhraseField
            inputRef={rotateInputRef}
            phrase={ROTATE_CONFIRM_WORD}
            value={rotateTyped}
            hasError={Boolean(rotateError)}
            onChange={(value) => {
              setRotateTyped(value);
              if (rotateError) setRotateError("");
            }}
          />
        </ActionDialog>
      )}

      {userIsDeveloper && (
        <ActionDialog
          dialogRef={endSessionsDialogRef}
          tone="danger"
          icon={<LogOutIcon />}
          title="Encerrar todas as sessões?"
          facts={END_SESSIONS_FACTS}
          error={endSessionsError}
          confirmLabel="Encerrar sessões"
          confirmDisabled={
            normalizePhrase(endSessionsTyped) !==
            normalizePhrase(END_SESSIONS_CONFIRM_PHRASE)
          }
          isBusy={isEndingSessions}
          onConfirm={handleConfirmEndSessions}
          onClose={() => {
            setEndSessionsTyped("");
            setEndSessionsError("");
          }}
        >
          <TypedPhraseField
            inputRef={endSessionsInputRef}
            phrase={END_SESSIONS_CONFIRM_PHRASE}
            value={endSessionsTyped}
            hasError={Boolean(endSessionsError)}
            onChange={(value) => {
              setEndSessionsTyped(value);
              if (endSessionsError) setEndSessionsError("");
            }}
          />
        </ActionDialog>
      )}
    </div>
  );
}
