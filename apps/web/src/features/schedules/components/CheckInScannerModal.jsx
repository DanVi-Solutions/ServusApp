"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  ArrowRightIcon,
  CloseIcon,
  RefreshCwIcon,
  SmartphoneIcon,
} from "@/components/ui/icons";
import { checkInToSchedule } from "@/features/schedules/services/schedulesService";
import {
  isCameraApiSupported,
  isMobileCheckInDevice,
  isServusCheckInQr,
  queryCameraPermissionState,
} from "@/features/schedules/utils/deviceCamera";
import { generateQrMatrix } from "@/features/schedules/utils/qrCode";
import styles from "./CheckInScannerModal.module.css";

const SCAN_INTERVAL_MS = 180;
const MAX_SCAN_DIMENSION = 720;
const ILLUSTRATION_QR_TEXT = "SERVUS";

function qrPathOf(matrix) {
  return matrix.modules
    .flatMap((row, y) =>
      row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : "")),
    )
    .join("");
}

async function createQrDetector() {
  if (typeof window.BarcodeDetector?.getSupportedFormats !== "function") {
    return null;
  }
  const formats = await window.BarcodeDetector.getSupportedFormats().catch(
    () => [],
  );
  return formats.includes("qr_code")
    ? new window.BarcodeDetector({ formats: ["qr_code"] })
    : null;
}

async function loadJsQr() {
  const mod = await import("jsqr");
  return mod.default || mod;
}

function ScannerIllustration() {
  const matrix = useMemo(() => generateQrMatrix(ILLUSTRATION_QR_TEXT), []);
  const path = useMemo(() => qrPathOf(matrix), [matrix]);

  return (
    <div className={styles.scanStage} aria-hidden="true">
      <svg
        viewBox={`0 0 ${matrix.size} ${matrix.size}`}
        className={styles.scanStageQr}
        shapeRendering="crispEdges"
      >
        <path d={path} fill="currentColor" />
      </svg>
      <span className={`${styles.scanCorner} ${styles.scanCornerTopStart}`} />
      <span className={`${styles.scanCorner} ${styles.scanCornerTopEnd}`} />
      <span
        className={`${styles.scanCorner} ${styles.scanCornerBottomStart}`}
      />
      <span className={`${styles.scanCorner} ${styles.scanCornerBottomEnd}`} />
      <span className={styles.scanLine} />
    </div>
  );
}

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
      for (const track of stream.getTracks()) track.stop();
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
    detectorRef.current = await createQrDetector();
    if (!detectorRef.current) jsQrRef.current = await loadJsQr();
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
        return found ? found.trim() : "";
      } catch {
        detectorRef.current = null;
      }
    }

    jsQrRef.current ??= await loadJsQr();

    const scale = Math.min(
      1,
      MAX_SCAN_DIMENSION / Math.max(video.videoWidth, video.videoHeight),
    );
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));

    canvasRef.current ??= document.createElement("canvas");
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

  const handleDetectedCode = useCallback(
    async (rawCode) => {
      const target = attendanceRef.current;
      if (!target || isSubmittingRef.current) return false;

      if (!isServusCheckInQr(rawCode)) {
        setScanWarning(
          "Esse não é o QR Code do check-in. Procure o cartaz do Servus na igreja.",
        );
        return false;
      }

      isScanningActiveRef.current = false;
      isSubmittingRef.current = true;
      setScanWarning("");
      setErrorMsg("");
      setPhase("submitting");
      navigator.vibrate?.(80);

      const res = await checkInToSchedule(target.assignmentId, rawCode);
      isSubmittingRef.current = false;

      if (!attendanceRef.current) {
        stopCamera();
        return true;
      }

      if (!res.ok) {
        setPhase("error");
        setErrorMsg(
          res.error || "Não foi possível validar o check-in com este QR Code.",
        );
        return true;
      }

      stopCamera();
      dialogRef.current?.close("confirmed");
      await onSuccess?.(target);
      return true;
    },
    [onSuccess, stopCamera],
  );

  const startScanLoop = useCallback(() => {
    isScanningActiveRef.current = true;

    const tick = async () => {
      if (!isScanningActiveRef.current) return;

      const detected = await decodeCurrentFrame().catch(() => "");
      if (detected && isScanningActiveRef.current) {
        if (await handleDetectedCode(detected)) return;
      }

      if (isScanningActiveRef.current) {
        scanTimerRef.current = window.setTimeout(tick, SCAN_INTERVAL_MS);
      }
    };

    scanTimerRef.current = window.setTimeout(tick, SCAN_INTERVAL_MS);
  }, [decodeCurrentFrame, handleDetectedCode]);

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
      stream = await navigator.mediaDevices
        .getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        })
        .catch((err) => {
          if (err?.name !== "OverconstrainedError") throw err;
          return navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        });
    } catch (err) {
      const name = err?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setPhase("denied");
        return;
      }
      setPhase("error");
      setErrorMsg(
        name === "NotFoundError" || name === "DevicesNotFoundError"
          ? "Nenhuma câmera foi encontrada neste aparelho."
          : "Não foi possível abrir a câmera. Feche outros apps que estejam usando a câmera e tente de novo.",
      );
      return;
    }

    const video = videoRef.current;
    if (!attendanceRef.current || !video) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }

    streamRef.current = stream;
    video.srcObject = stream;
    await video.play().catch(() => {});

    setPhase("scanning");
    startScanLoop();
  }, [ensureDecoder, startScanLoop, stopCamera]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!attendance) {
      stopCamera();
      isSubmittingRef.current = false;
      if (dialog?.open) dialog.close("reset");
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
      stopCamera();
    };
  }, [attendance, stopCamera]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && streamRef.current) {
        stopCamera();
        if (attendanceRef.current) setPhase("intro");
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

  const showIntro = phase === "idle" || phase === "intro";
  const showViewport =
    phase === "starting" || phase === "scanning" || phase === "submitting";
  const isBlocking = phase === "desktop-blocked" || phase === "unsupported";

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      className={styles.dialog}
      onCancel={(event) => {
        if (phase === "submitting") event.preventDefault();
      }}
      onClose={handleClose}
    >
      <div className={styles.container}>
        <div className={styles.header}>
          <div className={styles.headerText}>
            <h2 id={titleId} className={styles.title}>
              Fazer check-in
            </h2>
            {attendance && (
              <p className={styles.subtitle}>
                {attendance.title} · {attendance.time}
              </p>
            )}
          </div>

          <button
            type="button"
            aria-label="Fechar"
            disabled={phase === "submitting"}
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
              <h3 className={styles.introTitle}>Prepare a câmera</h3>
              <p className={styles.introText}>
                Aponte o celular para o QR Code da igreja.
              </p>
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
                <p className={styles.stateText}>
                  O check-in é feito lendo o QR Code da igreja com a câmera do
                  celular.
                </p>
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
                  Abra o Servus em um navegador atualizado no celular para fazer
                  o check-in.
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
            <p className={styles.scanHint}>Aponte para o QR Code da igreja.</p>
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
              onClick={handleResumeScanning}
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
