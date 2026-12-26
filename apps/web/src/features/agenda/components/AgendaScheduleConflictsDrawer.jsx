"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { usePrivateWorkspace } from "@/components/layout/PrivateWorkspaceContext";
import { SaveButton, saveFooterClassName } from "@/components/ui/SaveButton";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AlertCircleIcon,
  CalendarConflictIcon,
  CloseIcon,
  LayersIcon,
  MergeIcon,
} from "@/components/ui/icons";
import { resolveAgendaScheduleConflicts } from "@/features/agenda/services/agendaService";
import {
  APP_TIME_ZONE,
  extractDateAndTimeInZone,
  formatScheduleDateDisplay,
} from "@/features/schedules/utils/scheduleDates";
import {
  clearRightDrawerAttrs,
  closeAnimatedRightDrawer,
  openRightDrawer,
  setupRightDrawerOutsideCollapse,
  shouldIgnoreRightDrawerClose,
} from "@/lib/rightDrawer";
import { isAdmin } from "@/lib/roles";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import actionStyles from "@/components/ui/ActionDialog.module.css";
import formStyles from "@/components/ui/FormDrawer.module.css";
import drawerStyles from "@/features/schedules/components/MonthlyScheduleView.module.css";
import styles from "./AgendaScheduleConflictsDrawer.module.css";

const plural = (count, singular, pluralForm) =>
  count === 1 ? singular : pluralForm;

const listFormatter = new Intl.ListFormat("pt-BR", {
  style: "long",
  type: "conjunction",
});

function formatScheduleWindow(schedule) {
  const start = extractDateAndTimeInZone(schedule.scheduleAt, APP_TIME_ZONE);
  const end = extractDateAndTimeInZone(schedule.endsAt, APP_TIME_ZONE);
  const startDisplay = formatScheduleDateDisplay(start.dateIso);
  const endDisplay = formatScheduleDateDisplay(end.dateIso);
  const sameDay = start.dateIso === end.dateIso;
  return {
    startDisplay,
    endDisplay,
    sameDay,
    startTime: start.time,
    endTime: end.time,
    isMultiDayRange: !sameDay,
  };
}

function summarizePeople(schedule) {
  if (schedule.assignedCount === 0) return "Sem escalados";
  const base = `${schedule.assignedCount} ${plural(schedule.assignedCount, "escalado", "escalados")}`;
  if (schedule.confirmedCount === 0) return base;
  return `${base} (${schedule.confirmedCount} ${plural(schedule.confirmedCount, "confirmado", "confirmados")})`;
}

function buildMetaLine(schedule, windowInfo, showSongs) {
  const periodLabel = windowInfo.sameDay
    ? `${windowInfo.startDisplay.fullDateLabel} · ${windowInfo.startTime} às ${windowInfo.endTime}`
    : `${windowInfo.startDisplay.fullDateLabel}, ${windowInfo.startTime} até ${windowInfo.endDisplay.day} ${windowInfo.endDisplay.monthShort}, ${windowInfo.endTime}`;
  const parts = [
    periodLabel,
    schedule.published ? "Publicada" : "Rascunho",
    summarizePeople(schedule),
  ];
  if (schedule.isMultiDay || schedule.subSchedulesCount > 0) {
    parts.push(
      schedule.subSchedulesCount > 0
        ? `Vários dias · ${schedule.subSchedulesCount} ${plural(schedule.subSchedulesCount, "subescala", "subescalas")}`
        : "Vários dias",
    );
  }
  if (showSongs && schedule.songsCount > 0) {
    parts.push(
      `${schedule.songsCount} ${plural(schedule.songsCount, "música", "músicas")}`,
    );
  }
  return parts.join(" · ");
}

function buildMergeFeedback({ showSongs, hasSubSchedules }) {
  const items = ["voluntários"];
  if (showSongs) items.push("músicas");
  if (hasSubSchedules) items.push("subescalas");
  return `Mantém os dados da Agenda e transfere ${listFormatter.format(items)}.`;
}

