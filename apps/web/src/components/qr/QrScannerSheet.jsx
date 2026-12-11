"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  ArrowRightIcon,
  CloseIcon,
  RefreshCwIcon,
  SmartphoneIcon,
} from "@/components/ui/icons";
import {
  isCameraApiSupported,
  isMobileDevice,
  queryCameraPermissionState,
} from "@/lib/deviceCamera";
import { closeDialogWithSuccess } from "@/lib/successCelebration";
import { ScannerIllustration } from "./ScannerIllustration";
import { SCANNER_START, useQrScanner } from "./useQrScanner";
import styles from "./QrScannerSheet.module.css";

const START_ERRORS = {
  [SCANNER_START.NO_CAMERA]: "Nenhuma câmera foi encontrada neste aparelho.",
  [SCANNER_START.FAILED]:
    "Não foi possível abrir a câmera. Feche outros apps que estejam usando a câmera e tente de novo.",
};

export function QrScannerSheet({
  open,
  title,
  subtitle,
  introTitle,
  introText,
  scanHint,
  busyLabel,
  desktopMessage,
  acceptsCode,
  invalidCodeMessage,
  successFeedback,
  onDetected,
  onClose,
}) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const isBusyRef = useRef(false);

  const [phase, setPhase] = useState("idle");
  const [scanWarning, setScanWarning] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const handleCode = useCallback(
    async (rawCode) => {
      if (isBusyRef.current) return true;
      if (!acceptsCode(rawCode)) {
        setScanWarning(invalidCodeMessage);
        return false;
      }

      isBusyRef.current = true;
      setScanWarning("");
      setErrorMsg("");
      setPhase("busy");
      navigator.vibrate?.(80);

      const outcome = await onDetected(rawCode);

      if (outcome?.error) {
        isBusyRef.current = false;
        setPhase("error");
        setErrorMsg(outcome.error);
        return true;
      }

      if (successFeedback) {
        await closeDialogWithSuccess(
          dialogRef.current,
          successFeedback,
          "done",
        );
      } else {
        dialogRef.current?.close("done");
      }
      return true;
    },
    [acceptsCode, invalidCodeMessage, onDetected, successFeedback],
  );

  const {
    videoRef,
    start: startScanner,
    stop: stopScanner,
    resume: resumeScanner,
  } = useQrScanner({ onDetected: handleCode });

  const startCamera = useCallback(async () => {
    setPhase("starting");
    setScanWarning("");
    setErrorMsg("");

    const result = await startScanner();
    if (result === SCANNER_START.SCANNING) setPhase("scanning");
    else if (result === SCANNER_START.DENIED) setPhase("denied");
    else if (result === SCANNER_START.UNSUPPORTED) setPhase("unsupported");
    else if (result !== SCANNER_START.CANCELLED) {
      setPhase("error");
      setErrorMsg(START_ERRORS[result] ?? START_ERRORS[SCANNER_START.FAILED]);
    }
  }, [startScanner]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open) {
      stopScanner();
      isBusyRef.current = false;
      if (dialog?.open) dialog.close("reset");
      return undefined;
    }

    if (dialog && !dialog.open) {
      dialog.returnValue = "";
      dialog.showModal();
    }

    let cancelled = false;

    async function initialize() {
      const mobile = isMobileDevice();
      const supported = isCameraApiSupported();
      const permission =
        mobile && supported ? await queryCameraPermissionState() : "unknown";
      if (cancelled) return;

      setScanWarning("");
      setErrorMsg("");

      if (!mobile) setPhase("desktop-blocked");
      else if (!supported) setPhase("unsupported");
      else if (permission === "denied") setPhase("denied");
      else setPhase("intro");
    }

    initialize();

    return () => {
      cancelled = true;
      stopScanner();
    };
  }, [open, stopScanner]);

  useEffect(() => {
    if (!open) return undefined;

    const handleVisibilityChange = () => {
      if (document.hidden && !isBusyRef.current) {
        stopScanner();
        setPhase((current) =>
          current === "scanning" || current === "starting" ? "intro" : current,
        );
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [open, stopScanner]);

  const handleClose = () => {
    stopScanner();
    isBusyRef.current = false;
    setPhase("idle");
    setScanWarning("");
    setErrorMsg("");
    onClose?.();
  };

  const handleScanAgain = () => {
    setScanWarning("");
    setErrorMsg("");
    if (resumeScanner()) setPhase("scanning");
    else startCamera();
  };

  const showIntro = phase === "idle" || phase === "intro";
  const showViewport =
    phase === "starting" || phase === "scanning" || phase === "busy";
  const isBlocking = phase === "desktop-blocked" || phase === "unsupported";

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      className={styles.dialog}
      onCancel={(event) => {
        if (phase === "busy") event.preventDefault();
      }}
      onClose={handleClose}
    >
      <div className={styles.container}>
        <div className={styles.header}>
          <div className={styles.headerText}>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </div>

          <button
            type="button"
            aria-label="Fechar"
            disabled={phase === "busy"}
            className={styles.closeBtn}
            onClick={() => dialogRef.current?.close("cancel")}
          >
            <CloseIcon />
          </button>
        </div>

        <div className={styles.body}>
          {showIntro && (
            <div className={styles.intro}>
              <ScannerIllustration />
              <h3 className={styles.introTitle}>{introTitle}</h3>
              <p className={styles.introText}>{introText}</p>
            </div>
          )}

          {phase === "desktop-blocked" && (
            <div
              className={`${styles.stateBox} ${styles.stateBoxWarning}`}
              role="alert"
            >
              <span
                className={`${styles.stateBadge} ${styles.stateBadgeWarning}`}
                aria-hidden="true"
              >
                <SmartphoneIcon />
              </span>
              <div className={styles.stateContent}>
                <h3 className={styles.stateTitle}>Use o celular</h3>
                <p className={styles.stateText}>{desktopMessage}</p>
              </div>
            </div>
          )}

          {phase === "unsupported" && (
            <div
              className={`${styles.stateBox} ${styles.stateBoxError}`}
              role="alert"
            >
              <span
                className={`${styles.stateBadge} ${styles.stateBadgeError}`}
                aria-hidden="true"
              >
                <AlertCircleIcon />
              </span>
              <div className={styles.stateContent}>
                <h3 className={styles.stateTitle}>Câmera indisponível</h3>
                <p className={styles.stateText}>
                  Abra o Servus em um navegador atualizado no celular para usar
                  a câmera.
                </p>
              </div>
            </div>
          )}

          {phase === "denied" && (
            <div
              className={`${styles.stateBox} ${styles.stateBoxError}`}
              role="alert"
            >
              <span
                className={`${styles.stateBadge} ${styles.stateBadgeError}`}
                aria-hidden="true"
              >
                <AlertCircleIcon />
              </span>
              <div className={styles.stateContent}>
                <h3 className={styles.stateTitle}>Câmera bloqueada</h3>
                <p className={styles.stateText}>
                  Libere a câmera para este site nas configurações do navegador
                  e tente de novo.
                </p>
              </div>
            </div>
          )}

          <div
            className={`${styles.viewportWrap} ${
              showViewport ? "" : styles.viewportHidden
            }`}
          >
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={styles.videoPreview}
            />
            {phase === "scanning" && (
              <div className={styles.scanOverlay} aria-hidden="true">
                <div className={styles.scanReticle} />
              </div>
            )}
            {(phase === "starting" || phase === "busy") && (
              <div className={styles.startingOverlay} role="status">
                <span>
                  {phase === "starting" ? "Abrindo câmera..." : busyLabel}
                </span>
              </div>
            )}
          </div>

          {phase === "scanning" && (
            <p className={styles.scanHint}>{scanHint}</p>
          )}

          {scanWarning && (
            <div className={styles.inlineWarning} role="status">
              <AlertTriangleIcon className={styles.inlineIcon} />
              <span>{scanWarning}</span>
            </div>
          )}

          {phase === "error" && errorMsg && (
            <div className={styles.inlineError} role="alert">
              <AlertCircleIcon className={styles.inlineIcon} />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        <div className={styles.footer}>
          <button
            type="button"
            disabled={phase === "busy"}
            className={styles.cancelBtn}
            onClick={() => dialogRef.current?.close("cancel")}
          >
            {isBlocking ? "Entendi" : "Cancelar"}
          </button>

          {showIntro && (
            <button
              type="button"
              disabled={phase === "idle"}
              className={styles.primaryBtn}
              onClick={startCamera}
            >
              <span>Avançar</span>
              <ArrowRightIcon />
            </button>
          )}

          {phase === "denied" && (
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={startCamera}
            >
              <RefreshCwIcon />
              <span>Tentar de novo</span>
            </button>
          )}

          {phase === "error" && (
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={handleScanAgain}
            >
              <RefreshCwIcon />
              <span>Escanear de novo</span>
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
