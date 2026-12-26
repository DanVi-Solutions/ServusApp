"use client";

import { ActionDialog } from "@/components/ui/ActionDialog";
import { SaveButton, saveFooterClassName } from "@/components/ui/SaveButton";
import { useEffect, useId, useRef, useState } from "react";
import { usePrivateWorkspace } from "@/components/layout/PrivateWorkspaceContext";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CalendarXIcon,
  ChurchIcon,
  CloseIcon,
} from "@/components/ui/icons";
import {
  getAvailableCredentials,
  replaceDeclinedAssignment,
} from "@/features/schedules/services/schedulesService";
import {
  clearRightDrawerAttrs,
  closeAnimatedRightDrawer,
  openRightDrawer,
  setupRightDrawerOutsideCollapse,
  shouldIgnoreRightDrawerClose,
} from "@/lib/rightDrawer";
import { computeInitials } from "@/lib/roles";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import { worshipServiceLabel } from "@/lib/worshipServices";
import actionStyles from "@/components/ui/ActionDialog.module.css";
import formStyles from "@/components/ui/FormDrawer.module.css";
import { MemberOptionCard } from "./MemberOptionCard";
import styles from "./MonthlyScheduleView.module.css";

const isUnavailable = (candidate) => !candidate.available;

const attentionReasons = (candidate) => [
  ...(isUnavailable(candidate)
    ? [
        candidate.isUnavailable
          ? "registrou ausência neste horário"
          : "não marcou disponibilidade neste dia e período",
      ]
    : []),
  ...(candidate.worshipConflict
    ? [
        `vai deixar de ir ao próprio culto (domingo, ${worshipServiceLabel(candidate.worshipService)})`,
      ]
    : []),
];

