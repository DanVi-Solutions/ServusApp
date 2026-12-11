"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { usePrivateWorkspace } from "@/components/layout/PrivateWorkspaceContext";
import { QrScannerSheet } from "@/components/qr/QrScannerSheet";
import {
  AlertCircleIcon,
  ChevronRightIcon,
  MonitorIcon,
  PencilIcon,
  QrCodeIcon,
  SmartphoneIcon,
} from "@/components/ui/icons";
import { useToast } from "@/components/ui/ToastProvider";
import {
  DEVICE_NAME_MAX_LENGTH,
  NOT_PRIMARY_DEVICE,
  approveQrLogin,
  deviceDisplayName,
  deviceLimitFor,
  disconnectDevice,
  listMyDevices,
  previewQrLogin,
  renameDevice,
  transferPrimaryDevice,
  usesPrimaryDevice,
} from "@/features/devices/services/devicesService";
import {
  DEVICE_KIND,
  describeDevice,
} from "@/features/devices/utils/describeDevice";
import { isMobileDevice, isServusLoginQr } from "@/lib/deviceCamera";
import { closeDialogWithSuccess } from "@/lib/successCelebration";
import { LinkedDevicesIllustration } from "./LinkedDevicesIllustration";
import styles from "./DevicesView.module.css";

const NEW_SESSION_REFRESH_DELAY_MS = 2500;
const subscribeNoop = () => () => {};
const getServerMobileSnapshot = () => null;

const DETAIL_STEP = Object.freeze({
  OVERVIEW: "overview",
  CONFIRM_PRIMARY: "confirm-primary",
  RENAME: "rename",
});

const timeFormat = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
});
const dayFormat = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
});
const fullDayFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" });

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function formatMoment(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";

  const daysAgo = Math.round(
    (startOfDay(new Date()) - startOfDay(date)) / (24 * 60 * 60 * 1000),
  );
  const time = timeFormat.format(date);
  if (daysAgo === 0) return `hoje às ${time}`;
  if (daysAgo === 1) return `ontem às ${time}`;
  const day =
    date.getFullYear() === new Date().getFullYear()
      ? dayFormat.format(date)
      : fullDayFormat.format(date);
  return `em ${day} às ${time}`;
}

function pluralizeDevices(count) {
  return count === 1 ? "1 dispositivo" : `${count} dispositivos`;
}

async function fetchDevices() {
  const result = await listMyDevices();
  if (result.status === 403 && result.details?.code === NOT_PRIMARY_DEVICE) {
    const { primaryUserAgent, primaryDeviceName } = result.details;
    return {
      blocked: {
        primaryName: primaryUserAgent
          ? deviceDisplayName(primaryUserAgent, primaryDeviceName)
          : null,
      },
    };
  }
  if (!result.ok || !Array.isArray(result.data)) {
    return {
      error: result.error || "Não foi possível carregar seus dispositivos.",
    };
  }
  return {
    devices: result.data.map(toDeviceView),
  };
}

function toDeviceView(session) {
  const { name: automaticName, kind } = describeDevice(session.userAgent);
  return {
    ...session,
    kind,
    automaticName,
    name: session.deviceName || automaticName,
  };
}

function connectionSummary(count, maxDevices) {
  if (maxDevices !== null) return `${count} de ${maxDevices}`;
  return count === 1 ? "1 conectado" : `${count} conectados`;
}

function DeviceIcon({ kind }) {
  return kind === DEVICE_KIND.COMPUTER ? <MonitorIcon /> : <SmartphoneIcon />;
}

function DevicesUnavailable({
  onDesktop = false,
  primaryName = null,
  hasPrimaryDevice = true,
}) {
  const managingPhone = hasPrimaryDevice ? "celular principal" : "celular";
  return (
    <div className={styles.page}>
      <section className={styles.blockedCard}>
        <LinkedDevicesIllustration />
        {onDesktop ? (
          <>
            <h1 className={styles.blockedTitle}>
              Meus dispositivos fica no celular
            </h1>
            <p className={styles.blockedText}>
              Computadores não gerenciam dispositivos. Para conectar ou
              desconectar aparelhos, use o seu {managingPhone}.
            </p>
            <ol className={styles.blockedSteps}>
              <li>Abra o Servus no {managingPhone}.</li>
              <li>
                Toque na sua foto e em <strong>Meus dispositivos</strong>.
              </li>
            </ol>
          </>
        ) : (
          <>
            <h1 className={styles.blockedTitle}>Use seu celular principal</h1>
            <p className={styles.blockedText}>
              {primaryName ? (
                <>
                  Seu celular principal é o <strong>{primaryName}</strong>. Só
                  nele você conecta e desconecta dispositivos.
                </>
              ) : (
                "Só o celular principal conecta e desconecta dispositivos."
              )}
            </p>
            <p className={styles.blockedHint}>
              Trocou de celular? Saia e entre de novo no Servus por este
              celular: vamos perguntar se você quer torná-lo o principal. Ou, no
              celular principal, toque neste aparelho em{" "}
              <strong>Meus dispositivos</strong> e escolha{" "}
              <strong>Tornar principal</strong>.
            </p>
          </>
        )}
        <Link href="/schedule" className={styles.secondaryButton}>
          Voltar para as escalas
        </Link>
      </section>
    </div>
  );
}

