"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { SaveButton, saveFooterClassName } from "@/components/ui/SaveButton";
import { useToast } from "@/components/ui/ToastProvider";
import { AlertCircleIcon, CloseIcon } from "@/components/ui/icons";
import actionStyles from "@/components/ui/ActionDialog.module.css";
import formStyles from "@/components/ui/FormDrawer.module.css";
import { lastDayOfMonthIso } from "@/features/agenda/utils/agendaDates";
import {
  buildAgendaExportPayload,
  exportAgendaPng,
} from "@/features/agenda/utils/exportAgendaPng";
import {
  APP_TIME_ZONE,
  getTodayIsoInZone,
} from "@/features/schedules/utils/scheduleDates";
import {
  clearRightDrawerAttrs,
  closeAnimatedRightDrawer,
  openRightDrawer,
  setupRightDrawerOutsideCollapse,
  shouldIgnoreRightDrawerClose,
} from "@/lib/rightDrawer";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import styles from "./AgendaExportDrawer.module.css";

const clampIso = (iso, min, max) => {
  if (min && iso < min) return min;
  if (max && iso > max) return max;
  return iso;
};

function initialRangeOf(todayIso, minDate, maxDate) {
  const start = clampIso(todayIso, minDate, maxDate);
  return {
    from: start,
    until: clampIso(lastDayOfMonthIso(start.slice(0, 7)), start, maxDate),
  };
}

const eventCountLabel = (total) =>
  total === 1 ? "1 evento" : `${total} eventos`;

export function AgendaExportDrawer({ events = [], minDate, maxDate, onClose }) {
  const toast = useToast();
  const titleId = useId();
  const fromId = useId();
  const untilId = useId();
  const ministriesId = useId();
  const ministriesHintId = useId();
  const rangeHintId = useId();
  const dialogRef = useRef(null);
  const fromRef = useRef(null);
  const isCleaningUpRef = useRef(false);

  const [range, setRange] = useState(() =>
    initialRangeOf(getTodayIsoInZone(APP_TIME_ZONE), minDate, maxDate),
  );
  const [includeMinistries, setIncludeMinistries] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState("");

  const isRangeValid = Boolean(
    range.from && range.until && range.from <= range.until,
  );

  const payload = useMemo(
    () =>
      isRangeValid
        ? buildAgendaExportPayload({
            events,
            from: range.from,
            until: range.until,
            includeMinistries,
          })
        : null,
    [events, range, isRangeValid, includeMinistries],
  );
  const total = payload?.total ?? 0;
  const canExport = total > 0 && !isExporting;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    isCleaningUpRef.current = false;
    openRightDrawer(dialog);
    const rafId = window.requestAnimationFrame(() => {
      fromRef.current?.focus({ preventScroll: true });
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
      canCollapse: () => !isExporting,
    });
  }, [isExporting]);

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
    if (!isExporting) closeAnimatedRightDrawer(dialogRef.current);
  };

  const updateFrom = (value) => {
    setRange((prev) => ({
      from: value,
      until:
        !prev.until || prev.until === prev.from || (value && prev.until < value)
          ? value
          : prev.until,
    }));
    setError("");
  };

  const updateUntil = (value) => {
    setRange((prev) => ({ ...prev, until: value }));
    setError("");
  };

  const handleSubmit = async (submitEvent) => {
    submitEvent.preventDefault();
    if (!canExport || !payload) return;

    setIsExporting(true);
    setError("");
    try {
      await exportAgendaPng(payload);
      await closeDrawerAfterSave(dialogRef.current);
      toast.success(`Agenda exportada (${eventCountLabel(total)}).`);
    } catch (exportError) {
      setError(
        exportError?.message || "Não foi possível exportar a imagem da agenda.",
      );
    } finally {
      setIsExporting(false);
    }
  };

  const rangeHint = !isRangeValid
    ? "A data final não pode ser antes da data inicial."
    : total === 0
      ? "Nenhum evento publicado nesse período."
      : total === 1
        ? "1 evento publicado entra na imagem."
        : `${total} eventos publicados entram na imagem.`;

  return (
    <dialog
      ref={dialogRef}
      data-side-drawer="right"
      aria-labelledby={titleId}
      className={styles.drawer}
      onCancel={(cancelEvent) => {
        if (cancelEvent.cancelable) {
          cancelEvent.preventDefault();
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
          disabled={isExporting}
          onClick={closeDrawer}
        >
          <CloseIcon />
        </button>

        <h2 id={titleId} className={actionStyles.title}>
          Exportar agenda
        </h2>
        {payload && (
          <p className={formStyles.windowNote} aria-hidden="true">
            {payload.periodLabel}
          </p>
        )}
      </div>

      <form className={styles.drawerForm} noValidate onSubmit={handleSubmit}>
        <div className={styles.drawerBody}>
          <div className={styles.fieldGroup}>
            <div className={styles.pairRow}>
              <div className={styles.fieldGroup}>
                <label htmlFor={fromId} className={styles.fieldLabel}>
                  Data inicial
                </label>
                <input
                  ref={fromRef}
                  id={fromId}
                  type="date"
                  value={range.from}
                  min={minDate}
                  max={maxDate}
                  required
                  disabled={isExporting}
                  aria-describedby={rangeHintId}
                  className={styles.input}
                  onChange={(changeEvent) =>
                    updateFrom(changeEvent.currentTarget.value)
                  }
                />
              </div>

              <div className={styles.fieldGroup}>
                <label htmlFor={untilId} className={styles.fieldLabel}>
                  Data final
                </label>
                <input
                  id={untilId}
                  type="date"
                  value={range.until}
                  min={range.from || minDate}
                  max={maxDate}
                  required
                  disabled={isExporting}
                  aria-invalid={!isRangeValid}
                  aria-describedby={rangeHintId}
                  className={`${styles.input} ${
                    isRangeValid ? "" : styles.inputError
                  }`}
                  onChange={(changeEvent) =>
                    updateUntil(changeEvent.currentTarget.value)
                  }
                />
              </div>
            </div>
            <p
              id={rangeHintId}
              className={`${styles.hint} ${
                isRangeValid && total > 0 ? "" : styles.hintWarning
              }`}
              aria-live="polite"
            >
              {rangeHint}
            </p>
          </div>

          <div className={styles.optionRow}>
            <div className={styles.optionText}>
              <label htmlFor={ministriesId} className={styles.fieldLabel}>
                Mostrar os ministérios
              </label>
              <p id={ministriesHintId} className={styles.hint}>
                Cada evento aparece com os ministérios que vão servir.
              </p>
            </div>
            <input
              id={ministriesId}
              type="checkbox"
              role="switch"
              checked={includeMinistries}
              disabled={isExporting}
              aria-describedby={ministriesHintId}
              className={styles.switchInput}
              onChange={(changeEvent) =>
                setIncludeMinistries(changeEvent.currentTarget.checked)
              }
            />
          </div>

          {error && (
            <div className={styles.formBannerError} role="alert">
              <AlertCircleIcon className={styles.errorIcon} />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className={`${formStyles.footer} ${saveFooterClassName}`}>
          <button
            type="button"
            className={actionStyles.cancelButton}
            disabled={isExporting}
            onClick={closeDrawer}
          >
            Cancelar
          </button>
          <SaveButton
            isSaving={isExporting}
            disabled={!canExport}
            className={actionStyles.confirmButton}
          >
            Exportar imagem
          </SaveButton>
        </div>
      </form>
    </dialog>
  );
}
