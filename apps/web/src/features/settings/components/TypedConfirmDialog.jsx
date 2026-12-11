"use client";

import { useId, useState } from "react";
import { AlertCircleIcon, AlertTriangleIcon } from "@/components/ui/icons";
import styles from "./SettingsView.module.css";

const normalizePhrase = (value) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();

export function TypedConfirmDialog({
  dialogRef,
  inputRef,
  title,
  description,
  phrase,
  icon,
  confirmLabel,
  busyLabel,
  isBusy,
  error,
  onConfirm,
  onClearError,
}) {
  const titleId = useId();
  const inputId = useId();
  const errorId = useId();
  const [typed, setTyped] = useState("");
  const [mismatchError, setMismatchError] = useState("");
  const visibleError = mismatchError || error;

  const handleSubmit = (event) => {
    event.preventDefault();
    if (isBusy) return;

    if (normalizePhrase(typed) !== normalizePhrase(phrase)) {
      setMismatchError(`Digite ${phrase} para confirmar.`);
      inputRef.current?.focus();
      return;
    }

    onConfirm();
  };

  const handleClose = () => {
    setTyped("");
    setMismatchError("");
    onClearError();
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      className={styles.confirmDialog}
      onCancel={(event) => {
        if (isBusy) event.preventDefault();
      }}
      onClose={handleClose}
    >
      <form className={styles.modalForm} noValidate onSubmit={handleSubmit}>
        <div className={styles.modalHeader}>
          <span className={styles.modalWarningBadge} aria-hidden="true">
            <AlertTriangleIcon />
          </span>
          <div>
            <h2 id={titleId} className={styles.modalTitle}>
              {title}
            </h2>
            <p className={styles.modalSubtitle}>{description}</p>
          </div>
        </div>

        <div className={styles.fieldGroup}>
          <label htmlFor={inputId} className={styles.fieldLabel}>
            Digite <strong>{phrase}</strong> para confirmar
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            value={typed}
            placeholder={phrase}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={visibleError ? "true" : "false"}
            aria-describedby={visibleError ? errorId : undefined}
            className={`${styles.input} ${visibleError ? styles.inputError : ""}`}
            onChange={(event) => {
              setTyped(event.currentTarget.value);
              setMismatchError("");
              if (error) onClearError();
            }}
          />
          {visibleError && (
            <div id={errorId} className={styles.errorMsg}>
              <AlertCircleIcon className={styles.errorIcon} />
              <span>{visibleError}</span>
            </div>
          )}
        </div>

        <div className={styles.modalActions}>
          <button
            type="button"
            disabled={isBusy}
            className={styles.secondaryButton}
            onClick={() => dialogRef.current?.close("cancel")}
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isBusy}
            aria-busy={isBusy}
            className={styles.modalDangerButton}
          >
            {icon}
            <span>{isBusy ? busyLabel : confirmLabel}</span>
          </button>
        </div>
      </form>
    </dialog>
  );
}
