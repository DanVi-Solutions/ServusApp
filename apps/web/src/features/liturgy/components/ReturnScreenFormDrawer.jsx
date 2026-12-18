"use client";

import { useId, useRef, useState } from "react";
import { AlertCircleIcon } from "@/components/ui/icons";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import {
  createReturnScreen,
  renameReturnScreen,
} from "../services/liturgyService";
import { LiturgyDrawerFrame } from "./LiturgyDrawerFrame";
import styles from "./LiturgyDrawer.module.css";

export function ReturnScreenFormDrawer({ screen = null, onSaved, onClose }) {
  const isEditing = Boolean(screen);
  const dialogRef = useRef(null);
  const nameRef = useRef(null);
  const nameId = useId();
  const hintId = useId();

  const [name, setName] = useState(screen?.name ?? "");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const trimmed = name.trim();
  const isUnchanged = isEditing && trimmed === screen.name;
  const isValid = trimmed.length >= 2 && trimmed.length <= 60;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSaving || !isValid || isUnchanged) return;

    setIsSaving(true);
    setError("");
    const result = isEditing
      ? await renameReturnScreen(screen.id, trimmed)
      : await createReturnScreen(trimmed);

    if (!result.ok) {
      setIsSaving(false);
      setError(result.error || "Não foi possível salvar a tela de retorno.");
      nameRef.current?.focus();
      return;
    }

    onSaved?.(result.data);
    await closeDrawerAfterSave(dialogRef.current, {
      label: isEditing ? "Tela renomeada" : "Tela criada",
    });
    setIsSaving(false);
  };

  return (
    <LiturgyDrawerFrame
      dialogRef={dialogRef}
      title={isEditing ? "Renomear tela de retorno" : "Nova tela de retorno"}
      isBusy={isSaving}
      submitLabel={isEditing ? "Salvar nome" : "Criar tela"}
      submitDisabled={!isValid || isUnchanged}
      initialFocusRef={nameRef}
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      <div className={styles.fieldGroup}>
        <div className={styles.fieldLabelRow}>
          <label htmlFor={nameId} className={styles.fieldLabel}>
            Nome da tela
          </label>
          <span className={styles.requiredTag}>Obrigatório</span>
        </div>
        <input
          ref={nameRef}
          id={nameId}
          type="text"
          value={name}
          maxLength={60}
          placeholder="Ex.: Retorno Templo"
          aria-describedby={isEditing ? hintId : undefined}
          aria-invalid={error ? "true" : "false"}
          className={`${styles.input} ${error ? styles.inputError : ""}`}
          onChange={(event) => {
            setName(event.currentTarget.value);
            setError("");
          }}
        />
        {isEditing && (
          <p id={hintId} className={styles.fieldHint}>
            O link da tela de retorno continua o mesmo.
          </p>
        )}
      </div>

      {error && (
        <div className={styles.formBannerError} role="alert">
          <AlertCircleIcon />
          <span>{error}</span>
        </div>
      )}
    </LiturgyDrawerFrame>
  );
}
