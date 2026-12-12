"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePrivateWorkspace } from "@/components/layout/PrivateWorkspaceContext";
import { SaveButton, saveFooterClassName } from "@/components/ui/SaveButton";
import { AlertCircleIcon, CloseIcon, PlusIcon } from "@/components/ui/icons";
import {
  createRecurringEvent,
  defaultEndTimeValue,
  MAX_RECURRING_EVENT_TIMES,
  normalizeWallTimeValue,
  updateRecurringEvent,
  WEEKDAY_OPTIONS,
} from "@/features/recurring-events/services/recurringEventsService";
import {
  clearRightDrawerAttrs,
  closeAnimatedRightDrawer,
  openRightDrawer,
  setupRightDrawerOutsideCollapse,
  shouldIgnoreRightDrawerClose,
} from "@/lib/rightDrawer";
import { getAssignableDepartments, isAdmin } from "@/lib/roles";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import styles from "./RecurringEventsView.module.css";

function validateEventTitle(value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return "Informe o nome do culto modelo.";
  if (trimmed.length < 2) {
    return "O nome do culto modelo deve ter pelo menos 2 caracteres.";
  }
  if (trimmed.length > 80) {
    return "O nome do culto modelo pode ter no máximo 80 caracteres.";
  }
  return "";
}

function validateEventDescription(value) {
  const trimmed = String(value ?? "").trim();
  if (trimmed.length > 255) {
    return "A descrição pode ter no máximo 255 caracteres.";
  }
  return "";
}

const WALL_TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function createInitialTimeSlots(rawSlots, rawTimes = ["18:00"]) {
  if (Array.isArray(rawSlots) && rawSlots.length > 0) {
    return rawSlots.map((slot, idx) => {
      const startTime = normalizeWallTimeValue(slot?.startTime) || "18:00";
      const endTime =
        normalizeWallTimeValue(slot?.endTime) || defaultEndTimeValue(startTime);
      return { id: idx + 1, startTime, endTime };
    });
  }
  const values =
    Array.isArray(rawTimes) && rawTimes.length > 0 ? rawTimes : ["18:00"];
  return values.map((val, idx) => {
    const startTime = normalizeWallTimeValue(val) || "18:00";
    return {
      id: idx + 1,
      startTime,
      endTime: defaultEndTimeValue(startTime),
    };
  });
}

