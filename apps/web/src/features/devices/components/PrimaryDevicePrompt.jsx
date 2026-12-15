"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AlertCircleIcon, SmartphoneIcon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/ToastProvider";
import {
  claimPrimaryDevice,
  deviceDisplayName,
  getCurrentDevice,
} from "@/features/devices/services/devicesService";
import { isMobileDevice } from "@/lib/deviceCamera";
import styles from "./PrimaryDevicePrompt.module.css";

const DISMISSED_STORAGE_KEY = "servus_primary_prompt_dismissed";
const subscribeNoop = () => () => {};
const getServerMobileSnapshot = () => false;

function readDismissedSessionId() {
  try {
    return window.localStorage.getItem(DISMISSED_STORAGE_KEY);
  } catch {
    return null;
  }
}

function rememberDismissed(sessionId) {
  try {
    window.localStorage.setItem(DISMISSED_STORAGE_KEY, sessionId);
  } catch {}
}

export function PrimaryDevicePrompt() {
  const toast = useToast();
  const titleId = useId();
  const dialogRef = useRef(null);
  const isMobile = useSyncExternalStore(
    subscribeNoop,
    isMobileDevice,
    getServerMobileSnapshot,
  );

  const [offer, setOffer] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isMobile) return undefined;
    let active = true;
    getCurrentDevice().then((result) => {
      if (!active || !result.ok || !result.data?.canBecomePrimary) return;
      if (readDismissedSessionId() === result.data.id) return;
      setOffer({
        sessionId: result.data.id,
        primaryName: result.data.primaryUserAgent
          ? deviceDisplayName(
              result.data.primaryUserAgent,
              result.data.primaryDeviceName,
            )
          : null,
      });
    });
    return () => {
      active = false;
    };
  }, [isMobile]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (offer && dialog && !dialog.open) dialog.showModal();
  }, [offer]);

  const handleAccept = async () => {
    if (!offer || isSaving) return;
    setIsSaving(true);
    setError("");

    const result = await claimPrimaryDevice();
    setIsSaving(false);

    if (!result.ok) {
      setError(
        result.error || "Não foi possível tornar este celular o principal.",
      );
      return;
    }

    dialogRef.current?.close("accepted");
    toast.success("Este celular agora é o seu celular principal.");
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      className={styles.dialog}
      onCancel={(event) => {
        if (isSaving) event.preventDefault();
      }}
      onClose={() => {
        if (offer) rememberDismissed(offer.sessionId);
        setOffer(null);
        setError("");
      }}
    >
      {offer && (
        <div className={styles.body}>
          <span className={styles.icon} aria-hidden="true">
            <SmartphoneIcon />
          </span>
          <h2 id={titleId} className={styles.title}>
            Novo celular identificado
          </h2>
          <p className={styles.text}>
            Você entrou no Servus por um celular diferente do seu celular
            principal
            {offer.primaryName ? (
              <>
                {" "}
                (<strong>{offer.primaryName}</strong>)
              </>
            ) : null}
            . Quer que este passe a ser o principal?
          </p>
          <p className={styles.hint}>
            Só o celular principal conecta e desconecta seus dispositivos.
          </p>
          {error && (
            <div className={styles.error} role="alert">
              <AlertCircleIcon />
              <span>{error}</span>
            </div>
          )}
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={isSaving}
              onClick={() => dialogRef.current?.close("dismissed")}
            >
              Agora não
            </button>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={isSaving}
              aria-busy={isSaving}
              onClick={handleAccept}
            >
              {isSaving ? "Salvando..." : "Tornar principal"}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
