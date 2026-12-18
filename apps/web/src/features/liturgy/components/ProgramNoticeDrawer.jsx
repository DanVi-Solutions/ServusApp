"use client";

import { useId, useRef, useState } from "react";
import { AlertCircleIcon, TrashIcon } from "@/components/ui/icons";
import { closeAnimatedRightDrawer } from "@/lib/rightDrawer";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import {
  clearProgramNotice,
  sendProgramNotice,
} from "../services/liturgyService";
import { LiturgyDrawerFrame } from "./LiturgyDrawerFrame";
import styles from "./LiturgyDrawer.module.css";

const MAX_LENGTH = 160;
const QUICK_NOTICES = [
  "Encerrar em 2 minutos",
  "Finalizar agora",
  "Estender por mais 5 minutos",
  "Chamar o próximo",
];

export function ProgramNoticeDrawer({ program, onSaved, onClose }) {
  const dialogRef = useRef(null);
  const textRef = useRef(null);
  const textId = useId();
  const counterId = useId();
  const currentNotice = program.notice?.text ?? "";

  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const trimmed = text.trim();

  const run = async (request, celebrate = false) => {
    setIsSaving(true);
    setError("");
    const result = await request();
    if (!result.ok || !result.data) {
      setIsSaving(false);
      setError(result.error || "Não foi possível atualizar o aviso.");
      return false;
    }
    onSaved?.(result.data);
    if (celebrate) {
      await closeDrawerAfterSave(dialogRef.current, { label: "", fast: true });
    } else {
      await closeAnimatedRightDrawer(dialogRef.current);
    }
    setIsSaving(false);
    return true;
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (isSaving || !trimmed) return;
    run(() => sendProgramNotice(program.id, trimmed), true);
  };

  return (
    <LiturgyDrawerFrame
      dialogRef={dialogRef}
      title="Aviso na tela de retorno"
      isBusy={isSaving}
      submitLabel={currentNotice ? "Trocar aviso" : "Exibir aviso"}
      submitDisabled={!trimmed}
      initialFocusRef={textRef}
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      {!program.returnScreen && (
        <p className={styles.emptyNote}>
          Esta programação não tem tela de retorno. O aviso aparece assim que
          uma tela for escolhida.
        </p>
      )}

      {currentNotice && (
        <div className={styles.fieldGroup}>
          <span className={styles.fieldLabel}>Aviso exibido agora</span>
          <p className={styles.emptyNote}>{currentNotice}</p>
          <div className={styles.inlineActions}>
            <button
              type="button"
              className={styles.dangerButton}
              disabled={isSaving}
              onClick={() => run(() => clearProgramNotice(program.id))}
            >
              <TrashIcon />
              Remover aviso
            </button>
          </div>
        </div>
      )}

      <div
        className={`${styles.fieldGroup} ${currentNotice ? styles.sectionDivider : ""}`}
      >
        <label htmlFor={textId} className={styles.fieldLabel}>
          {currentNotice ? "Novo aviso" : "Mensagem"}
        </label>
        <textarea
          ref={textRef}
          id={textId}
          rows={3}
          value={text}
          maxLength={MAX_LENGTH}
          placeholder="Ex.: Encerrar em 2 minutos"
          aria-describedby={counterId}
          className={styles.textarea}
          onChange={(event) => setText(event.currentTarget.value)}
        />
        <span id={counterId} className={styles.counter}>
          {text.length}/{MAX_LENGTH}
        </span>
      </div>

      <div className={styles.fieldGroup}>
        <span className={styles.fieldLabel}>Sugestões</span>
        <div className={styles.inlineActions}>
          {QUICK_NOTICES.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className={styles.ghostButton}
              disabled={isSaving}
              onClick={() => {
                setText(suggestion);
                textRef.current?.focus();
              }}
            >
              {suggestion}
            </button>
          ))}
        </div>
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
