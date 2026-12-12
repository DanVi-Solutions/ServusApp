"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { usePrivateWorkspace } from "@/components/layout/PrivateWorkspaceContext";
import { SaveButton, saveFooterClassName } from "@/components/ui/SaveButton";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CloseIcon,
} from "@/components/ui/icons";
import {
  createAgendaEvent,
  updateAgendaEvent,
} from "@/features/agenda/services/agendaService";
import {
  APP_TIME_ZONE,
  buildIsoDateTimeInZone,
  formatIsoDatePtBr,
  getTodayIsoInZone,
} from "@/features/schedules/utils/scheduleDates";
import {
  clearRightDrawerAttrs,
  closeAnimatedRightDrawer,
  openRightDrawer,
  setupRightDrawerOutsideCollapse,
  shouldIgnoreRightDrawerClose,
} from "@/lib/rightDrawer";
import { getDepartmentIds, isAdmin } from "@/lib/roles";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import styles from "./AgendaView.module.css";

const WALL_TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const SCHEDULE_LEAD_MS = 60 * 60 * 1000;
const NOW_TICK_MS = 30 * 1000;

function validateName(value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return "Informe o nome do evento.";
  if (trimmed.length > 80) return "Use até 80 caracteres no nome.";
  return "";
}

function validateDateRange(
  dateIso,
  endDateIso,
  todayIso,
  lastEditableDay,
  { dateUnchanged, endDateUnchanged },
) {
  if (!dateIso) return "Informe a data de início.";
  if (!dateUnchanged && dateIso < todayIso) {
    return "Escolha uma data inicial a partir de hoje.";
  }
  if (!dateUnchanged && lastEditableDay && dateIso > lastEditableDay) {
    return `Escolha uma data dentro da janela da agenda (até ${formatIsoDatePtBr(lastEditableDay)}).`;
  }
  const effectiveEnd = endDateIso || dateIso;
  if (effectiveEnd < dateIso) {
    return "A data de término não pode ser anterior ao início.";
  }
  if (!endDateUnchanged && lastEditableDay && effectiveEnd > lastEditableDay) {
    return `Escolha uma data final até ${formatIsoDatePtBr(lastEditableDay)}.`;
  }
  return "";
}

function validateTimeRange(
  dateIso,
  endDateIso,
  startTime,
  endTime,
  todayIso,
  { dateUnchanged, startTimeUnchanged },
) {
  if (!WALL_TIME_REGEX.test(startTime || "")) {
    return "Informe um horário de início válido.";
  }
  if (!WALL_TIME_REGEX.test(endTime || "")) {
    return "Informe um horário de término válido.";
  }
  const resolvedEnd = endDateIso || dateIso;
  if (dateIso && resolvedEnd === dateIso && endTime <= startTime) {
    return "No mesmo dia, o horário de término deve ser após o início.";
  }
  if (!(dateUnchanged && startTimeUnchanged) && dateIso === todayIso) {
    const startsAt = new Date(
      buildIsoDateTimeInZone(dateIso, startTime, APP_TIME_ZONE),
    );
    if (startsAt.getTime() <= Date.now()) {
      return `O horário ${startTime} de hoje já passou.`;
    }
  }
  return "";
}

function defaultEndTimeFor(startTime) {
  if (!WALL_TIME_REGEX.test(startTime || "")) return "21:00";
  const [hours, minutes] = startTime.split(":").map(Number);
  const totalMinutes = hours * 60 + minutes + 120;
  if (totalMinutes >= 24 * 60) return "23:59";
  const endHours = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const endMinutes = String(totalMinutes % 60).padStart(2, "0");
  return `${endHours}:${endMinutes}`;
}

function earliestAdvancedStart(dateIso, startTime) {
  if (!dateIso || !WALL_TIME_REGEX.test(startTime || "")) return null;
  const iso = buildIsoDateTimeInZone(dateIso, startTime, APP_TIME_ZONE);
  const startMs = Date.parse(iso);
  if (Number.isNaN(startMs)) return null;
  return {
    time: startTime,
    scheduleAt: startMs - SCHEDULE_LEAD_MS,
  };
}

const clockOf = (ms) =>
  new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: APP_TIME_ZONE,
  }).format(new Date(ms));

