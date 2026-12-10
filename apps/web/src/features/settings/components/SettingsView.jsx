"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { usePrivateWorkspace } from "@/components/layout/PrivateShell";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckIcon,
  DownloadIcon,
  QrCodeIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  WrenchIcon,
} from "@/components/ui/icons";
import { generateQrMatrix } from "@/features/schedules/utils/qrCode";
import {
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
  canAccessSettings,
  canRotateCheckInQr,
  isDeveloper,
} from "@/lib/roles";
import styles from "./SettingsView.module.css";

const ROTATE_CONFIRM_WORD = "REDEFINIR";

function formatUpdatedAt(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

export function SettingsView() {
  const router = useRouter();
  const toast = useToast();
  const {
    currentUser,
    maintenanceMode,
    setMaintenanceMode,
    broadcastWorkspaceSync,
  } = usePrivateWorkspace();

  const maintenanceHeadingId = useId();
  const maintenanceSwitchId = useId();
  const maintenanceHintId = useId();
  const qrHeadingId = useId();
  const rotateModalTitleId = useId();
  const rotateConfirmInputId = useId();
  const rotateErrorId = useId();

  const announceTimerRef = useRef(null);
  const rotateDialogRef = useRef(null);
  const rotateInputRef = useRef(null);

  const userCanAccessSettings = canAccessSettings(currentUser);
  const userCanRotateQr = canRotateCheckInQr(currentUser);
  const userIsDeveloper = isDeveloper(currentUser);

  const [draftMaintenanceMode, setDraftMaintenanceMode] =
    useState(maintenanceMode);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const [qrCode, setQrCode] = useState("");
  const [qrUpdatedAt, setQrUpdatedAt] = useState(null);
  const [isLoadingQr, setIsLoadingQr] = useState(true);
  const [qrLoadError, setQrLoadError] = useState("");
  const [exportingKind, setExportingKind] = useState("");

  const [rotateConfirmText, setRotateConfirmText] = useState("");
  const [rotateError, setRotateError] = useState("");
  const [isRotatingQr, setIsRotatingQr] = useState(false);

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
          result.error || "Não foi possível carregar as configurações do sistema."
        );
      }
    });

    return () => {
      active = false;
    };
  }, [setMaintenanceMode, userIsDeveloper]);

  useEffect(() => {
    if (!userCanAccessSettings) return undefined;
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
          result.error || "Não foi possível carregar o QR Code de check-in."
        );
      }
    });

    return () => {
      active = false;
    };
  }, [userCanAccessSettings]);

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

  const hasUnsavedChanges =
    userIsDeveloper && !isLoading && draftMaintenanceMode !== maintenanceMode;

  const handleToggleMaintenance = (event) => {
    if (isLoading || isSaving) return;
    setDraftMaintenanceMode(event.currentTarget.checked);
    setLoadError("");
  };

  const handleDiscard = () => {
    if (isLoading || isSaving) return;
    setDraftMaintenanceMode(maintenanceMode);
    setLoadError("");
  };

  const handleSave = async () => {
    if (!userIsDeveloper || isLoading || isSaving || !hasUnsavedChanges) return;

    const targetValue = draftMaintenanceMode;
    setIsSaving(true);
    setLoadError("");

    const result = await updateSystemConfig({ maintenanceMode: targetValue });
    setIsSaving(false);

    if (!result.ok || !result.data) {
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

    const successMsg = savedValue
      ? "Modo de manutenção ativado. Novos logins foram bloqueados."
      : "Modo de manutenção desativado. O acesso ao sistema foi liberado.";
    announce(successMsg);
    toast.success(successMsg);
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

  const openRotateModal = () => {
    if (!userCanRotateQr || isLoadingQr || isRotatingQr) return;
    const dialog = rotateDialogRef.current;
    if (!dialog || dialog.open) return;

    setRotateConfirmText("");
    setRotateError("");
    setIsRotatingQr(false);
    dialog.returnValue = "";
    dialog.showModal();
    window.requestAnimationFrame(() => {
      rotateInputRef.current?.focus();
    });
  };

  const handleRotateDialogClose = () => {
    const dialog = rotateDialogRef.current;
    if (dialog) {
      dialog.returnValue = "";
    }
    setRotateConfirmText("");
    setRotateError("");
    setIsRotatingQr(false);
  };

  const handleConfirmRotate = async (event) => {
    event.preventDefault();
    if (!userCanRotateQr || isRotatingQr) return;

    if (rotateConfirmText.trim().toUpperCase() !== ROTATE_CONFIRM_WORD) {
      setRotateError(`Digite ${ROTATE_CONFIRM_WORD} para confirmar a redefinição.`);
      rotateInputRef.current?.focus();
      return;
    }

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

  if (!userCanAccessSettings) {
    return null;
  }

  const formattedUpdatedAt = formatUpdatedAt(updatedAt);
  const formattedQrUpdatedAt = formatUpdatedAt(qrUpdatedAt);
  const headerEyebrow = userIsDeveloper
    ? "DESENVOLVEDOR"
    : userCanRotateQr
      ? "ADMINISTRAÇÃO"
      : "LIDERANÇA GERAL";
  const headerSubtitle = userIsDeveloper
    ? "Gerencie opções globais do sistema e o QR Code oficial de check-in."
    : userCanRotateQr
      ? "Gerencie e exporte o QR Code oficial usado pelos voluntários para validar presença no local."
      : "Visualize e exporte o QR Code oficial usado pelos voluntários para validar presença no local.";

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headerLead}>
          <p className={styles.pageEyebrow}>{headerEyebrow}</p>
          <h1 className={styles.pageTitle}>Configurações</h1>
          <p className={styles.pageSubtitle}>{headerSubtitle}</p>
        </div>

        {userIsDeveloper && (
          <span
            className={`${styles.statusBadge} ${
              maintenanceMode
                ? styles.statusBadgeWarning
                : styles.statusBadgeOnline
            }`}
          >
            <span className={styles.statusDot} aria-hidden="true" />
            {isLoading
              ? "Verificando estado..."
              : maintenanceMode
                ? "Manutenção ativa"
                : "Sistema online"}
          </span>
        )}
      </header>

      <div className="visually-hidden" aria-live="polite" role="status">
        {liveAnnouncement}
      </div>

      {userIsDeveloper && (
        <section
          className={styles.card}
          aria-labelledby={maintenanceHeadingId}
        >
          <div className={styles.cardHeader}>
            <div>
              <p className={styles.cardEyebrow}>CONTROLE DE ACESSO</p>
              <h2 id={maintenanceHeadingId} className={styles.cardTitle}>
                Modo de manutenção
              </h2>
              <p className={styles.cardSubtitle}>
                Bloqueia o login e o uso da plataforma para todos os demais
                usuários enquanto ajustes ou manutenções estiverem em andamento.
              </p>
            </div>
            <WrenchIcon className={styles.cardCornerIcon} />
          </div>

          {loadError && (
            <div className={styles.errorBanner} role="alert">
              <AlertCircleIcon className={styles.errorIcon} />
              <span>{loadError}</span>
            </div>
          )}

          <div
            className={`${styles.switchCard} ${
              draftMaintenanceMode ? styles.switchCardActive : ""
            }`}
          >
            <div className={styles.switchHeaderRow}>
              <div className={styles.switchLead}>
                <label
                  htmlFor={maintenanceSwitchId}
                  className={styles.switchTitle}
                >
                  Ativar modo de manutenção
                </label>
                <p id={maintenanceHintId} className={styles.switchHint}>
                  Quando ligado e salvo, nenhum usuário (incluindo
                  administradores) consegue fazer login ou permanecer
                  autenticado até que esta opção seja desligada.
                </p>
              </div>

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

            {draftMaintenanceMode ? (
              <div className={styles.activeCallout} role="status">
                <AlertTriangleIcon className={styles.activeCalloutIcon} />
                <div className={styles.activeCalloutBody}>
                  <p className={styles.activeCalloutTitle}>
                    Acesso restrito a desenvolvedores
                  </p>
                  <p className={styles.activeCalloutText}>
                    Somente contas com papel de desenvolvedor conseguem entrar e
                    operar o sistema enquanto o modo de manutenção permanecer
                    ligado.
                  </p>
                </div>
              </div>
            ) : (
              <div className={styles.onlineNote}>
                <ShieldCheckIcon className={styles.onlineNoteIcon} />
                <span>
                  O sistema está operando normalmente e aceitando logins de todos
                  os usuários autorizados.
                </span>
              </div>
            )}
          </div>

          {hasUnsavedChanges && (
            <div className={styles.unsavedNotice} role="status">
              <AlertTriangleIcon className={styles.errorIcon} />
              <span>
                Alteração pendente:{" "}
                {draftMaintenanceMode
                  ? "o sistema entrará em modo de manutenção"
                  : "o acesso ao sistema será liberado"}{" "}
                após clicar em &ldquo;Salvar alterações&rdquo;.
              </span>
            </div>
          )}

          <div className={styles.cardFooter}>
            <div>
              {formattedUpdatedAt && (
                <p className={styles.metaText}>
                  Última atualização: {formattedUpdatedAt}
                </p>
              )}
            </div>

            <div className={styles.footerActions}>
              {hasUnsavedChanges && (
                <button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={isSaving}
                  onClick={handleDiscard}
                >
                  Descartar
                </button>
              )}
              <button
                type="button"
                className={styles.primaryButton}
                disabled={isLoading || isSaving || !hasUnsavedChanges}
                aria-busy={isSaving}
                onClick={handleSave}
              >
                <CheckIcon />
                <span>{isSaving ? "Salvando..." : "Salvar alterações"}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      <section className={styles.card} aria-labelledby={qrHeadingId}>
        <div className={styles.cardHeader}>
          <div>
            <p className={styles.cardEyebrow}>VALIDAÇÃO PRESENCIAL</p>
            <h2 id={qrHeadingId} className={styles.cardTitle}>
              QR Code de check-in
            </h2>
            <p className={styles.cardSubtitle}>
              Imprima este QR Code e fixe em um local visível da igreja. Ao
              liberar o check-in, o voluntário lê este código com a câmera do
              celular para confirmar que está presente no dia.
            </p>
          </div>
          <QrCodeIcon className={styles.cardCornerIcon} />
        </div>

        {qrLoadError && (
          <div className={styles.errorBanner} role="alert">
            <AlertCircleIcon className={styles.errorIcon} />
            <span>{qrLoadError}</span>
          </div>
        )}

        <div className={styles.qrLayout}>
          <div className={styles.qrPreviewCard}>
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
                      ) : null
                    )
                  )}
                </svg>
              </div>
            ) : (
              <div className={styles.qrUnavailable}>
                <AlertCircleIcon />
                <span>QR Code indisponível</span>
              </div>
            )}
          </div>

          <div className={styles.qrInfoColumn}>
            <div className={styles.qrGuideBox}>
              <p className={styles.qrGuideTitle}>Como funciona no dia do culto</p>
              <ul className={styles.qrGuideList}>
                <li>
                  O check-in exige a câmera de um celular (computadores ficam
                  bloqueados para evitar confirmações remotas).
                </li>
                <li>
                  O mesmo QR Code vale para todos os ministérios e escalas até
                  que uma conta de administração decida redefini-lo.
                </li>
                <li>
                  Se redefinido, o código anterior deixa de funcionar na hora e o
                  cartaz na parede precisará ser substituído.
                </li>
              </ul>
            </div>

            {formattedQrUpdatedAt && (
              <p className={styles.metaText}>
                Última redefinição: {formattedQrUpdatedAt}
              </p>
            )}
          </div>
        </div>

        <div className={styles.exportGrid}>
          <div className={styles.exportOptionCard}>
            <div className={styles.exportOptionHeader}>
              <div>
                <h3 className={styles.exportOptionTitle}>Banner estilo Servus</h3>
                <p className={styles.exportOptionDesc}>
                  Arte pronta com a identidade visual do Servus e instruções de
                  check-in para imprimir e colar na igreja.
                </p>
              </div>
            </div>
            <div className={styles.exportOptionActions}>
              <button
                type="button"
                className={styles.primaryButton}
                disabled={isLoadingQr || !qrMatrix || Boolean(exportingKind)}
                aria-busy={exportingKind === "servus"}
                onClick={handleExportServus}
              >
                <DownloadIcon />
                <span>
                  {exportingKind === "servus"
                    ? "Gerando banner..."
                    : "Baixar banner"}
                </span>
              </button>
            </div>
          </div>

          <div className={styles.exportOptionCard}>
            <div className={styles.exportOptionHeader}>
              <div>
                <h3 className={styles.exportOptionTitle}>Só o QR Code</h3>
                <p className={styles.exportOptionDesc}>
                  Apenas o código em alta resolução sobre fundo branco, sem
                  textos nem moldura, para usar em artes próprias.
                </p>
              </div>
            </div>
            <div className={styles.exportOptionActions}>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={isLoadingQr || !qrMatrix || Boolean(exportingKind)}
                aria-busy={exportingKind === "raw"}
                onClick={handleExportRaw}
              >
                <DownloadIcon />
                <span>
                  {exportingKind === "raw"
                    ? "Baixando..."
                    : "Baixar só QR Code"}
                </span>
              </button>
            </div>
          </div>
        </div>

        <div className={styles.cardFooter}>
          <div>
            <p className={styles.metaText}>
              {userCanRotateQr
                ? "Somente administradores e desenvolvedores podem redefinir este código."
                : "A redefinição do QR Code é restrita a contas de administração."}
            </p>
          </div>

          {userCanRotateQr && (
            <div className={styles.footerActions}>
              <button
                type="button"
                className={styles.dangerOutlineButton}
                disabled={isLoadingQr || isRotatingQr}
                onClick={openRotateModal}
              >
                <RefreshCwIcon />
                <span>Redefinir QR Code</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {userCanRotateQr && (
        <dialog
          ref={rotateDialogRef}
          closedby="any"
          aria-labelledby={rotateModalTitleId}
          className={styles.confirmDialog}
          onCancel={(event) => {
            if (isRotatingQr) event.preventDefault();
          }}
          onClose={handleRotateDialogClose}
        >
          <form
            className={styles.modalForm}
            noValidate
            onSubmit={handleConfirmRotate}
          >
            <div className={styles.modalHeader}>
              <span className={styles.modalWarningBadge} aria-hidden="true">
                <AlertTriangleIcon />
              </span>
              <div>
                <h2 id={rotateModalTitleId} className={styles.modalTitle}>
                  Redefinir QR Code de check-in?
                </h2>
                <p className={styles.modalSubtitle}>
                  O QR Code atual será invalidado imediatamente. Qualquer cartaz
                  impresso com o código antigo deixará de validar a presença dos
                  voluntários na hora.
                </p>
              </div>
            </div>

            <div className={styles.fieldGroup}>
              <label htmlFor={rotateConfirmInputId} className={styles.fieldLabel}>
                Digite <strong>{ROTATE_CONFIRM_WORD}</strong> para confirmar
              </label>
              <input
                ref={rotateInputRef}
                id={rotateConfirmInputId}
                type="text"
                value={rotateConfirmText}
                placeholder={ROTATE_CONFIRM_WORD}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-invalid={rotateError ? "true" : "false"}
                aria-describedby={rotateError ? rotateErrorId : undefined}
                className={`${styles.input} ${
                  rotateError ? styles.inputError : ""
                }`}
                onChange={(event) => {
                  setRotateConfirmText(event.currentTarget.value);
                  if (rotateError) setRotateError("");
                }}
              />
              {rotateError && (
                <div id={rotateErrorId} className={styles.errorMsg}>
                  <AlertCircleIcon className={styles.errorIcon} />
                  <span>{rotateError}</span>
                </div>
              )}
            </div>

            <div className={styles.modalActions}>
              <button
                type="button"
                disabled={isRotatingQr}
                className={styles.secondaryButton}
                onClick={() => rotateDialogRef.current?.close("cancel")}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isRotatingQr}
                aria-busy={isRotatingQr}
                className={styles.modalDangerButton}
              >
                <RefreshCwIcon />
                <span>
                  {isRotatingQr ? "Redefinindo..." : "Confirmar redefinição"}
                </span>
              </button>
            </div>
          </form>
        </dialog>
      )}
    </div>
  );
}
