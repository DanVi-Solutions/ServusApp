"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { usePrivateWorkspace } from "@/components/layout/PrivateWorkspaceContext";
import { SaveButton, saveFooterClassName } from "@/components/ui/SaveButton";
import { useToast } from "@/components/ui/ToastProvider";
import { AlertCircleIcon, CloseIcon } from "@/components/ui/icons";
import actionStyles from "@/components/ui/ActionDialog.module.css";
import formStyles from "@/components/ui/FormDrawer.module.css";
import {
  buildUnavailabilityRangeIso,
  createUnavailability,
  updateUnavailability,
} from "@/features/availability/services/availabilityService";
import {
  compareIsoDates,
  countInclusiveDays,
  formatDurationDaysPtBr,
  formatIntervalDurationPtBr,
} from "@/features/availability/utils/calendarDates";
import {
  getTodayIsoInZone,
  normalizeWallTime,
} from "@/features/schedules/utils/scheduleDates";
import {
  clearRightDrawerAttrs,
  closeAnimatedRightDrawer,
  openRightDrawer,
  setupRightDrawerOutsideCollapse,
  shouldIgnoreRightDrawerClose,
} from "@/lib/rightDrawer";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import styles from "./UnavailabilityFormDrawer.module.css";

function initialFormOf(unavailability) {
  if (!unavailability) {
    return {
      startDate: "",
      endDate: "",
      startTime: "",
      endTime: "",
      reason: "",
    };
  }
  return {
    startDate: unavailability.startDate,
    endDate: unavailability.endDate,
    startTime: unavailability.isFullDay ? "" : unavailability.startTime,
    endTime: unavailability.isFullDay ? "" : unavailability.endTime,
    reason: unavailability.reason || "",
  };
}

function validateForm(form, { todayIso, nowMs, existing, editingId }) {
  if (!form.startDate) {
    return { field: "startDate", message: "Informe a data inicial." };
  }
  if (!form.endDate) {
    return { field: "endDate", message: "Informe a data final." };
  }
  if (compareIsoDates(form.endDate, form.startDate) < 0) {
    return {
      field: "endDate",
      message: "A data final não pode ser antes da data inicial.",
    };
  }
  if (compareIsoDates(form.endDate, todayIso) < 0) {
    return { field: "endDate", message: "Essa data já passou." };
  }

  const hasStartTime = Boolean(form.startTime);
  const hasEndTime = Boolean(form.endTime);
  if (hasStartTime !== hasEndTime) {
    return {
      field: hasStartTime ? "endTime" : "startTime",
      message:
        "Preencha os dois horários ou deixe os dois em branco para o dia inteiro.",
    };
  }

  const startTime = normalizeWallTime(form.startTime);
  const endTime = normalizeWallTime(form.endTime);
  if (hasStartTime && (!startTime || !endTime)) {
    return { field: "startTime", message: "Informe horários válidos." };
  }

  const range = buildUnavailabilityRangeIso(
    form.startDate,
    form.endDate,
    startTime,
    endTime,
  );
  const startMs = Date.parse(range.startAt);
  const endMs = Date.parse(range.endAt);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return {
      field: "endTime",
      message: "O horário final precisa ser depois do inicial.",
    };
  }
  if (endMs <= nowMs) {
    return { field: "endTime", message: "Esse horário já passou." };
  }

  const isDuplicate = existing.some(
    (item) =>
      item.id !== editingId &&
      Date.parse(item.startAt) === startMs &&
      Date.parse(item.endAt) === endMs,
  );
  if (isDuplicate) {
    return { field: "startDate", message: "Esse bloqueio já existe." };
  }

  return { range };
}

function durationPreviewOf(form) {
  if (
    !form.startDate ||
    !form.endDate ||
    compareIsoDates(form.endDate, form.startDate) < 0
  ) {
    return "";
  }
  const startTime = normalizeWallTime(form.startTime);
  const endTime = normalizeWallTime(form.endTime);
  if (!startTime || !endTime) {
    return formatDurationDaysPtBr(
      countInclusiveDays(form.startDate, form.endDate),
    );
  }
  const { startAt, endAt } = buildUnavailabilityRangeIso(
    form.startDate,
    form.endDate,
    startTime,
    endTime,
  );
  if (Date.parse(endAt) <= Date.parse(startAt)) return "";
  return formatIntervalDurationPtBr({ startAt, endAt, isFullDay: false });
}

function editPatchOf(unavailability, range, reason) {
  const patch = {};
  if (
    Date.parse(unavailability.startAt) !== Date.parse(range.startAt) ||
    Date.parse(unavailability.endAt) !== Date.parse(range.endAt)
  ) {
    patch.startAt = range.startAt;
    patch.endAt = range.endAt;
  }
  if (reason !== (unavailability.reason || "").trim()) {
    patch.reason = reason || null;
  }
  return patch;
}