function describeDropped({ name, scheduleName }) {
  return `${name} saiu de "${scheduleName}" por já ter outra escala no mesmo horário. Escolha outra pessoa.`;
}

export function AgendaScheduleConflictsDrawer({
  conflicts: initialConflicts = [],
  onResolved,
  onClose,
}) {
  const { currentUser } = usePrivateWorkspace();
  const toast = useToast();
  const showDepartmentHeader = isAdmin(currentUser);

  const titleId = useId();
  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const errorRef = useRef(null);
  const isCleaningUpRef = useRef(false);

  const [resolvedIds, setResolvedIds] = useState(() => new Set());
  const [decisions, setDecisions] = useState({});
  const [isBusy, setIsBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const pending = useMemo(
    () => initialConflicts.filter((conflict) => !resolvedIds.has(conflict.id)),
    [initialConflicts, resolvedIds],
  );

  const decidedEntries = useMemo(
    () =>
      pending
        .filter((conflict) => decisions[conflict.id])
        .map((conflict) => ({
          conflictId: conflict.id,
          action: decisions[conflict.id],
        })),
    [decisions, pending],
  );

  const decidedCount = decidedEntries.length;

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
      canCollapse: () => !isBusy,
    });
  }, [isBusy]);

  useEffect(() => {
    if (formError) errorRef.current?.scrollIntoView({ block: "nearest" });
  }, [formError]);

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

  const chooseAction = (conflictId, action) => {
    setFormError("");
    setDecisions((prev) => ({
      ...prev,
      [conflictId]: prev[conflictId] === action ? undefined : action,
    }));
  };

  const chooseAll = (action) => {
    setFormError("");
    const next = {};
    for (const conflict of pending) {
      next[conflict.id] = action;
    }
    setDecisions(next);
  };

  const handleApply = async () => {
    if (decidedEntries.length === 0) {
      setFormError(
        "Escolha uma opção para pelo menos um conflito antes de confirmar.",
      );
      return;
    }

    setIsBusy(true);
    setFormError("");
    const result = await resolveAgendaScheduleConflicts(decidedEntries);

    if (!result.ok) {
      setIsBusy(false);
      setFormError(
        result.error || "Não foi possível resolver os conflitos agora.",
      );
      return;
    }

    await onResolved?.();
    const dropped = result.data?.droppedAssignees ?? [];
    if (dropped.length > 0) {
      toast.error(dropped.map(describeDropped).join(" "));
    }

    const doneSet = new Set(decidedEntries.map((entry) => entry.conflictId));
    const leftCount = pending.filter((item) => !doneSet.has(item.id)).length;

    if (leftCount === 0) {
      const merged = result.data?.merged ?? 0;
      const keptBoth = result.data?.keptBoth ?? 0;
      const label =
        merged > 0 && keptBoth === 0
          ? merged === 1
            ? "Unificada"
            : `${merged} unificadas`
          : keptBoth > 0 && merged === 0
            ? keptBoth === 1
              ? "Mantidas"
              : `${keptBoth} mantidos`
            : "Resolvidos";
      await closeDrawerAfterSave(dialogRef.current, { label });
      return;
    }

    setIsBusy(false);
    setResolvedIds((prev) => {
      const next = new Set(prev);
      for (const id of doneSet) next.add(id);
      return next;
    });
    setDecisions((prev) => {
      const next = { ...prev };
      for (const id of doneSet) delete next[id];
      return next;
    });
  };

  return (
    <dialog
      ref={dialogRef}
      data-side-drawer="right"
      aria-labelledby={titleId}
      className={drawerStyles.scheduleDrawer}
      onCancel={(event) => {
        if (event.cancelable) {
          event.preventDefault();
          if (!isBusy) closeDrawer();
        }
      }}
      onClose={handleDialogClose}
    >
      <div className={formStyles.header}>
        <button
          ref={closeBtnRef}
          type="button"
          aria-label="Fechar conflitos de escalas"
          disabled={isBusy}
          className={actionStyles.closeButton}
          onClick={closeDrawer}
        >
          <CloseIcon />
        </button>

        <h2 id={titleId} className={actionStyles.title}>
          Conflitos entre escalas
        </h2>
        {pending.length > 0 && (
          <p className={`${formStyles.windowNote} ${styles.headerBadge}`}>
            <CalendarConflictIcon className={styles.headerBadgeIcon} />
            <span>
              {pending.length}{" "}
              {plural(
                pending.length,
                "conflito pendente",
                "conflitos pendentes",
              )}
            </span>
          </p>
        )}
      </div>

      <div className={drawerStyles.scheduleDrawerForm}>
        {pending.length > 1 && (
          <div className={styles.toolbar}>
            <span className={styles.selectionCount} aria-live="polite">
              {decidedCount === 0
                ? "Nenhuma decisão marcada"
                : `${decidedCount} de ${pending.length} decidido(s)`}
            </span>
            <div className={styles.bulkActions}>
              <button
                type="button"
                disabled={isBusy}
                className={styles.textButton}
                onClick={() => chooseAll("MERGE")}
              >
                Unir todos
              </button>
              <button
                type="button"
                disabled={isBusy}
                className={styles.textButton}
                onClick={() => chooseAll("KEEP_BOTH")}
              >
                Manter todos
              </button>
            </div>
          </div>
        )}

        <div className={`${drawerStyles.scheduleDrawerBody} ${styles.body}`}>
          {pending.length === 0 ? (
            <p className={drawerStyles.recurringEmptyNote}>
              Não há conflitos pendentes entre escalas.
            </p>
          ) : (
            <>
              <p className={styles.intro}>
                Foram encontradas escalas criadas fora da Agenda Anual no mesmo
                ministério e horário.
              </p>

              <ul className={styles.conflictList}>
                {pending.map((conflict) => {
                  const agendaInfo = formatScheduleWindow(
                    conflict.agendaSchedule,
                  );
                  const manualInfo = formatScheduleWindow(
                    conflict.manualSchedule,
                  );
                  const choice = decisions[conflict.id] ?? null;
                  const showSongs = Boolean(conflict.department?.hasSongs);
                  const hasSubSchedules =
                    conflict.manualSchedule.subSchedulesCount > 0;

                  return (
                    <li
                      key={conflict.id}
                      className={`${styles.conflictCard} ${
                        choice === "MERGE" ? styles.conflictCardMerge : ""
                      }`}
                    >
                      {showDepartmentHeader && (
                        <div className={styles.cardHeader}>
                          <span className={styles.deptName}>
                            {conflict.department.name}
                          </span>
                        </div>
                      )}

                      <div className={styles.scheduleRows}>
                        <div className={styles.scheduleRow}>
                          <span className={styles.dateBadge} aria-hidden="true">
                            <span className={styles.dateWeekday}>
                              {agendaInfo.startDisplay.weekdayShort}
                            </span>
                            <span
                              className={`${styles.dateDay} ${
                                agendaInfo.isMultiDayRange
                                  ? styles.dateDayRange
                                  : ""
                              }`}
                            >
                              {agendaInfo.isMultiDayRange
                                ? `${agendaInfo.startDisplay.day}–${agendaInfo.endDisplay.day}`
                                : agendaInfo.startDisplay.day}
                            </span>
                            <span className={styles.dateMonth}>
                              {agendaInfo.startDisplay.monthShort}
                            </span>
                          </span>
                          <div className={styles.optionText}>
                            <div className={styles.rowTitleLine}>
                              <span className={styles.optionTitle}>
                                {conflict.agendaSchedule.name}
                              </span>
                              <span
                                className={`${styles.originPill} ${styles.originPillAgenda}`}
                              >
                                Agenda
                              </span>
                            </div>
                            <p className={styles.optionMeta}>
                              {buildMetaLine(
                                conflict.agendaSchedule,
                                agendaInfo,
                                showSongs,
                              )}
                            </p>
                          </div>
                        </div>

                        <div
                          className={`${styles.scheduleRow} ${
                            choice === "MERGE" ? styles.scheduleRowMerging : ""
                          }`}
                        >
                          <span className={styles.dateBadge} aria-hidden="true">
                            <span className={styles.dateWeekday}>
                              {manualInfo.startDisplay.weekdayShort}
                            </span>
                            <span
                              className={`${styles.dateDay} ${
                                manualInfo.isMultiDayRange
                                  ? styles.dateDayRange
                                  : ""
                              }`}
                            >
                              {manualInfo.isMultiDayRange
                                ? `${manualInfo.startDisplay.day}–${manualInfo.endDisplay.day}`
                                : manualInfo.startDisplay.day}
                            </span>
                            <span className={styles.dateMonth}>
                              {manualInfo.startDisplay.monthShort}
                            </span>
                          </span>
                          <div className={styles.optionText}>
                            <div className={styles.rowTitleLine}>
                              <span className={styles.optionTitle}>
                                {conflict.manualSchedule.name}
                              </span>
                              <span className={styles.originPill}>Avulsa</span>
                            </div>
                            <p className={styles.optionMeta}>
                              {buildMetaLine(
                                conflict.manualSchedule,
                                manualInfo,
                                showSongs,
                              )}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className={styles.cardFooter}>
                        <div
                          className={styles.segmentTrack}
                          role="radiogroup"
                          aria-label={`Ação para ${conflict.agendaSchedule.name}`}
                        >
                          <button
                            type="button"
                            role="radio"
                            aria-checked={choice === "MERGE"}
                            disabled={isBusy}
                            className={`${styles.segmentButton} ${
                              choice === "MERGE"
                                ? styles.segmentButtonActiveMerge
                                : ""
                            }`}
                            onClick={() => chooseAction(conflict.id, "MERGE")}
                          >
                            <MergeIcon className={styles.segmentIcon} />
                            <span>Mesmo evento</span>
                          </button>

                          <button
                            type="button"
                            role="radio"
                            aria-checked={choice === "KEEP_BOTH"}
                            disabled={isBusy}
                            className={`${styles.segmentButton} ${
                              choice === "KEEP_BOTH"
                                ? styles.segmentButtonActive
                                : ""
                            }`}
                            onClick={() =>
                              chooseAction(conflict.id, "KEEP_BOTH")
                            }
                          >
                            <LayersIcon className={styles.segmentIcon} />
                            <span>Eventos diferentes</span>
                          </button>
                        </div>

                        {choice && (
                          <p className={styles.decisionFeedback}>
                            {choice === "MERGE"
                              ? buildMergeFeedback({
                                  showSongs,
                                  hasSubSchedules,
                                })
                              : "Mantém as duas escalas separadas."}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {formError && (
            <div
              ref={errorRef}
              className={drawerStyles.formBannerError}
              role="alert"
            >
              <AlertCircleIcon className={drawerStyles.fieldErrorIcon} />
              <span>{formError}</span>
            </div>
          )}
        </div>

        <div className={`${formStyles.footer} ${saveFooterClassName}`}>
          <button
            type="button"
            disabled={isBusy}
            className={actionStyles.cancelButton}
            onClick={closeDrawer}
          >
            Cancelar
          </button>
          <SaveButton
            type="button"
            isSaving={isBusy}
            disabled={isBusy || decidedCount === 0}
            className={actionStyles.confirmButton}
            onClick={handleApply}
          >
            <span>
              {decidedCount === 0
                ? "Confirmar decisões"
                : `Confirmar ${decidedCount} ${plural(decidedCount, "decisão", "decisões")}`}
            </span>
          </SaveButton>
        </div>
      </div>
    </dialog>
  );
}