export function DevicesView() {
  const toast = useToast();
  const { currentUser } = usePrivateWorkspace();
  const confirmTitleId = useId();
  const nameInputId = useId();
  const nameHintId = useId();
  const detailTitleId = useId();
  const confirmDialogRef = useRef(null);
  const detailDialogRef = useRef(null);
  const refreshTimerRef = useRef(null);
  const isMobile = useSyncExternalStore(
    subscribeNoop,
    isMobileDevice,
    getServerMobileSnapshot,
  );

  const [devices, setDevices] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [blocked, setBlocked] = useState(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [pendingLogin, setPendingLogin] = useState(null);
  const [approveError, setApproveError] = useState("");
  const [isApproving, setIsApproving] = useState(false);
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [detailStep, setDetailStep] = useState(DETAIL_STEP.OVERVIEW);
  const [isTransferring, setIsTransferring] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);

  const applyDevices = useCallback(
    ({ devices: loaded, blocked: blockedState, error }) => {
      setIsLoading(false);
      setLoadError(error ?? "");
      setBlocked(blockedState ?? null);
      if (loaded) setDevices(loaded);
    },
    [],
  );

  const loadDevices = useCallback(
    async () => applyDevices(await fetchDevices()),
    [applyDevices],
  );

  useEffect(() => {
    if (isMobile !== true) return undefined;
    let active = true;
    fetchDevices().then((outcome) => {
      if (active) applyDevices(outcome);
    });
    return () => {
      active = false;
      window.clearTimeout(refreshTimerRef.current);
    };
  }, [applyDevices, isMobile]);

  useEffect(() => {
    const dialog = confirmDialogRef.current;
    if (pendingLogin && dialog && !dialog.open) dialog.showModal();
  }, [pendingLogin]);

  useEffect(() => {
    const dialog = detailDialogRef.current;
    if (selectedDevice && dialog && !dialog.open) dialog.showModal();
  }, [selectedDevice]);

  const handleDetected = useCallback(async (rawCode) => {
    const result = await previewQrLogin(rawCode);
    if (!result.ok) {
      return {
        error: result.error || "Não foi possível ler este QR Code de login.",
      };
    }
    setApproveError("");
    setPendingLogin({
      qrCode: rawCode,
      device: describeDevice(result.data?.userAgent),
    });
    return null;
  }, []);

  const maxDevices = deviceLimitFor(currentUser);
  const hasPrimaryDevice = usesPrimaryDevice(currentUser);

  if (isMobile === false) {
    return <DevicesUnavailable onDesktop hasPrimaryDevice={hasPrimaryDevice} />;
  }
  if (blocked) return <DevicesUnavailable {...blocked} />;

  const currentDevice = devices.find((device) => device.current);
  const otherDevices = devices.filter((device) => !device.current);
  const remaining =
    maxDevices === null ? null : Math.max(maxDevices - devices.length, 0);
  const isAtLimit = remaining === 0;
  const isBusy = isRemoving || isTransferring || isRenaming;

  const openDetail = (device) => {
    setDetailStep(DETAIL_STEP.OVERVIEW);
    setSelectedDevice(device);
  };

  const startRename = () => {
    setNameDraft(selectedDevice?.deviceName ?? "");
    setDetailStep(DETAIL_STEP.RENAME);
  };

  const handleRename = async (event) => {
    event.preventDefault();
    if (!selectedDevice || isRenaming) return;
    setIsRenaming(true);

    const name = nameDraft.trim();
    const result = await renameDevice(selectedDevice.id, name || null);
    setIsRenaming(false);

    if (!result.ok) {
      toast.error(result.error || "Não foi possível salvar o nome.");
      return;
    }

    const renamed = toDeviceView({
      ...selectedDevice,
      deviceName: name || null,
    });
    setDevices((current) =>
      current.map((device) => (device.id === renamed.id ? renamed : device)),
    );
    setSelectedDevice(renamed);
    setDetailStep(DETAIL_STEP.OVERVIEW);
    toast.success(name ? "Nome atualizado." : "Nome automático restaurado.");
  };

  const handleApprove = async () => {
    if (!pendingLogin || isApproving) return;
    setIsApproving(true);
    setApproveError("");

    const result = await approveQrLogin(pendingLogin.qrCode);

    if (!result.ok) {
      setIsApproving(false);
      setApproveError(
        result.error || "Não foi possível conectar este dispositivo.",
      );
      return;
    }

    await closeDialogWithSuccess(
      confirmDialogRef.current,
      {
        variant: "connect",
        label: "Dispositivo conectado",
        caption: pendingLogin.device.name,
      },
      "approved",
    );
    setIsApproving(false);
    window.clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = window.setTimeout(
      loadDevices,
      NEW_SESSION_REFRESH_DELAY_MS,
    );
  };

  const handleTransferPrimary = async () => {
    if (!selectedDevice || isTransferring) return;
    setIsTransferring(true);

    const result = await transferPrimaryDevice(selectedDevice.id);
    setIsTransferring(false);

    if (!result.ok) {
      toast.error(
        result.error || "Não foi possível trocar o celular principal.",
      );
      return;
    }

    detailDialogRef.current?.close("transferred");
    toast.success(`${selectedDevice.name} agora é o seu celular principal.`);
    await loadDevices();
  };

  const handleRemove = async () => {
    if (!selectedDevice || isRemoving) return;
    setIsRemoving(true);

    const result = await disconnectDevice(selectedDevice.id);
    setIsRemoving(false);

    if (!result.ok) {
      toast.error(
        result.error || "Não foi possível desconectar o dispositivo.",
      );
      return;
    }

    detailDialogRef.current?.close("removed");
    setDevices((current) =>
      current.filter((device) => device.id !== selectedDevice.id),
    );
    toast.success(`${selectedDevice.name} foi desconectado.`);
  };

  return (
    <div className={styles.page}>
      <h1 className={styles.pageTitle}>Meus dispositivos</h1>

      {loadError && (
        <div className={styles.errorBanner} role="alert">
          <AlertCircleIcon className={styles.errorIcon} />
          <span>{loadError}</span>
        </div>
      )}

      <section className={styles.hero} aria-label="Conectar dispositivo">
        <LinkedDevicesIllustration />
        <p className={styles.heroText}>
          {maxDevices === null
            ? "Você pode conectar quantos dispositivos quiser à sua conta."
            : isLoading
              ? `Use o Servus em até ${maxDevices} dispositivos ao mesmo tempo.`
              : isAtLimit
                ? `Você atingiu o limite de ${maxDevices} dispositivos. Desconecte um para conectar outro.`
                : `Você pode conectar mais ${pluralizeDevices(remaining)} à sua conta.`}
        </p>
        <button
          type="button"
          className={styles.connectButton}
          disabled={isLoading || Boolean(loadError) || isAtLimit}
          onClick={() => setIsScannerOpen(true)}
        >
          <QrCodeIcon />
          <span>Conectar dispositivo</span>
        </button>
        <p className={styles.heroHint}>
          No computador, toque em <strong>Entrar com QR Code</strong> e leia o
          código com este celular.
        </p>
      </section>

      {isLoading ? (
        <div
          className={styles.listSkeleton}
          role="status"
          aria-label="Carregando dispositivos"
        />
      ) : (
        <>
          {currentDevice && (
            <section
              className={styles.section}
              aria-labelledby={`${detailTitleId}-current`}
            >
              <h2
                id={`${detailTitleId}-current`}
                className={styles.sectionLabel}
              >
                Este dispositivo
              </h2>
              <button
                type="button"
                className={`${styles.deviceRow} ${styles.deviceButton} ${styles.currentRow}`}
                onClick={() => openDetail(currentDevice)}
              >
                <span
                  className={`${styles.deviceIcon} ${styles.currentIcon}`}
                  aria-hidden="true"
                >
                  <DeviceIcon kind={currentDevice.kind} />
                </span>
                <span className={styles.deviceText}>
                  <span className={styles.deviceName}>
                    {currentDevice.name}
                    {currentDevice.primary && (
                      <span className={styles.primaryBadge}>Principal</span>
                    )}
                  </span>
                  <span className={styles.deviceMeta}>Usando agora</span>
                </span>
                <ChevronRightIcon className={styles.chevron} />
              </button>
            </section>
          )}

          <section
            className={styles.section}
            aria-labelledby={`${detailTitleId}-others`}
          >
            <div className={styles.sectionHeader}>
              <h2
                id={`${detailTitleId}-others`}
                className={styles.sectionLabel}
              >
                Dispositivos conectados
              </h2>
              <span
                className={`${styles.counter} ${
                  isAtLimit ? styles.counterFull : ""
                }`}
              >
                {connectionSummary(devices.length, maxDevices)}
              </span>
            </div>

            {otherDevices.length > 0 ? (
              <>
                <p className={styles.sectionHint}>
                  Toque em um dispositivo para renomeá-lo ou desconectá-lo.
                </p>
                <ul className={styles.deviceList}>
                  {otherDevices.map((device) => (
                    <li key={device.id}>
                      <button
                        type="button"
                        className={`${styles.deviceRow} ${styles.deviceButton}`}
                        onClick={() => openDetail(device)}
                      >
                        <span className={styles.deviceIcon} aria-hidden="true">
                          <DeviceIcon kind={device.kind} />
                        </span>
                        <span className={styles.deviceText}>
                          <span className={styles.deviceName}>
                            {device.name}
                          </span>
                          <span className={styles.deviceMeta}>
                            Último acesso {formatMoment(device.lastActiveAt)}
                          </span>
                        </span>
                        <ChevronRightIcon className={styles.chevron} />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className={styles.emptyText}>
                Nenhum outro dispositivo conectado. Conecte um computador para
                entrar sem digitar seu código.
              </p>
            )}
          </section>
        </>
      )}

      <QrScannerSheet
        open={isScannerOpen}
        title="Conectar dispositivo"
        introTitle="Prepare a câmera"
        introText="Aponte o celular para o QR Code na tela de login."
        scanHint="Aponte para o QR Code na tela de login."
        busyLabel="Lendo QR Code..."
        desktopMessage={
          hasPrimaryDevice
            ? "Computadores não conectam dispositivos. Use seu celular principal."
            : "Computadores não conectam dispositivos. Use o Servus no celular."
        }
        acceptsCode={isServusLoginQr}
        invalidCodeMessage="Esse não é um QR Code de login do Servus."
        onDetected={handleDetected}
        onClose={() => setIsScannerOpen(false)}
      />

      <dialog
        ref={confirmDialogRef}
        closedby="any"
        aria-labelledby={confirmTitleId}
        className={styles.confirmDialog}
        onCancel={(event) => {
          if (isApproving) event.preventDefault();
        }}
        onClose={() => {
          setPendingLogin(null);
          setApproveError("");
        }}
      >
        {pendingLogin && (
          <div className={styles.modalBody}>
            <h2 id={confirmTitleId} className={styles.modalTitle}>
              Conectar este dispositivo?
            </h2>
            <div className={styles.modalDevice}>
              <span className={styles.deviceIcon} aria-hidden="true">
                <DeviceIcon kind={pendingLogin.device.kind} />
              </span>
              <p className={styles.deviceName}>{pendingLogin.device.name}</p>
            </div>
            <p className={styles.modalText}>
              Só confirme se foi você quem abriu o Servus nesse aparelho agora.
            </p>
            {approveError && (
              <div className={styles.errorBanner} role="alert">
                <AlertCircleIcon className={styles.errorIcon} />
                <span>{approveError}</span>
              </div>
            )}
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={isApproving}
                onClick={() => confirmDialogRef.current?.close("cancel")}
              >
                Cancelar
              </button>
              <button
                type="button"
                className={styles.primaryButton}
                disabled={isApproving}
                aria-busy={isApproving}
                onClick={handleApprove}
              >
                {isApproving ? "Conectando..." : "Conectar"}
              </button>
            </div>
          </div>
        )}
      </dialog>

      <dialog
        ref={detailDialogRef}
        closedby="any"
        aria-labelledby={detailTitleId}
        className={styles.confirmDialog}
        onCancel={(event) => {
          if (isBusy) event.preventDefault();
        }}
        onClose={() => {
          setSelectedDevice(null);
          setDetailStep(DETAIL_STEP.OVERVIEW);
        }}
      >
        {selectedDevice && detailStep === DETAIL_STEP.RENAME && (
          <form className={styles.modalBody} onSubmit={handleRename}>
            <h2 id={detailTitleId} className={styles.modalTitle}>
              Nome do dispositivo
            </h2>
            <label htmlFor={nameInputId} className={styles.fieldLabel}>
              Como você quer chamar este aparelho?
            </label>
            <input
              id={nameInputId}
              className={styles.nameInput}
              value={nameDraft}
              maxLength={DEVICE_NAME_MAX_LENGTH}
              placeholder={selectedDevice.automaticName}
              autoComplete="off"
              enterKeyHint="done"
              aria-describedby={nameHintId}
              autoFocus
              onChange={(event) => setNameDraft(event.target.value)}
            />
            <p id={nameHintId} className={styles.fieldHint}>
              <span>
                Deixe em branco para usar o nome automático (
                {selectedDevice.automaticName}).
              </span>
              <span className={styles.charCount}>
                {nameDraft.length}/{DEVICE_NAME_MAX_LENGTH}
              </span>
            </p>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={isRenaming}
                onClick={() => setDetailStep(DETAIL_STEP.OVERVIEW)}
              >
                Voltar
              </button>
              <button
                type="submit"
                className={styles.primaryButton}
                disabled={isRenaming}
                aria-busy={isRenaming}
              >
                {isRenaming ? "Salvando..." : "Salvar"}
              </button>
            </div>
          </form>
        )}
        {selectedDevice && detailStep === DETAIL_STEP.CONFIRM_PRIMARY && (
          <div className={styles.modalBody}>
            <h2 id={detailTitleId} className={styles.modalTitle}>
              Tornar {selectedDevice.name} o celular principal?
            </h2>
            <p className={styles.modalText}>
              Este celular deixará de gerenciar seus dispositivos. A partir daí,
              só o {selectedDevice.name} conecta e desconecta aparelhos.
            </p>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={isTransferring}
                onClick={() => setDetailStep(DETAIL_STEP.OVERVIEW)}
              >
                Voltar
              </button>
              <button
                type="button"
                className={styles.primaryButton}
                disabled={isTransferring}
                aria-busy={isTransferring}
                onClick={handleTransferPrimary}
              >
                {isTransferring ? "Trocando..." : "Tornar principal"}
              </button>
            </div>
          </div>
        )}
        {selectedDevice && detailStep === DETAIL_STEP.OVERVIEW && (
          <div className={styles.modalBody}>
            <div className={styles.detailHeader}>
              <span
                className={`${styles.deviceIcon} ${styles.detailIcon}`}
                aria-hidden="true"
              >
                <DeviceIcon kind={selectedDevice.kind} />
              </span>
              <div className={styles.detailTitleRow}>
                <h2 id={detailTitleId} className={styles.modalTitle}>
                  {selectedDevice.name}
                </h2>
                <button
                  type="button"
                  className={styles.iconButton}
                  aria-label="Editar nome"
                  title="Editar nome"
                  onClick={startRename}
                >
                  <PencilIcon />
                </button>
              </div>
              {selectedDevice.deviceName && (
                <p className={styles.detailSubtitle}>
                  {selectedDevice.automaticName}
                </p>
              )}
              {selectedDevice.current && (
                <p className={styles.detailSubtitle}>
                  Este dispositivo
                  {selectedDevice.primary ? " · celular principal" : ""}
                </p>
              )}
            </div>
            <dl className={styles.detailList}>
              <div>
                <dt>Último acesso</dt>
                <dd>{formatMoment(selectedDevice.lastActiveAt)}</dd>
              </div>
              <div>
                <dt>Conectado</dt>
                <dd>{formatMoment(selectedDevice.startedAt)}</dd>
              </div>
            </dl>
            {selectedDevice.current ? (
              <p className={styles.modalText}>
                Para sair do Servus neste celular, use Sair no menu da sua foto.
              </p>
            ) : (
              <p className={styles.modalText}>
                Ao desconectar, esse aparelho sai do Servus na hora. Para voltar
                a usar, será preciso entrar de novo.
              </p>
            )}
            <div className={styles.detailActions}>
              {selectedDevice.current && (
                <button
                  type="button"
                  className={styles.primaryButton}
                  onClick={startRename}
                >
                  <PencilIcon />
                  <span>Editar nome</span>
                </button>
              )}
              {hasPrimaryDevice &&
                selectedDevice.mobile &&
                !selectedDevice.current && (
                <button
                  type="button"
                  className={styles.primaryButton}
                  disabled={isRemoving}
                  onClick={() => setDetailStep(DETAIL_STEP.CONFIRM_PRIMARY)}
                >
                  <SmartphoneIcon />
                  <span>Tornar principal</span>
                </button>
              )}
              {!selectedDevice.current && (
                <button
                  type="button"
                  className={styles.dangerButton}
                  disabled={isRemoving}
                  aria-busy={isRemoving}
                  onClick={handleRemove}
                >
                  {isRemoving ? "Desconectando..." : "Desconectar"}
                </button>
              )}
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={isRemoving}
                onClick={() => detailDialogRef.current?.close("cancel")}
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