export function RecurringEventFormDrawer({
  mode = "create",
  event = null,
  onClose,
}) {
  const {
    currentUser,
    departments,
    refreshRecurringEvents,
    broadcastWorkspaceSync,
  } = usePrivateWorkspace();

  const isEditing = mode === "edit" && Boolean(event);
  const userIsAdmin = isAdmin(currentUser);
  const assignableDepartments = useMemo(
    () => getAssignableDepartments(currentUser, departments),
    [currentUser, departments],
  );

  const drawerTitleId = useId();
  const titleInputId = useId();
  const titleErrorId = useId();
  const descriptionInputId = useId();
  const descriptionErrorId = useId();
  const weekdaySelectId = useId();
  const timesErrorId = useId();

  const initialSlots = createInitialTimeSlots(
    isEditing ? event.slots : null,
    isEditing && Array.isArray(event.times) && event.times.length > 0
      ? event.times
      : ["18:00"],
  );

  const dialogRef = useRef(null);
  const titleInputRef = useRef(null);
  const timeInputRefs = useRef(new Map());
  const slotIdCounterRef = useRef(initialSlots.length + 1);
  const titleTouchedRef = useRef(false);
  const announceTimerRef = useRef(null);
  const isCleaningUpRef = useRef(false);

  const [eventName, setEventName] = useState(() =>
    isEditing ? event.name || "" : "",
  );
  const [eventDescription, setEventDescription] = useState(() =>
    isEditing ? event.description || "" : "",
  );
  const [weekdayCode, setWeekdayCode] = useState(() =>
    isEditing ? event.weekdayCode || "SUNDAY" : "SUNDAY",
  );
  const [timeSlots, setTimeSlots] = useState(initialSlots);

  const [titleError, setTitleError] = useState("");
  const [descriptionError, setDescriptionError] = useState("");
  const [timeError, setTimeError] = useState("");
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  useEffect(() => {
    return () => {
      if (announceTimerRef.current !== null) {
        window.clearTimeout(announceTimerRef.current);
      }
    };
  }, []);

  const announce = useCallback((message) => {
    if (announceTimerRef.current !== null) {
      window.clearTimeout(announceTimerRef.current);
    }
    setLiveAnnouncement("");
    if (!message) return;

    announceTimerRef.current = window.setTimeout(() => {
      setLiveAnnouncement(message);
    }, 200);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    isCleaningUpRef.current = false;
    openRightDrawer(dialog);
    const rafId = window.requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      isCleaningUpRef.current = true;
      clearRightDrawerAttrs(dialog);
      dialog.removeAttribute("data-closing");
      if (dialog.open) {
        dialog.close();
      }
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

  const clearFormErrors = () => {
    setTitleError("");
    setDescriptionError("");
    setTimeError("");
    setFormError("");
  };

  const handleAddTimeSlot = () => {
    if (isSaving || timeSlots.length >= MAX_RECURRING_EVENT_TIMES) return;

    slotIdCounterRef.current += 1;
    const nextSlotId = slotIdCounterRef.current;
    setTimeSlots((prev) => [
      ...prev,
      { id: nextSlotId, startTime: "", endTime: "" },
    ]);
    if (timeError) setTimeError("");
    if (formError) setFormError("");

    window.requestAnimationFrame(() => {
      timeInputRefs.current.get(nextSlotId)?.focus();
    });
  };

  const handleRemoveTimeSlot = (slotId) => {
    if (isSaving || timeSlots.length <= 1) return;
    setTimeSlots((prev) => prev.filter((slot) => slot.id !== slotId));
    if (timeError) setTimeError("");
    if (formError) setFormError("");
  };

  const handleTimeSlotChange = (slotId, field, nextValue) => {
    setTimeSlots((prev) =>
      prev.map((slot) => {
        if (slot.id !== slotId) return slot;
        if (field === "startTime") {
          const prevDefault = slot.startTime
            ? defaultEndTimeValue(slot.startTime)
            : "";
          const shouldAutoEnd = !slot.endTime || slot.endTime === prevDefault;
          return {
            ...slot,
            startTime: nextValue,
            endTime: shouldAutoEnd
              ? defaultEndTimeValue(nextValue)
              : slot.endTime,
          };
        }
        return { ...slot, [field]: nextValue };
      }),
    );
    if (timeError) setTimeError("");
    if (formError) setFormError("");
  };

  const handleFormSubmit = async (submitEvent) => {
    submitEvent.preventDefault();
    if (isSaving) return;

    titleTouchedRef.current = true;
    clearFormErrors();

    const nextTitleError = validateEventTitle(eventName);
    const nextDescError = validateEventDescription(eventDescription);

    let nextTimeError = "";
    let invalidTimeSlotId = null;
    const seenTimes = new Set();
    const validSlots = [];

    if (timeSlots.length === 0) {
      nextTimeError = "Informe ao menos um horário para o evento.";
    } else {
      for (const slot of timeSlots) {
        const startTime = normalizeWallTimeValue(slot.startTime);
        const endTime = normalizeWallTimeValue(slot.endTime);
        if (!startTime || !endTime) {
          nextTimeError =
            "Preencha início e fim de todos os horários ou remova os campos em branco.";
          invalidTimeSlotId = slot.id;
          break;
        }
        if (
          !WALL_TIME_REGEX.test(startTime) ||
          !WALL_TIME_REGEX.test(endTime)
        ) {
          nextTimeError = "Informe horários válidos no formato HH:mm.";
          invalidTimeSlotId = slot.id;
          break;
        }
        if (endTime <= startTime) {
          nextTimeError = `O horário fim (${endTime}) deve ser após o início (${startTime}).`;
          invalidTimeSlotId = slot.id;
          break;
        }
        if (seenTimes.has(startTime)) {
          nextTimeError = `O horário inicial ${startTime} está repetido. Informe horários diferentes.`;
          invalidTimeSlotId = slot.id;
          break;
        }
        seenTimes.add(startTime);
        validSlots.push({ startTime, endTime });
      }
    }

    setTitleError(nextTitleError);
    setDescriptionError(nextDescError);
    setTimeError(nextTimeError);

    if (nextTitleError) {
      announce(nextTitleError);
      titleInputRef.current?.focus();
      return;
    }

    if (nextDescError) {
      announce(nextDescError);
      return;
    }

    if (nextTimeError) {
      announce(nextTimeError);
      if (invalidTimeSlotId !== null) {
        timeInputRefs.current.get(invalidTimeSlotId)?.focus();
      }
      return;
    }

    if (!isEditing && !userIsAdmin && assignableDepartments.length === 0) {
      const msg =
        "Você precisa gerenciar ao menos um ministério para criar um culto modelo.";
      setFormError(msg);
      announce(msg);
      return;
    }

    const trimmedName = eventName.trim();
    const trimmedDescription = eventDescription.trim();
    const sortedSlots = [...validSlots].sort((a, b) =>
      a.startTime.localeCompare(b.startTime),
    );

    if (isEditing && event) {
      const patch = {};
      if (trimmedName !== event.name) {
        patch.name = trimmedName;
      }
      if (trimmedDescription !== (event.description || "").trim()) {
        patch.description = trimmedDescription || null;
      }
      if (weekdayCode !== event.weekdayCode) {
        patch.weekday = weekdayCode;
      }

      const prevSlots = event.slots || [];
      const slotsChanged =
        sortedSlots.length !== prevSlots.length ||
        sortedSlots.some(
          (slot, idx) =>
            slot.startTime !== prevSlots[idx]?.startTime ||
            slot.endTime !== prevSlots[idx]?.endTime,
        );
      if (slotsChanged) {
        patch.slots = sortedSlots;
      }

      if (Object.keys(patch).length === 0) {
        await closeAnimatedRightDrawer(dialogRef.current);
        return;
      }

      setIsSaving(true);
      const result = await updateRecurringEvent(event.id, patch);

      if (!result.ok || !result.data) {
        setIsSaving(false);
        const msg =
          result.error ||
          "Não foi possível atualizar o culto modelo. Tente novamente.";
        setFormError(msg);
        announce(msg);
        return;
      }

      await refreshRecurringEvents({ silent: true });
      broadcastWorkspaceSync();
      await closeDrawerAfterSave(dialogRef.current);
      setIsSaving(false);
      return;
    }

    setIsSaving(true);
    const result = await createRecurringEvent({
      name: trimmedName,
      description: trimmedDescription,
      weekday: weekdayCode,
      slots: sortedSlots,
    });

    if (!result.ok || !result.data) {
      setIsSaving(false);
      const msg =
        result.error ||
        "Não foi possível cadastrar o culto modelo. Tente novamente.";
      setFormError(msg);
      announce(msg);
      return;
    }

    await refreshRecurringEvents({ silent: true });
    broadcastWorkspaceSync();
    await closeDrawerAfterSave(dialogRef.current, {
      label: "Culto cadastrado",
    });
    setIsSaving(false);
  };

  const automaticScopeLabel = userIsAdmin
    ? "Todos os ministérios (Modelo geral)"
    : assignableDepartments.length > 0
      ? assignableDepartments.map((dept) => dept.name).join(", ")
      : "Nenhum ministério vinculado";

  const automaticScopeHint = userIsAdmin
    ? "Modelos criados por administradores ficam disponíveis para todos os ministérios."
    : "Este culto modelo ficará disponível automaticamente apenas para os ministérios que você gerencia.";

  return (
    <dialog
      ref={dialogRef}
      data-side-drawer="right"
      aria-labelledby={drawerTitleId}
      className={styles.createDrawer}
      onCancel={(eventObj) => {
        if (eventObj.cancelable) {
          eventObj.preventDefault();
          if (!isSaving) {
            closeAnimatedRightDrawer(dialogRef.current);
          }
        }
      }}
      onClose={handleDialogClose}
    >
      <div className="visually-hidden" aria-live="polite" role="status">
        {liveAnnouncement}
      </div>

      <div className={styles.drawerHeader}>
        <div>
          <p className={styles.drawerEyebrow}>
            {isEditing ? "EDITAR MODELO" : "PROGRAMAÇÃO FIXA"}
          </p>
          <h2 id={drawerTitleId} className={styles.drawerTitle}>
            {isEditing ? "Editar culto modelo" : "Novo culto modelo"}
          </h2>
        </div>

        <button
          type="button"
          aria-label="Fechar formulário"
          className={styles.drawerCloseButton}
          disabled={isSaving}
          onClick={() => closeAnimatedRightDrawer(dialogRef.current)}
        >
          <CloseIcon />
        </button>
      </div>

      <form
        className={styles.drawerForm}
        noValidate
        onSubmit={handleFormSubmit}
      >
        <div className={styles.drawerBody}>
          <div className={styles.fieldGroup}>
            <div className={styles.fieldLabelRow}>
              <label htmlFor={titleInputId} className={styles.fieldLabel}>
                Nome do culto modelo
              </label>
              <span className={styles.requiredTag}>Obrigatório</span>
            </div>
            <input
              ref={titleInputRef}
              id={titleInputId}
              name="eventName"
              type="text"
              value={eventName}
              placeholder="Ex.: Culto de Celebração"
              required
              minLength={2}
              maxLength={80}
              aria-invalid={titleError ? "true" : "false"}
              aria-describedby={titleError ? titleErrorId : undefined}
              className={`${styles.input} ${
                titleError ? styles.inputError : ""
              }`}
              onChange={(e) => {
                const nextValue = e.currentTarget.value;
                setEventName(nextValue);
                if (formError) setFormError("");
                if (titleError && !validateEventTitle(nextValue)) {
                  setTitleError("");
                }
              }}
              onBlur={() => {
                if (titleTouchedRef.current || eventName.trim()) {
                  setTitleError(validateEventTitle(eventName));
                }
              }}
            />
            {titleError && (
              <div id={titleErrorId} className={styles.errorMsg}>
                <AlertCircleIcon className={styles.errorIcon} />
                <span>{titleError}</span>
              </div>
            )}
          </div>

          <div className={styles.fieldGroup}>
            <div className={styles.fieldLabelRow}>
              <label htmlFor={descriptionInputId} className={styles.fieldLabel}>
                Descrição
              </label>
              <span className={styles.optionalTag}>Opcional</span>
            </div>
            <textarea
              id={descriptionInputId}
              name="eventDescription"
              rows={2}
              value={eventDescription}
              maxLength={255}
              placeholder="Observações copiadas para as escalas geradas."
              aria-invalid={descriptionError ? "true" : "false"}
              aria-describedby={
                descriptionError ? descriptionErrorId : undefined
              }
              className={`${styles.textarea} ${
                descriptionError ? styles.inputError : ""
              }`}
              onChange={(e) => {
                const nextValue = e.currentTarget.value;
                setEventDescription(nextValue);
                if (formError) setFormError("");
                if (descriptionError && !validateEventDescription(nextValue)) {
                  setDescriptionError("");
                }
              }}
            />
            {descriptionError && (
              <div id={descriptionErrorId} className={styles.errorMsg}>
                <AlertCircleIcon className={styles.errorIcon} />
                <span>{descriptionError}</span>
              </div>
            )}
          </div>

          <div className={styles.fieldGroup}>
            <div className={styles.fieldLabelRow}>
              <label htmlFor={weekdaySelectId} className={styles.fieldLabel}>
                Dia da semana
              </label>
              <span className={styles.requiredTag}>Obrigatório</span>
            </div>
            <select
              id={weekdaySelectId}
              name="weekday"
              value={weekdayCode}
              required
              className={styles.select}
              onChange={(e) => {
                setWeekdayCode(e.currentTarget.value);
                if (formError) setFormError("");
              }}
            >
              {WEEKDAY_OPTIONS.map((day) => (
                <option key={day.code} value={day.code}>
                  {day.label}
                </option>
              ))}
            </select>
          </div>

          <fieldset
            className={styles.timesFieldset}
            aria-describedby={timeError ? timesErrorId : undefined}
          >
            <legend className={styles.fieldsetLegendRow}>
              <span>Horários no mesmo dia</span>
              <span className={styles.requiredTag}>Obrigatório</span>
            </legend>

            <div className={styles.timesCard}>
              <div className={styles.timesHeaderMeta}>
                <p className={styles.timesHint}>
                  Informe o início e o término de cada culto neste dia.
                </p>
                <span className={styles.timesCounter}>
                  {timeSlots.length} / {MAX_RECURRING_EVENT_TIMES}
                </span>
              </div>

              <div className={styles.timeSlotsList}>
                {timeSlots.map((slot, index) => {
                  const startInputId = `${weekdaySelectId}-slot-${slot.id}-start`;
                  const endInputId = `${weekdaySelectId}-slot-${slot.id}-end`;
                  return (
                    <div key={slot.id} className={styles.timeSlotRow}>
                      <div className={styles.timeSlotPair}>
                        <label
                          htmlFor={startInputId}
                          className="visually-hidden"
                        >
                          Início do horário {index + 1}
                        </label>
                        <input
                          ref={(node) => {
                            if (node) {
                              timeInputRefs.current.set(slot.id, node);
                            } else {
                              timeInputRefs.current.delete(slot.id);
                            }
                          }}
                          id={startInputId}
                          name="eventStartTimes"
                          type="time"
                          aria-label={`Início do horário ${index + 1}`}
                          value={slot.startTime}
                          required
                          aria-invalid={timeError ? "true" : "false"}
                          className={`${styles.input} ${styles.timeSlotInput} ${
                            timeError ? styles.inputError : ""
                          }`}
                          onChange={(e) =>
                            handleTimeSlotChange(
                              slot.id,
                              "startTime",
                              e.currentTarget.value,
                            )
                          }
                        />
                        <span className={styles.timeSlotSep} aria-hidden="true">
                          –
                        </span>
                        <label htmlFor={endInputId} className="visually-hidden">
                          Término do horário {index + 1}
                        </label>
                        <input
                          id={endInputId}
                          name="eventEndTimes"
                          type="time"
                          aria-label={`Término do horário ${index + 1}`}
                          value={slot.endTime}
                          required
                          aria-invalid={timeError ? "true" : "false"}
                          className={`${styles.input} ${styles.timeSlotInput} ${
                            timeError ? styles.inputError : ""
                          }`}
                          onChange={(e) =>
                            handleTimeSlotChange(
                              slot.id,
                              "endTime",
                              e.currentTarget.value,
                            )
                          }
                        />
                      </div>
                      {timeSlots.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remover horário ${index + 1}`}
                          title="Remover horário"
                          disabled={isSaving}
                          className={styles.removeTimeButton}
                          onClick={() => handleRemoveTimeSlot(slot.id)}
                        >
                          <CloseIcon />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={
                  isSaving || timeSlots.length >= MAX_RECURRING_EVENT_TIMES
                }
                className={styles.addTimeButton}
                onClick={handleAddTimeSlot}
              >
                <PlusIcon />
                <span>Adicionar horário</span>
              </button>
            </div>

            {timeError && (
              <div id={timesErrorId} className={styles.errorMsg}>
                <AlertCircleIcon className={styles.errorIcon} />
                <span>{timeError}</span>
              </div>
            )}
          </fieldset>

          <div className={styles.fieldGroup}>
            <div className={styles.fieldLabelRow}>
              <span className={styles.fieldLabel}>Ministérios de uso</span>
              <span className={styles.optionalTag}>Somente leitura</span>
            </div>
            <div className={styles.readonlyScopeBox}>
              <strong className={styles.readonlyScopeValue}>
                {isEditing && event
                  ? event.isGeneral
                    ? "Todos os ministérios (Evento geral)"
                    : event.ministryName
                  : automaticScopeLabel}
              </strong>
              <p className={styles.readonlyScopeHint}>
                {isEditing
                  ? event?.isGeneral
                    ? "Este evento está liberado para todos os ministérios."
                    : "O escopo de ministérios é definido automaticamente na criação ou promoção."
                  : automaticScopeHint}
              </p>
            </div>
          </div>

          {formError && (
            <div className={styles.formBannerError} role="alert">
              <AlertCircleIcon className={styles.errorIcon} />
              <span>{formError}</span>
            </div>
          )}
        </div>

        <div className={`${styles.drawerFooter} ${saveFooterClassName}`}>
          <button
            type="button"
            className={styles.drawerCancelButton}
            disabled={isSaving}
            onClick={() => closeAnimatedRightDrawer(dialogRef.current)}
          >
            Cancelar
          </button>
          <SaveButton
            isSaving={isSaving}
            disabled={isSaving}
            className={styles.drawerSubmitButton}
          >
            {isEditing ? "Salvar alterações" : "Criar evento"}
          </SaveButton>
        </div>
      </form>
    </dialog>
  );
}
