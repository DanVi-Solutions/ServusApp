"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CameraIcon,
  CloseIcon,
  QrCodeIcon,
  RefreshCwIcon,
  SmartphoneIcon,
} from "@/components/ui/icons";
import { checkInToSchedule } from "@/features/schedules/services/schedulesService";
import {
  hasSeenCameraConsent,
  isCameraApiSupported,
  isMobileCheckInDevice,
  isServusCheckInQr,
  markCameraConsentSeen,
  queryCameraPermissionState,
} from "@/features/schedules/utils/deviceCamera";
import styles from "./CheckInScannerModal.module.css";

const SCAN_INTERVAL_MS = 180;
const MAX_SCAN_DIMENSION = 720;

export function CheckInScannerModal({ attendance, onClose, onSuccess }) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);
  const scanTimerRef = useRef(null);
  const detectorRef = useRef(null);
  const jsQrRef = useRef(null);
  const isScanningActiveRef = useRef(false);
  const isSubmittingRef = useRef(false);
  const attendanceRef = useRef(attendance);

  const [phase, setPhase] = useState("idle");
  const [scanWarning, setScanWarning] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    attendanceRef.current = attendance;
  }, [attendance]);

  const stopCamera = useCallback(() => {
    isScanningActiveRef.current = false;
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }

    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      }
      streamRef.current = null;
    }

    const video = videoRef.current;
    if (video) {
      video.pause?.();
      video.srcObject = null;
    }
  }, []);

  const ensureDecoder = useCallback(async () => {
    if (detectorRef.current || jsQrRef.current) return;

    if (
      typeof window !== "undefined" &&
      "BarcodeDetector" in window &&
      typeof window.BarcodeDetector?.getSupportedFormats === "function"
    ) {
      try {
        const formats = await window.BarcodeDetector.getSupportedFormats();
        if (Array.isArray(formats) && formats.includes("qr_code")) {
          detectorRef.current = new window.BarcodeDetector({
            formats: ["qr_code"],
          });
          return;
        }
      } catch {
        // Fall back to jsQR
      }
    }

    const mod = await import("jsqr");
    jsQrRef.current = mod.default || mod;
  }, []);

  const decodeCurrentFrame = useCallback(async () => {
    const video = videoRef.current;
    if (
      !video ||
      video.readyState < 2 ||
      video.videoWidth === 0 ||
      video.videoHeight === 0
    ) {
      return "";
    }

    if (detectorRef.current) {
      try {
        const codes = await detectorRef.current.detect(video);
        const found = codes.find((item) => item?.rawValue)?.rawValue;
        if (found) return found.trim();
      } catch {
        // Fallback to jsQR if BarcodeDetector fails at runtime
      }
    }

    if (!jsQrRef.current) {
      const mod = await import("jsqr");
      jsQrRef.current = mod.default || mod;
    }

    const scale = Math.min(
      1,
      MAX_SCAN_DIMENSION / Math.max(video.videoWidth, video.videoHeight)
    );
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));

    if (!canvasRef.current) {
      canvasRef.current = document.createElement("canvas");
    }
    const canvas = canvasRef.current;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return "";

    ctx.drawImage(video, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    const result = jsQrRef.current(imageData.data, width, height, {
      inversionAttempts: "dontInvert",
    });

    return result?.data ? String(result.data).trim() : "";
  }, []);

  const scheduleNextScan = useCallback(
    (runTick) => {
      if (!isScanningActiveRef.current) return;
      scanTimerRef.current = window.setTimeout(runTick, SCAN_INTERVAL_MS);
    },
    []
  );

  const handleDetectedCode = useCallback(
    async (rawCode) => {
      const target = attendanceRef.current;
      if (!target || isSubmittingRef.current) return;

      if (!isServusCheckInQr(rawCode)) {
        setScanWarning(
          "Este QR Code não pertence ao check-in do Servus. Aponte a câmera para o QR Code oficial exibido na igreja."
        );
        return false;
      }

      isScanningActiveRef.current = false;
      isSubmittingRef.current = true;
      setScanWarning("");
      setErrorMsg("");
      setPhase("submitting");

      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(80);
      }

      const res = await checkInToSchedule(target.assignmentId, rawCode);
      isSubmittingRef.current = false;

      if (!attendanceRef.current) {
        stopCamera();
        return true;
      }

      if (!res.ok) {
        setPhase("error");
        setErrorMsg(
          res.error ||
            "Não foi possível validar o check-in com este QR Code."
        );
        return true;
      }

      stopCamera();
      dialogRef.current?.close("confirmed");
      await onSuccess?.(target);
      return true;
    },
    [onSuccess, stopCamera]
  );

  const startScanLoop = useCallback(() => {
    isScanningActiveRef.current = true;

    const tick = async () => {
      if (!isScanningActiveRef.current) return;

      try {
        const detected = await decodeCurrentFrame();
        if (detected && isScanningActiveRef.current) {
          const handled = await handleDetectedCode(detected);
          if (handled) return;
        }
      } catch {
        // Ignore transient frame decode failures
      }

      scheduleNextScan(tick);
    };

    scheduleNextScan(tick);
  }, [decodeCurrentFrame, handleDetectedCode, scheduleNextScan]);

  const startCamera = useCallback(async () => {
    if (!isCameraApiSupported()) {
      setPhase("unsupported");
      return;
    }

    stopCamera();
    setPhase("starting");
    setScanWarning("");
    setErrorMsg("");

    let stream;
    try {
      await ensureDecoder();
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
      } catch (err) {
        if (err?.name === "OverconstrainedError") {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        } else {
          throw err;
        }
      }
    } catch (err) {
      const name = err?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setPhase("denied");
        return;
      }
      if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setPhase("error");
        setErrorMsg("Nenhuma câmera traseira ou frontal foi encontrada neste dispositivo.");
        return;
      }
      setPhase("error");
      setErrorMsg(
        "Não foi possível acessar a câmera agora. Feche outros apps que estejam usando a câmera e tente novamente."
      );
      return;
    }

    if (!attendanceRef.current) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      return;
    }

    markCameraConsentSeen();
    streamRef.current = stream;

    const video = videoRef.current;
    if (!video) {
      stopCamera();
      return;
    }

    video.srcObject = stream;
    try {
      await video.play();
    } catch {
      // Autoplay with muted+playsInline may settle on loadedmetadata
    }

    setPhase("scanning");
    startScanLoop();
  }, [ensureDecoder, startScanLoop, stopCamera]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!attendance) {
      stopCamera();
      isSubmittingRef.current = false;
      if (dialog?.open) {
        dialog.close("reset");
      }
      return undefined;
    }

    if (dialog && !dialog.open) {
      dialog.returnValue = "";
      dialog.showModal();
    }

    let cancelled = false;

    async function initialize() {
      const mobile = isMobileCheckInDevice();
      const supported = isCameraApiSupported();
      const permState = mobile && supported ? await queryCameraPermissionState() : "unknown";
      if (cancelled) return;

      setScanWarning("");
      setErrorMsg("");

      if (!mobile) {
        setPhase("desktop-blocked");
        return;
      }

      if (!supported) {
        setPhase("unsupported");
        return;
      }

      if (permState === "denied") {
        setPhase("denied");
        return;
      }

      if (permState === "granted" && hasSeenCameraConsent()) {
        await startCamera();
        return;
      }

      setPhase("consent");
    }

    initialize();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [attendance, startCamera, stopCamera]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && streamRef.current) {
        stopCamera();
        if (attendanceRef.current) {
          setPhase("consent");
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      stopCamera();
    };
  }, [stopCamera]);

  const handleClose = () => {
    stopCamera();
    isSubmittingRef.current = false;
    setPhase("idle");
    setScanWarning("");
    setErrorMsg("");
    onClose?.();
  };

  const handleResumeScanning = () => {
    if (streamRef.current) {
      setScanWarning("");
      setErrorMsg("");
      setPhase("scanning");
      startScanLoop();
      return;
    }
    startCamera();
  };

  const isBusy = phase === "starting" || phase === "submitting";
  const showViewport = phase === "starting" || phase === "scanning" || phase === "submitting";

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      className={styles.dialog}
      onCancel={(event) => {
        if (phase === "submitting") {
          event.preventDefault();
        }
      }}
      onClose={handleClose}
    >
      <div className={styles.container}>
        <div className={styles.header}>
          <div>
            <p className={styles.eyebrow}>CHECK-IN PRESENCIAL</p>
            <h2 id={titleId} className={styles.title}>
              Ler QR Code da igreja
            </h2>
          </div>

          <button
            type="button"
            aria-label="Fechar leitor de QR Code"
            disabled={phase === "submitting"}
            className={styles.closeBtn}
            onClick={() => dialogRef.current?.close("cancel")}
          >
            <CloseIcon />
          </button>
        </div>

        <div className={styles.body}>
          {attendance && (
            <div className={styles.scheduleMeta}>
              <span className={styles.scheduleMinistry}>
                {attendance.ministryName}
              </span>
              <span className={styles.scheduleTitle}>{attendance.title}</span>
              <span className={styles.scheduleMoment}>
                {attendance.fullDateLabel}, às {attendance.time}
              </span>
            </div>
          )}

          {phase === "desktop-blocked" && (
            <div className={`${styles.stateBox} ${styles.stateBoxWarning}`} role="alert">
              <span className={`${styles.stateBadge} ${styles.stateBadgeWarning}`} aria-hidden="true">
                <SmartphoneIcon />
              </span>
              <div className={styles.stateContent}>
                <h3 className={styles.stateTitle}>Disponível apenas pelo celular</h3>
                <p className={styles.stateText}>
                  Para garantir que você já está no local, o check-in exige ler o
                  QR Code da igreja com a câmera do celular e não pode ser feito
                  por um computador.
                </p>
              </div>
            </div>
          )}

          {phase === "unsupported" && (
            <div className={`${styles.stateBox} ${styles.stateBoxError}`} role="alert">
              <span className={`${styles.stateBadge} ${styles.stateBadgeError}`} aria-hidden="true">
                <AlertCircleIcon />
              </span>
              <div className={styles.stateContent}>
                <h3 className={styles.stateTitle}>Câmera indisponível neste navegador</h3>
                <p className={styles.stateText}>
                  Não foi possível acessar a câmera. Abra o Servus em um navegador
                  atualizado no celular (via conexão segura HTTPS) para concluir
                  seu check-in.
                </p>
              </div>
            </div>
          )}

          {phase === "consent" && (
            <div className={`${styles.stateBox} ${styles.stateBoxInfo}`}>
              <span className={styles.stateBadge} aria-hidden="true">
                <CameraIcon />
              </span>
              <div className={styles.stateContent}>
                <h3 className={styles.stateTitle}>
                  Permissão da câmera necessária
                </h3>
                <p className={styles.stateText}>
                  Para confirmar sua presença no dia da escala, o Servus precisa
                  ligar a câmera do seu celular e ler o QR Code fixado na
                  parede da igreja. Caso não permita o acesso à câmera, não será
                  possível confirmar o check-in.
                </p>
              </div>
            </div>
          )}

          {phase === "denied" && (
            <div className={`${styles.stateBox} ${styles.stateBoxError}`} role="alert">
              <span className={`${styles.stateBadge} ${styles.stateBadgeError}`} aria-hidden="true">
                <AlertCircleIcon />
              </span>
              <div className={styles.stateContent}>
                <h3 className={styles.stateTitle}>Acesso à câmera bloqueado</h3>
                <p className={styles.stateText}>
                  Sem a permissão da câmera não é possível validar seu check-in.
                  Libere o acesso à câmera para este site nas configurações do
                  navegador e toque em &ldquo;Tentar novamente&rdquo;.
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
            {(phase === "starting" || phase === "submitting") && (
              <div className={styles.startingOverlay} role="status">
                <span>
                  {phase === "starting"
                    ? "Abrindo câmera..."
                    : "Validando QR Code..."}
                </span>
              </div>
            )}
          </div>

          {phase === "scanning" && (
            <p className={styles.scanHint}>
              <QrCodeIcon />
              <span>Aponte a câmera para o QR Code de check-in da igreja.</span>
            </p>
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
            disabled={phase === "submitting"}
            className={styles.cancelBtn}
            onClick={() => dialogRef.current?.close("cancel")}
          >
            {phase === "desktop-blocked" || phase === "unsupported"
              ? "Entendi"
              : "Cancelar"}
          </button>

          {phase === "consent" && (
            <button
              type="button"
              disabled={isBusy}
              className={styles.primaryBtn}
              onClick={startCamera}
            >
              <CameraIcon />
              <span>Permitir câmera e escanear</span>
            </button>
          )}

          {phase === "denied" && (
            <button
              type="button"
              disabled={isBusy}
              className={styles.primaryBtn}
              onClick={startCamera}
            >
              <RefreshCwIcon />
              <span>Tentar novamente</span>
            </button>
          )}

          {phase === "error" && (
            <button
              type="button"
              disabled={isBusy}
              className={styles.primaryBtn}
              onClick={handleResumeScanning}
            >
              <RefreshCwIcon />
              <span>Escanear novamente</span>
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