export function ReplaceDeclinedDrawer({ event, person, onClose }) {
  const { notifySchedulesChanged } = usePrivateWorkspace();
  const toast = useToast();

  const titleId = useId();
  const dialogRef = useRef(null);
  const warningDialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const isCleaningUpRef = useRef(false);

  const [candidates, setCandidates] = useState(null);
  const [chosenId, setChosenId] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    isCleaningUpRef.current = false;
    openRightDrawer(dialog);
    const rafId = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      isCleaningUpRef.current = true;
      clearRightDrawerAttrs(dialog);
      dialog.removeAttribute("data-closing");
      if (dialog.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    return setupRightDrawerOutsideCollapse(dialogRef.current, {
      canCollapse: () => !isSaving,
    });
  }, [isSaving]);

  useEffect(() => {
    let active = true;
    getAvailableCredentials(event.id).then((res) => {
      if (!active) return;
      if (!res.ok || !Array.isArray(res.data)) {
        setCandidates([]);
        setFormError(res.error || "Não foi possível carregar as pessoas.");
        return;
      }
      setCandidates(res.data);
    });
    return () => {
      active = false;
    };
  }, [event.id]);

  const handleDialogClose = () => {
    const dialog = dialogRef.current;
    if (
      !dialog ||
      isCleaningUpRef.current ||
      shouldIgnoreRightDrawerClose(dialog)
    ) {
      return;
    }
    dialog.returnValue = "";
    onClose?.();
  };

  const closeDrawer = () => closeAnimatedRightDrawer(dialogRef.current);
  const chosen = candidates?.find(
    (candidate) => candidate.credential.id === chosenId,
  );
  const chosenReasons = chosen ? attentionReasons(chosen) : [];

  const replace = async () => {
    if (!chosen || isSaving) return;
    setIsSaving(true);
    setFormError("");
    const res = await replaceDeclinedAssignment(
      event.id,
      person.memberId,
      chosen.credential.id,
    );
    setIsSaving(false);

    if (!res.ok) {
      setFormError(res.error || "Não foi possível fazer a substituição.");
      return;
    }

    notifySchedulesChanged();
    await closeDrawerAfterSave(dialogRef.current, {
      label: "Substituição feita",
    });
    toast.success(
      `${chosen.credential.name} assumiu o lugar de ${person.name}.`,
    );
  };

  const handleSubmit = () => {
    if (!chosen) return;
    if (chosenReasons.length > 0) {
      warningDialogRef.current?.showModal();
      return;
    }
    replace();
  };

  return (
    <dialog
      ref={dialogRef}
      data-side-drawer="right"
      aria-labelledby={titleId}
      className={styles.scheduleDrawer}
      onCancel={(cancelEvent) => {
        if (cancelEvent.cancelable) {
          cancelEvent.preventDefault();
          if (!isSaving) closeDrawer();
        }
      }}
      onClose={handleDialogClose}
    >
      <div className={styles.scheduleDrawerHeader}>
        <div>
          <h2 id={titleId} className={styles.scheduleDrawerTitle}>
            Substituir {person.name}
          </h2>
        </div>

        <button
          ref={closeBtnRef}
          type="button"
          aria-label="Fechar substituição"
          disabled={isSaving}
          className={styles.drawerCloseButton}
          onClick={closeDrawer}
        >
          <CloseIcon />
        </button>
      </div>

      <div className={styles.scheduleDrawerForm}>
        <div className={styles.scheduleDrawerBody}>
          <p className={styles.replaceIntro}>
            <strong>{person.name}</strong> avisou que não vai participar de{" "}
            <strong>
              {event.title} ({event.fullDateLabel}, {event.time})
            </strong>
            . Escolha quem assume a vaga: a pessoa é avisada e precisa confirmar
            presença.
          </p>

          <fieldset className={styles.memberFieldset}>
            <legend className="visually-hidden">Nova pessoa</legend>
            {candidates === null ? (
              <p className={styles.recurringEmptyNote}>Carregando pessoas...</p>
            ) : candidates.length === 0 ? (
              <p className={styles.recurringEmptyNote}>
                Não há outras pessoas do ministério para colocar nesta escala.
              </p>
            ) : (
              <div className={styles.memberSelectorGrid}>
                {candidates.map((candidate) => (
                  <MemberOptionCard
                    key={candidate.credential.id}
                    type="radio"
                    name="replacement"
                    value={candidate.credential.id}
                    initials={computeInitials(candidate.credential.name)}
                    displayName={candidate.credential.name}
                    handle={
                      candidate.credential.username
                        ? `@${candidate.credential.username}`
                        : ""
                    }
                    availability={candidate}
                    checked={chosenId === candidate.credential.id}
                    onChange={() => setChosenId(candidate.credential.id)}
                  />
                ))}
              </div>
            )}
          </fieldset>

          {formError && (
            <div className={styles.formBannerError} role="alert">
              <AlertCircleIcon className={styles.fieldErrorIcon} />
              <span>{formError}</span>
            </div>
          )}
        </div>

        <div className={`${formStyles.footer} ${saveFooterClassName}`}>
          <button
            type="button"
            disabled={isSaving}
            className={actionStyles.cancelButton}
            onClick={closeDrawer}
          >
            Cancelar
          </button>
          <SaveButton
            type="button"
            isSaving={isSaving}
            disabled={isSaving || !chosen}
            className={actionStyles.confirmButton}
            onClick={handleSubmit}
          >
            <span>Colocar no lugar</span>
          </SaveButton>
        </div>
      </div>

      <ActionDialog
        dialogRef={warningDialogRef}
        tone="warning"
        icon={<AlertTriangleIcon />}
        title="Confirmar substituição?"
        subject="Vale conversar com a pessoa antes"
        facts={
          chosen
            ? [
                {
                  icon: isUnavailable(chosen) ? (
                    <CalendarXIcon />
                  ) : (
                    <ChurchIcon />
                  ),
                  text: (
                    <>
                      <strong>{chosen.credential.name}</strong>{" "}
                      {chosenReasons.join(" e ")}
                    </>
                  ),
                },
              ]
            : []
        }
        cancelLabel="Escolher outra pessoa"
        confirmLabel="Colocar mesmo assim"
        onConfirm={(event) => {
          event.preventDefault();
          warningDialogRef.current?.close();
          replace();
        }}
      />
    </dialog>
  );
}