function submitLabelOf(form, isEditing) {
  if (isEditing) return "Salvar";
  if (form.startTime || form.endTime) return "Bloquear horário";
  const days =
    form.startDate &&
    form.endDate &&
    compareIsoDates(form.endDate, form.startDate) >= 0
      ? countInclusiveDays(form.startDate, form.endDate)
      : 1;
  return days > 1 ? `Bloquear ${days} dias` : "Bloquear dia";
}

export function UnavailabilityFormDrawer({
  unavailability,
  existing = [],
  onSaved,
  onClose,
}) {
  const { notifySchedulesChanged } = usePrivateWorkspace();
  const toast = useToast();
  const isEditing = Boolean(unavailability);

  const drawerTitleId = useId();
  const startDateId = useId();
  const endDateId = useId();
  const startTimeId = useId();
  const endTimeId = useId();
  const timeHintId = useId();
  const reasonId = useId();
  const reasonHintId = useId();
  const errorId = useId();

  const dialogRef = useRef(null);
  const startDateRef = useRef(null);
  const endDateRef = useRef(null);
  const startTimeRef = useRef(null);
  const endTimeRef = useRef(null);
  const isCleaningUpRef = useRef(false);

  const [todayIso] = useState(() => getTodayIsoInZone());
  const [form, setForm] = useState(() => initialFormOf(unavailability));
  const [error, setError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    isCleaningUpRef.current = false;
    openRightDrawer(dialog);
    const rafId = window.requestAnimationFrame(() => {
      startDateRef.current?.focus({ preventScroll: true });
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

  const closeDrawer = () => {
    if (!isSaving) closeAnimatedRightDrawer(dialogRef.current);
  };

  const updateField = (field, value) => {
    setForm((prev) => {
      if (field !== "startDate") return { ...prev, [field]: value };
      const endFollowsStart =
        !prev.endDate ||
        prev.endDate === prev.startDate ||
        (value && compareIsoDates(prev.endDate, value) < 0);
      return {
        ...prev,
        startDate: value,
        endDate: endFollowsStart ? value : prev.endDate,
      };
    });
    if (error) setError(null);
  };

  const clearTimes = () => {
    setForm((prev) => ({ ...prev, startTime: "", endTime: "" }));
    if (error?.field === "startTime" || error?.field === "endTime") {
      setError(null);
    }
  };

  const durationPreview = useMemo(() => durationPreviewOf(form), [form]);
  const hasTimes = Boolean(form.startTime || form.endTime);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSaving) return;

    const outcome = validateForm(form, {
      todayIso,
      nowMs: Date.now(),
      existing,
      editingId: unavailability?.id,
    });
    if (outcome.message) {
      setError(outcome);
      const fieldRefs = {
        startDate: startDateRef,
        endDate: endDateRef,
        startTime: startTimeRef,
        endTime: endTimeRef,
      };
      fieldRefs[outcome.field]?.current?.focus();
      return;
    }

    const reason = form.reason.trim();
    const { range } = outcome;
    const patch = isEditing ? editPatchOf(unavailability, range, reason) : null;
    if (patch && Object.keys(patch).length === 0) {
      closeDrawer();
      return;
    }

    setError(null);
    setIsSaving(true);
    const result = patch
      ? await updateUnavailability(unavailability.id, patch)
      : await createUnavailability({
          startAt: range.startAt,
          endAt: range.endAt,
          reason,
        });

    if (!result.ok || !result.data) {
      setIsSaving(false);
      setError({
        field: "",
        message:
          result.error ||
          (isEditing
            ? "Não foi possível salvar o bloqueio."
            : "Não foi possível bloquear as datas."),
      });
      return;
    }

    notifySchedulesChanged();
    onSaved?.(result.data);
    await closeDrawerAfterSave(dialogRef.current);
    setIsSaving(false);
    toast.success(isEditing ? "Bloqueio atualizado." : "Datas bloqueadas.");
  };

  const errorOn = (field) => error?.field === field;
  const inputClass = (field) =>
    `${styles.input} ${errorOn(field) ? styles.inputError : ""}`;
  const describedBy = (field, extra) =>
    [extra, errorOn(field) ? errorId : ""].filter(Boolean).join(" ") ||
    undefined;

  return (
    <dialog
      ref={dialogRef}
      data-side-drawer="right"
      aria-labelledby={drawerTitleId}
      className={styles.drawer}
      onCancel={(event) => {
        if (event.cancelable) {
          event.preventDefault();
          closeDrawer();
        }
      }}
      onClose={handleDialogClose}
    >
      <div className={formStyles.header}>
        <button
          type="button"
          aria-label="Fechar"
          className={actionStyles.closeButton}
          disabled={isSaving}
          onClick={closeDrawer}
        >
          <CloseIcon />
        </button>

        <h2 id={drawerTitleId} className={actionStyles.title}>
          {isEditing ? "Editar bloqueio" : "Bloquear dias"}
        </h2>
        {durationPreview && (
          <p className={formStyles.windowNote} aria-live="polite">
            {durationPreview}
          </p>
        )}
      </div>

      <form className={styles.drawerForm} noValidate onSubmit={handleSubmit}>
        <div className={styles.drawerBody}>
          <div className={styles.pairRow}>
            <div className={styles.fieldGroup}>
              <div className={styles.fieldLabelRow}>
                <label htmlFor={startDateId} className={styles.fieldLabel}>
                  Data inicial
                </label>
              </div>
              <input
                ref={startDateRef}
                id={startDateId}
                type="date"
                value={form.startDate}
                min={isEditing ? undefined : todayIso}
                required
                disabled={isSaving}
                aria-invalid={errorOn("startDate")}
                aria-describedby={describedBy("startDate")}
                className={inputClass("startDate")}
                onChange={(event) =>
                  updateField("startDate", event.currentTarget.value)
                }
              />
            </div>

            <div className={styles.fieldGroup}>
              <div className={styles.fieldLabelRow}>
                <label htmlFor={endDateId} className={styles.fieldLabel}>
                  Data final
                </label>
              </div>
              <input
                ref={endDateRef}
                id={endDateId}
                type="date"
                value={form.endDate}
                min={form.startDate || (isEditing ? undefined : todayIso)}
                required
                disabled={isSaving}
                aria-invalid={errorOn("endDate")}
                aria-describedby={describedBy("endDate")}
                className={inputClass("endDate")}
                onChange={(event) =>
                  updateField("endDate", event.currentTarget.value)
                }
              />
            </div>
          </div>

          <div className={styles.fieldGroup}>
            <div className={styles.fieldLabelRow}>
              <span className={styles.fieldLabel}>Horário (início – fim)</span>
              <span className={styles.optionalTag}>Opcional</span>
            </div>
            <div className={styles.timeRow}>
              <div className={styles.timePair}>
                <input
                  ref={startTimeRef}
                  id={startTimeId}
                  type="time"
                  value={form.startTime}
                  disabled={isSaving}
                  aria-label="Horário de início"
                  aria-invalid={errorOn("startTime")}
                  aria-describedby={describedBy("startTime", timeHintId)}
                  className={inputClass("startTime")}
                  onChange={(event) =>
                    updateField("startTime", event.currentTarget.value)
                  }
                />
                <input
                  ref={endTimeRef}
                  id={endTimeId}
                  type="time"
                  value={form.endTime}
                  disabled={isSaving}
                  aria-label="Horário de término"
                  aria-invalid={errorOn("endTime")}
                  aria-describedby={describedBy("endTime", timeHintId)}
                  className={inputClass("endTime")}
                  onChange={(event) =>
                    updateField("endTime", event.currentTarget.value)
                  }
                />
              </div>
              {hasTimes && (
                <button
                  type="button"
                  aria-label="Limpar horários"
                  className={styles.clearTimeButton}
                  disabled={isSaving}
                  onClick={clearTimes}
                >
                  <CloseIcon />
                </button>
              )}
            </div>
            <p id={timeHintId} className={styles.hint}>
              {hasTimes
                ? "O bloqueio vale só entre esses horários."
                : "Sem horário, o dia inteiro fica bloqueado."}
            </p>
          </div>

          <div className={styles.fieldGroup}>
            <div className={styles.fieldLabelRow}>
              <label htmlFor={reasonId} className={styles.fieldLabel}>
                Justificativa
              </label>
              <span className={styles.optionalTag}>Opcional</span>
            </div>
            <textarea
              id={reasonId}
              rows={3}
              value={form.reason}
              maxLength={255}
              placeholder="Ex.: Viagem, compromisso familiar..."
              disabled={isSaving}
              aria-describedby={reasonHintId}
              className={styles.textarea}
              onChange={(event) =>
                updateField("reason", event.currentTarget.value)
              }
            />
            <p id={reasonHintId} className={styles.hint}>
              Só você vê. Os líderes veem apenas as datas.
            </p>
          </div>

          {error && (
            <div
              id={errorId}
              className={error.field ? styles.errorMsg : styles.formBannerError}
              role="alert"
            >
              <AlertCircleIcon className={styles.errorIcon} />
              <span>{error.message}</span>
            </div>
          )}
        </div>

        <div className={`${formStyles.footer} ${saveFooterClassName}`}>
          <button
            type="button"
            className={actionStyles.cancelButton}
            disabled={isSaving}
            onClick={closeDrawer}
          >
            Cancelar
          </button>
          <SaveButton
            isSaving={isSaving}
            disabled={isSaving}
            className={actionStyles.confirmButton}
          >
            {submitLabelOf(form, isEditing)}
          </SaveButton>
        </div>
      </form>
    </dialog>
  );
}
