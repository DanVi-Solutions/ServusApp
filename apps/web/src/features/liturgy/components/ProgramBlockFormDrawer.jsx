"use client";

import { useId, useRef, useState } from "react";
import { AlertCircleIcon } from "@/components/ui/icons";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import {
  createProgramBlock,
  updateProgramBlock,
} from "../services/liturgyService";
import { joinDuration, splitDuration } from "../utils/programFormat";
import { LiturgyDrawerFrame } from "./LiturgyDrawerFrame";
import styles from "./LiturgyDrawer.module.css";

const MIN_SECONDS = 30;
const MAX_SECONDS = 4 * 60 * 60;

export function ProgramBlockFormDrawer({
  programId,
  block = null,
  onSaved,
  onClose,
}) {
  const isEditing = Boolean(block);
  const dialogRef = useRef(null);
  const titleRef = useRef(null);
  const titleId = useId();
  const minutesId = useId();
  const secondsId = useId();
  const responsibleId = useId();
  const notesId = useId();
  const initialDuration = splitDuration(block?.durationSeconds ?? 600);

  const [title, setTitle] = useState(block?.title ?? "");
  const [minutes, setMinutes] = useState(String(initialDuration.minutes));
  const [seconds, setSeconds] = useState(
    String(initialDuration.seconds).padStart(2, "0"),
  );
  const [responsible, setResponsible] = useState(block?.responsible ?? "");
  const [notes, setNotes] = useState(block?.notes ?? "");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const durationSeconds = joinDuration(minutes, seconds);
  const durationError =
    durationSeconds < MIN_SECONDS
      ? "A duração mínima é de 30 segundos."
      : durationSeconds > MAX_SECONDS
        ? "A duração máxima é de 4 horas."
        : "";
  const isValid = title.trim().length > 0 && !durationError;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSaving || !isValid) return;

    setIsSaving(true);
    setError("");
    const payload = {
      title: title.trim(),
      durationSeconds,
      responsible: responsible.trim() || null,
      notes: notes.trim() || null,
    };
    const result = isEditing
      ? await updateProgramBlock(programId, block.id, payload)
      : await createProgramBlock(programId, payload);

    if (!result.ok || !result.data) {
      setIsSaving(false);
      setError(result.error || "Não foi possível salvar o bloco.");
      return;
    }

    onSaved?.(result.data);
    await closeDrawerAfterSave(dialogRef.current, {
      label: isEditing ? "Bloco atualizado" : "Bloco criado",
    });
    setIsSaving(false);
  };

  return (
    <LiturgyDrawerFrame
      dialogRef={dialogRef}
      title={isEditing ? "Editar bloco" : "Criar bloco"}
      isBusy={isSaving}
      submitLabel={isEditing ? "Salvar bloco" : "Criar bloco"}
      submitDisabled={!isValid}
      initialFocusRef={titleRef}
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      <div className={styles.fieldGroup}>
        <div className={styles.fieldLabelRow}>
          <label htmlFor={titleId} className={styles.fieldLabel}>
            Nome do bloco
          </label>
          <span className={styles.requiredTag}>Obrigatório</span>
        </div>
        <input
          ref={titleRef}
          id={titleId}
          type="text"
          value={title}
          maxLength={120}
          placeholder="Ex.: Louvor, Palavra, Avisos"
          className={styles.input}
          onChange={(event) => setTitle(event.currentTarget.value)}
        />
      </div>

      <fieldset className={styles.fieldGroup}>
        <legend className={styles.fieldLabel}>Duração</legend>
        <div className={styles.durationInputs}>
          <label htmlFor={minutesId} className="visually-hidden">
            Minutos
          </label>
          <input
            id={minutesId}
            type="number"
            inputMode="numeric"
            min="0"
            max="240"
            value={minutes}
            aria-invalid={durationError ? "true" : "false"}
            className={`${styles.input} ${durationError ? styles.inputError : ""}`}
            onChange={(event) => setMinutes(event.currentTarget.value)}
          />
          <span className={styles.durationSeparator} aria-hidden="true">
            :
          </span>
          <label htmlFor={secondsId} className="visually-hidden">
            Segundos
          </label>
          <input
            id={secondsId}
            type="number"
            inputMode="numeric"
            min="0"
            max="59"
            step="5"
            value={seconds}
            aria-invalid={durationError ? "true" : "false"}
            className={`${styles.input} ${durationError ? styles.inputError : ""}`}
            onChange={(event) => setSeconds(event.currentTarget.value)}
          />
        </div>
        <p className={styles.fieldHint}>
          {durationError || "Minutos : segundos"}
        </p>
      </fieldset>

      <div className={styles.fieldGroup}>
        <div className={styles.fieldLabelRow}>
          <label htmlFor={responsibleId} className={styles.fieldLabel}>
            Responsável
          </label>
          <span className={styles.optionalTag}>Opcional</span>
        </div>
        <input
          id={responsibleId}
          type="text"
          value={responsible}
          maxLength={80}
          placeholder="Ex.: Ministério de Louvor"
          className={styles.input}
          onChange={(event) => setResponsible(event.currentTarget.value)}
        />
      </div>

      <div className={styles.fieldGroup}>
        <div className={styles.fieldLabelRow}>
          <label htmlFor={notesId} className={styles.fieldLabel}>
            Observações
          </label>
          <span className={styles.optionalTag}>Opcional</span>
        </div>
        <textarea
          id={notesId}
          rows={3}
          value={notes}
          maxLength={255}
          placeholder="Visível só para a equipe, não aparece na tela de retorno."
          className={styles.textarea}
          onChange={(event) => setNotes(event.currentTarget.value)}
        />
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
