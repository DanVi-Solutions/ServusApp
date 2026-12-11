"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowRightIcon, RefreshCwIcon } from "@/components/ui/icons";
import {
  QR_LOGIN_STATUS,
  pollQrLogin,
  startQrLogin,
} from "@/features/auth/services/authService";
import { generateQrMatrix } from "@/lib/qrCode";
import styles from "./QrLoginPanel.module.css";

const POLL_INTERVAL_MS = 2000;
const QR_QUIET_MODULES = 2;

function qrPathOf(matrix) {
  return matrix.modules
    .flatMap((row, y) =>
      row.map((isDark, x) =>
        isDark
          ? `M${x + QR_QUIET_MODULES} ${y + QR_QUIET_MODULES}h1v1h-1z`
          : "",
      ),
    )
    .join("");
}

export function QrLoginPanel({ onAuthenticated, onBack }) {
  const titleId = useId();
  const onAuthenticatedRef = useRef(onAuthenticated);

  const [attempt, setAttempt] = useState(0);
  const [request, setRequest] = useState(null);
  const [phase, setPhase] = useState("loading");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    onAuthenticatedRef.current = onAuthenticated;
  }, [onAuthenticated]);

  useEffect(() => {
    let active = true;
    startQrLogin().then((result) => {
      if (!active) return;
      if (!result.ok || !result.data?.qrCode) {
        setErrorMessage(
          result.error || "Não foi possível gerar o QR Code. Tente de novo.",
        );
        setPhase("error");
        return;
      }
      setRequest(result.data);
      setPhase("showing");
    });
    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    if (!request) return undefined;

    let active = true;
    let isPolling = false;
    let pollTimer = null;

    const finish = (nextPhase, message = "") => {
      active = false;
      window.clearTimeout(pollTimer);
      setErrorMessage(message);
      setPhase(nextPhase);
    };

    const poll = async () => {
      pollTimer = null;
      if (!active || isPolling || document.hidden) return;

      isPolling = true;
      const result = await pollQrLogin(request.pollToken);
      isPolling = false;
      if (!active) return;

      const status = result.ok ? result.data?.status : null;
      if (status === QR_LOGIN_STATUS.APPROVED) {
        finish("approved");
        onAuthenticatedRef.current(result.data.session.credential);
        return;
      }
      if (status === QR_LOGIN_STATUS.EXPIRED) {
        finish("expired");
        return;
      }
      if (!result.ok && result.status !== 0) {
        finish(
          "error",
          result.error || "Não foi possível entrar com o QR Code.",
        );
        return;
      }
      pollTimer = window.setTimeout(poll, POLL_INTERVAL_MS);
    };

    const handleVisibilityChange = () => {
      if (!document.hidden && active && pollTimer === null) poll();
    };

    const msUntilExpiry = new Date(request.expiresAt).getTime() - Date.now();
    const expiryTimer = window.setTimeout(
      () => finish("expired"),
      Math.max(0, msUntilExpiry),
    );
    pollTimer = window.setTimeout(poll, POLL_INTERVAL_MS);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;
      window.clearTimeout(pollTimer);
      window.clearTimeout(expiryTimer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [request]);

  const handleRegenerate = () => {
    setRequest(null);
    setErrorMessage("");
    setPhase("loading");
    setAttempt((current) => current + 1);
  };

  const qr = useMemo(() => {
    if (!request?.qrCode) return null;
    const matrix = generateQrMatrix(request.qrCode);
    return {
      size: matrix.size + QR_QUIET_MODULES * 2,
      path: qrPathOf(matrix),
    };
  }, [request]);

  const isStale = phase === "expired" || phase === "error";

  return (
    <section className={styles.panel} aria-labelledby={titleId}>
      <header>
        <h1 id={titleId} className={styles.title}>
          Entrar com QR Code
        </h1>
        <p className={styles.subtitle}>
          Utilize o seu aparelho móvel para se conectar de forma rápida.
        </p>
      </header>

      <div className={styles.qrBox}>
        {qr ? (
          <svg
            role="img"
            aria-label="QR Code de login"
            viewBox={`0 0 ${qr.size} ${qr.size}`}
            shapeRendering="crispEdges"
            className={`${styles.qrSvg} ${isStale ? styles.qrStale : ""}`}
          >
            <rect width={qr.size} height={qr.size} fill="#ffffff" />
            <path d={qr.path} fill="#08080b" />
          </svg>
        ) : (
          <div
            className={`${styles.qrSkeleton} ${isStale ? styles.qrStale : ""}`}
            role="status"
            aria-label="Gerando QR Code"
          />
        )}

        {isStale && (
          <div className={styles.qrOverlay}>
            <p className={styles.qrOverlayText} role="alert">
              {phase === "expired" ? "O QR Code expirou." : errorMessage}
            </p>
            <button
              type="button"
              className={styles.regenerateButton}
              onClick={handleRegenerate}
            >
              <RefreshCwIcon />
              <span>Gerar outro</span>
            </button>
          </div>
        )}

        {phase === "approved" && (
          <div className={styles.qrOverlay} role="status">
            <p className={styles.qrOverlayText}>Entrando...</p>
          </div>
        )}
      </div>

      <ol className={styles.steps}>
        <li>Abra o Servus no seu celular principal.</li>
        <li>
          Toque na sua foto e em <strong>Meus dispositivos</strong>.
        </li>
        <li>
          Toque em <strong>Ler QR Code</strong> e aponte para esta tela.
        </li>
      </ol>

      <button type="button" className={styles.backButton} onClick={onBack}>
        <span>Entrar com código de credencial</span>
        <ArrowRightIcon />
      </button>
    </section>
  );
}