const sameIds = (a, b) =>
  a.length === b.length && a.every((id) => b.includes(id));

export function AgendaEventFormDrawer({
  mode = "create",
  event = null,
  window: agendaWindow,
  onSaved,
  onClose,
}) {
  const {
    currentUser,
    departments,
    notifySchedulesChanged,
    broadcastWorkspaceSync,
  } = usePrivateWorkspace();
  const toast = useToast();

  const isEditing = mode === "edit" && Boolean(event);
  const userIsAdmin = isAdmin(currentUser);
  const todayIso = useMemo(() => getTodayIsoInZone(APP_TIME_ZONE), []);
  const lastEditableDay = agendaWindow?.lastEditableDay || "";

  const managedIds = useMemo(
    () => (userIsAdmin ? null : new Set(getDepartmentIds(currentUser))),
    [currentUser, userIsAdmin],
  );
  const canToggle = (departmentId) =>
    !managedIds || managedIds.has(departmentId);

  const departmentOptions = useMemo(() => {
    const byId = new Map();
    for (const department of departments || []) {
      if (!managedIds || managedIds.has(department.id)) {
        byId.set(department.id, { id: department.id, name: department.name });
      }
    }
    for (const department of event?.departments || []) {
      if (!byId.has(department.id)) {
        byId.set(department.id, { id: department.id, name: department.name });
      }
    }
    return [...byId.values()].sort((a, b) =>
      a.name.localeCompare(b.name, "pt-BR"),
    );
  }, [departments, event, managedIds]);

  const drawerTitleId = useId();
  const nameInputId = useId();
  const nameErrorId = useId();
  const dateInputId = useId();
  const endDateInputId = useId();
  const dateErrorId = useId();
  const startTimeInputId = useId();
  const endTimeInputId = useId();
  const timesErrorId = useId();
  const advanceOneHourSwitchId = useId();
  const locationInputId = useId();
  const descriptionInputId = useId();

  const dialogRef = useRef(null);
  const nameInputRef = useRef(null);
  const dateInputRef = useRef(null);
  const startTimeInputRef = useRef(null);
  const isCleaningUpRef = useRef(false);

  const initialDate = isEditing ? event.dateIso : "";
  const initialEndDate = isEditing ? event.endDateIso || event.dateIso : "";
  const initialStartTime = isEditing
    ? event.startTime || event.times?.[0] || "19:00"
    : "19:00";
  const initialEndTime = isEditing
    ? event.endTime || defaultEndTimeFor(initialStartTime)
    : "21:00";

  const [name, setName] = useState(() => (isEditing ? (event.name ?? "") : ""));
  const [dateIso, setDateIso] = useState(initialDate);
  const [endDateIso, setEndDateIso] = useState(initialEndDate);
  const [endDateTouched, setEndDateTouched] = useState(() =>
    Boolean(isEditing && initialEndDate && initialEndDate !== initialDate),
  );
  const [startTime, setStartTime] = useState(initialStartTime);
  const [endTime, setEndTime] = useState(initialEndTime);
  const [endTimeTouched, setEndTimeTouched] = useState(() =>
    Boolean(isEditing && event?.endTime),
  );
  const [advanceOneHour, setAdvanceOneHour] = useState(() =>
    isEditing ? Boolean(event.advanceSchedulesByOneHour) : false,
  );
  const [location, setLocation] = useState(() =>
    isEditing ? (event.location ?? "") : "",
  );
  const [description, setDescription] = useState(() =>
    isEditing ? (event.description ?? "") : "",
  );
  const [selectedIds, setSelectedIds] = useState(() =>
    isEditing ? event.departmentIds || [] : [],
  );

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [nameError, setNameError] = useState("");
  const [dateError, setDateError] = useState("");
  const [timesError, setTimesError] = useState("");
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    isCleaningUpRef.current = false;
    openRightDrawer(dialog);
    const rafId = window.requestAnimationFrame(() =>
      nameInputRef.current?.focus(),
    );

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

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), NOW_TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  const effectiveEndDate = endDateIso || dateIso;
  const isMultiDay = Boolean(
    dateIso && effectiveEndDate && effectiveEndDate > dateIso,
  );
  const isDateChanged =
    isEditing &&
    (dateIso !== event.dateIso ||
      effectiveEndDate !== (event.endDateIso || event.dateIso));
  const isTimeChanged =
    isEditing &&
    (startTime !== initialStartTime || endTime !== (event.endTime || ""));
  const isRescheduling = isDateChanged || isTimeChanged;

  const wasAdvanced = isEditing && Boolean(event.advanceSchedulesByOneHour);
  const checkLeadSlot =
    wasAdvanced && !isDateChanged && startTime === initialStartTime
      ? null
      : earliestAdvancedStart(dateIso, startTime);
  const advanceBlocked =
    Boolean(checkLeadSlot) && checkLeadSlot.scheduleAt <= nowMs;
  const effectiveAdvance =
    advanceBlocked && !wasAdvanced ? false : advanceOneHour;

  const scheduledDepartments = isEditing
    ? (event.departments || []).filter((department) => department.scheduled)
    : [];
  const removedScheduled = scheduledDepartments.filter(
    (department) => !selectedIds.includes(department.id),
  );

  const handleStartDateChange = (nextDate) => {
    setDateIso(nextDate);
    if (!endDateTouched || !endDateIso || (nextDate && endDateIso < nextDate)) {
      setEndDateIso(nextDate);
    }
    if (dateError) setDateError("");
    if (timesError) setTimesError("");
    if (formError) setFormError("");
  };

  const handleEndDateChange = (nextEndDate) => {
    setEndDateIso(nextEndDate);
    setEndDateTouched(Boolean(nextEndDate && nextEndDate !== dateIso));
    if (dateError) setDateError("");
    if (timesError) setTimesError("");
    if (formError) setFormError("");
  };

  const handleStartTimeChange = (nextStart) => {
    setStartTime(nextStart);
    if (!endTimeTouched && !isMultiDay) {
      setEndTime(defaultEndTimeFor(nextStart));
    }
    if (timesError) setTimesError("");
    if (formError) setFormError("");
  };

  const handleEndTimeChange = (nextEnd) => {
    setEndTime(nextEnd);
    setEndTimeTouched(true);
    if (timesError) setTimesError("");
    if (formError) setFormError("");
  };

  const toggleDepartment = (departmentId) => {
    if (!canToggle(departmentId) || isSaving) return;
    setFormError("");
    setSelectedIds((prev) =>
      prev.includes(departmentId)
        ? prev.filter((id) => id !== departmentId)
        : [...prev, departmentId],
    );
  };

  const handleSubmit = async (submitEvent) => {
    submitEvent.preventDefault();
    if (isSaving) return;

    const resolvedEndDate = endDateIso || dateIso;
    const dateUnchanged = isEditing && dateIso === event.dateIso;
    const endDateUnchanged =
      isEditing && resolvedEndDate === (event.endDateIso || event.dateIso);
    const startTimeUnchanged = isEditing && startTime === initialStartTime;

    const nextNameError = validateName(name);
    const nextDateError =
      dateUnchanged && endDateUnchanged
        ? ""
        : validateDateRange(
            dateIso,
            resolvedEndDate,
            todayIso,
            lastEditableDay,
            {
              dateUnchanged,
              endDateUnchanged,
            },
          );
    const nextTimesError = nextDateError
      ? ""
      : validateTimeRange(
          dateIso,
          resolvedEndDate,
          startTime,
          endTime,
          todayIso,
          { dateUnchanged, startTimeUnchanged },
        );

    setNameError(nextNameError);
    setDateError(nextDateError);
    setTimesError(nextTimesError);
    setFormError("");

    if (nextNameError) return nameInputRef.current?.focus();
    if (nextDateError) return dateInputRef.current?.focus();
    if (nextTimesError) return startTimeInputRef.current?.focus();

    const trimmed = {
      name: String(name ?? "").trim(),
      location: String(location ?? "").trim(),
      description: String(description ?? "").trim(),
    };

    let result;
    if (isEditing) {
      const patch = {};
      if (trimmed.name !== (event.name ?? "")) patch.name = trimmed.name;
      if (trimmed.location !== (event.location ?? "")) {
        patch.location = trimmed.location || null;
      }
      if (trimmed.description !== (event.description ?? "")) {
        patch.description = trimmed.description || null;
      }
      if (!dateUnchanged) patch.date = dateIso;
      if (!endDateUnchanged || !dateUnchanged) patch.endDate = resolvedEndDate;
      if (isTimeChanged) {
        patch.startTime = startTime;
        patch.endTime = endTime;
      }
      if (effectiveAdvance !== wasAdvanced) {
        patch.advanceSchedulesByOneHour = effectiveAdvance;
      }
      if (!sameIds(selectedIds, event.departmentIds || [])) {
        patch.departmentIds = selectedIds;
      }

      if (Object.keys(patch).length === 0) {
        await closeAnimatedRightDrawer(dialogRef.current);
        return;
      }
      setIsSaving(true);
      result = await updateAgendaEvent(event.id, patch);
    } else {
      setIsSaving(true);
      result = await createAgendaEvent({
        name: trimmed.name,
        ...(trimmed.location && { location: trimmed.location }),
        ...(trimmed.description && { description: trimmed.description }),
        date: dateIso,
        endDate: resolvedEndDate,
        startTime,
        endTime,
        advanceSchedulesByOneHour: effectiveAdvance,
        departmentIds: selectedIds,
      });
    }

    if (!result.ok || !result.data) {
      setIsSaving(false);
      setFormError(
        result.error || "Não foi possível salvar o evento. Tente novamente.",
      );
      return;
    }

    await onSaved?.();
    notifySchedulesChanged();
    broadcastWorkspaceSync();
    await closeDrawerAfterSave(dialogRef.current, {
      label: isEditing ? "Salvo" : "Rascunho salvo",
    });
    setIsSaving(false);
    if (!isEditing) {
      toast.success(
        `Publique "${result.data.name}" para ele aparecer na agenda.`,
      );
    }
  };

  return (
    <dialog
      ref={dialogRef}
      data-side-drawer="right"
      aria-labelledby={drawerTitleId}
      className={styles.createDrawer}
      onCancel={(cancelEvent) => {
        if (cancelEvent.cancelable) {
          cancelEvent.preventDefault();
          closeAnimatedRightDrawer(dialogRef.current);
        }
      }}
      onClose={handleDialogClose}
    >
      <div className={styles.drawerHeader}>
        <div>
          <p className={styles.drawerEyebrow}>AGENDA ANUAL</p>
          <h2 id={drawerTitleId} className={styles.drawerTitle}>
            {isEditing ? "Editar evento" : "Novo evento"}
          </h2>
          {lastEditableDay && (
            <p className={styles.drawerWindowNote}>
              Janela aberta até {formatIsoDatePtBr(lastEditableDay)}.
            </p>
          )}
        </div>
        <button
          type="button"
          aria-label="Fechar formulário"
          className={styles.drawerCloseButton}
          onClick={() => closeAnimatedRightDrawer(dialogRef.current)}
        >
          <CloseIcon />
        </button>
      </div>

      <form className={styles.drawerForm} noValidate onSubmit={handleSubmit}>
        <div className={styles.drawerBody}>
          <div className={styles.fieldGroup}>
            <div className={styles.fieldLabelRow}>
              <label htmlFor={nameInputId} className={styles.fieldLabel}>
                Nome do evento
              </label>
              <span className={styles.requiredTag}>Obrigatório</span>
            </div>
            <input
              ref={nameInputRef}
              id={nameInputId}
              name="name"
              type="text"
              value={name}
              maxLength={80}
              placeholder="Ex.: Congresso de Jovens"
              aria-invalid={nameError ? "true" : "false"}
              aria-describedby={nameError ? nameErrorId : undefined}
              className={`${styles.input} ${nameError ? styles.inputError : ""}`}
              onChange={(changeEvent) => {
                setName(changeEvent.currentTarget.value);
                if (nameError) setNameError("");
                if (formError) setFormError("");
              }}
            />
            {nameError && (
              <div id={nameErrorId} className={styles.errorMsg}>
                <AlertCircleIcon className={styles.errorIcon} />
                <span>{nameError}</span>
              </div>
            )}
          </div>

          <fieldset
            className={styles.timesFieldset}
            aria-describedby={dateError ? dateErrorId : undefined}
          >
            <legend className={styles.fieldsetLegendRow}>
              <span>Datas do evento</span>
              <span className={styles.requiredTag}>Obrigatório</span>
            </legend>
            <div className={styles.timesCard}>
              <div className={styles.dateRangeGrid}>
                <div className={styles.fieldGroup}>
                  <label htmlFor={dateInputId} className={styles.fieldLabel}>
                    Data início
                  </label>
                  <input
                    ref={dateInputRef}
                    id={dateInputId}
                    name="date"
                    type="date"
                    min={isEditing ? undefined : todayIso}
                    max={lastEditableDay || undefined}
                    value={dateIso}
                    aria-invalid={dateError ? "true" : "false"}
                    className={`${styles.input} ${dateError ? styles.inputError : ""}`}
                    onChange={(changeEvent) =>
                      handleStartDateChange(changeEvent.currentTarget.value)
                    }
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor={endDateInputId} className={styles.fieldLabel}>
                    Data fim
                  </label>
                  <input
                    id={endDateInputId}
                    name="endDate"
                    type="date"
                    min={dateIso || (isEditing ? undefined : todayIso)}
                    max={lastEditableDay || undefined}
                    value={endDateIso}
                    aria-invalid={dateError ? "true" : "false"}
                    className={`${styles.input} ${dateError ? styles.inputError : ""}`}
                    onChange={(changeEvent) =>
                      handleEndDateChange(changeEvent.currentTarget.value)
                    }
                  />
                </div>
              </div>
              {isMultiDay && (
                <p className={styles.timesHint}>
                  Evento de vários dias: os ministérios indicados receberão o
                  bloco do evento para montar as subescalas de cada dia.
                </p>
              )}
            </div>
            {dateError && (
              <div id={dateErrorId} className={styles.errorMsg}>
                <AlertCircleIcon className={styles.errorIcon} />
                <span>{dateError}</span>
              </div>
            )}
          </fieldset>

          <fieldset
            className={styles.timesFieldset}
            aria-describedby={timesError ? timesErrorId : undefined}
          >
            <legend className={styles.fieldsetLegendRow}>
              <span>Horário do evento</span>
              <span className={styles.requiredTag}>Obrigatório</span>
            </legend>
            <div className={styles.timesCard}>
              <div className={styles.dateRangeGrid}>
                <div className={styles.fieldGroup}>
                  <label
                    htmlFor={startTimeInputId}
                    className={styles.fieldLabel}
                  >
                    Horário início
                  </label>
                  <input
                    ref={startTimeInputRef}
                    id={startTimeInputId}
                    name="startTime"
                    type="time"
                    value={startTime}
                    aria-invalid={timesError ? "true" : "false"}
                    className={`${styles.input} ${timesError ? styles.inputError : ""}`}
                    onChange={(changeEvent) =>
                      handleStartTimeChange(changeEvent.currentTarget.value)
                    }
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label htmlFor={endTimeInputId} className={styles.fieldLabel}>
                    Horário fim
                  </label>
                  <input
                    id={endTimeInputId}
                    name="endTime"
                    type="time"
                    value={endTime}
                    aria-invalid={timesError ? "true" : "false"}
                    className={`${styles.input} ${timesError ? styles.inputError : ""}`}
                    onChange={(changeEvent) =>
                      handleEndTimeChange(changeEvent.currentTarget.value)
                    }
                  />
                </div>
              </div>
              <p className={styles.timesHint}>
                {isMultiDay
                  ? "Horário início na data inicial e horário fim na data final."
                  : "Horário de início e encerramento do evento."}
              </p>
            </div>
            {timesError && (
              <div id={timesErrorId} className={styles.errorMsg}>
                <AlertCircleIcon className={styles.errorIcon} />
                <span>{timesError}</span>
              </div>
            )}
          </fieldset>

          <div
            className={`${styles.switchCard} ${
              effectiveAdvance ? styles.switchCardActive : ""
            } ${advanceBlocked ? styles.switchCardDisabled : ""}`}
          >
            <div className={styles.switchHeaderRow}>
              <div className={styles.switchLead}>
                <label
                  htmlFor={advanceOneHourSwitchId}
                  className={styles.switchTitle}
                >
                  Iniciar escalas 1 hora antes
                </label>
                <p className={styles.switchHint}>
                  {advanceBlocked
                    ? `Indisponível: com 1 hora de antecedência, a escala das ${checkLeadSlot.time} começaria às ${clockOf(checkLeadSlot.scheduleAt)}, que já passou.`
                    : effectiveAdvance
                      ? "Ativado: o início das escalas geradas será 1 hora antes do início do evento."
                      : "Desativado: as escalas geradas iniciarão no mesmo horário cadastrado na agenda."}
                </p>
              </div>
              <input
                id={advanceOneHourSwitchId}
                type="checkbox"
                role="switch"
                name="advanceSchedulesByOneHour"
                checked={effectiveAdvance}
                disabled={isSaving || advanceBlocked}
                className={styles.switchInput}
                onChange={(changeEvent) => {
                  setAdvanceOneHour(changeEvent.currentTarget.checked);
                  setFormError("");
                }}
              />
            </div>
          </div>

          <div className={styles.fieldGroup}>
            <div className={styles.fieldLabelRow}>
              <label htmlFor={locationInputId} className={styles.fieldLabel}>
                Local
              </label>
              <span className={styles.optionalTag}>Opcional</span>
            </div>
            <input
              id={locationInputId}
              name="location"
              type="text"
              value={location}
              placeholder="Ex.: Templo principal"
              maxLength={120}
              className={styles.input}
              onChange={(changeEvent) =>
                setLocation(changeEvent.currentTarget.value)
              }
            />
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
              name="description"
              rows={2}
              value={description}
              maxLength={255}
              placeholder="Preletor, tema ou outras informações."
              className={styles.textarea}
              onChange={(changeEvent) =>
                setDescription(changeEvent.currentTarget.value)
              }
            />
          </div>

          <fieldset className={styles.scopeFieldset}>
            <legend className={styles.fieldsetLegendRow}>
              <span>Ministérios que vão servir</span>
              <span className={styles.optionalTag}>
                {selectedIds.length} selecionado(s)
              </span>
            </legend>
            {departmentOptions.length === 0 ? (
              <p className={styles.multiDeptHint}>
                Você não gerencia nenhum ministério para indicar.
              </p>
            ) : (
              <div className={styles.departmentCheckboxList}>
                {departmentOptions.map((department) => {
                  const selected = selectedIds.includes(department.id);
                  const locked = !canToggle(department.id);
                  return (
                    <label
                      key={department.id}
                      className={`${styles.departmentOption} ${selected ? styles.departmentOptionSelected : ""} ${
                        locked ? styles.departmentOptionLocked : ""
                      }`}
                      title={
                        locked ? "Indicado por outro líder geral" : undefined
                      }
                    >
                      <input
                        type="checkbox"
                        className={styles.departmentCheckbox}
                        checked={selected}
                        disabled={locked || isSaving}
                        onChange={() => toggleDepartment(department.id)}
                      />
                      <span className={styles.departmentOptionName}>
                        {department.name}
                      </span>
                      {locked && (
                        <span className={styles.departmentLockedTag}>
                          Outro líder
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>

          {(isRescheduling && scheduledDepartments.length > 0) ||
          removedScheduled.length > 0 ? (
            <div className={styles.warningCallout} role="note">
              <AlertTriangleIcon className={styles.warningCalloutIcon} />
              <div>
                {isRescheduling && scheduledDepartments.length > 0 && (
                  <p>
                    Ao remarcar datas ou horários, as escalas vinculadas são
                    atualizadas e eventuais participantes fora do novo período
                    são avisados.
                  </p>
                )}
                {removedScheduled.length > 0 && (
                  <p>
                    A escala de{" "}
                    {removedScheduled
                      .map((department) => department.name)
                      .join(", ")}{" "}
                    será apagada, e quem estava escalado será avisado.
                  </p>
                )}
              </div>
            </div>
          ) : null}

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
            {isEditing ? "Salvar alterações" : "Salvar rascunho"}
          </SaveButton>
        </div>
      </form>
    </dialog>
  );
}
