"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { usePrivateWorkspace } from "@/components/layout/PrivateWorkspaceContext";
import { SaveButton, saveFooterClassName } from "@/components/ui/SaveButton";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CalendarIcon,
  ChurchIcon,
  CloseIcon,
  PlusIcon,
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
  parseIsoDateParts,
  resolveWeekdayIndex,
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
import actionStyles from "@/components/ui/ActionDialog.module.css";
import formStyles from "@/components/ui/FormDrawer.module.css";
import styles from "./AgendaView.module.css";

const WALL_TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const NOW_TICK_MS = 30 * 1000;
const MAX_LEAD_MINUTES = 720;
const DEFAULT_LEAD_MINUTES = "60";
const MAX_TEMPLATE_DATES = 31;
const MAX_TEMPLATE_TIMES = 10;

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

function eventStartMs(dateIso, startTime) {
  if (!dateIso || !WALL_TIME_REGEX.test(startTime || "")) return NaN;
  return Date.parse(buildIsoDateTimeInZone(dateIso, startTime, APP_TIME_ZONE));
}

function initialLeadsOf(event) {
  return Object.fromEntries(
    (event?.departments || []).map((department) => [
      department.id,
      {
        enabled: department.leadMinutes > 0,
        minutes:
          department.leadMinutes > 0
            ? String(department.leadMinutes)
            : DEFAULT_LEAD_MINUTES,
      },
    ]),
  );
}

const leadMinutesOf = (lead) =>
  lead?.enabled ? Number.parseInt(lead.minutes, 10) : 0;

function validateLead(lead) {
  if (!lead?.enabled) return "";
  const minutes = Number(lead.minutes);
  if (!Number.isInteger(minutes) || minutes < 1) {
    return "Informe os minutos de antecedência.";
  }
  if (minutes > MAX_LEAD_MINUTES) {
    return `Use no máximo ${MAX_LEAD_MINUTES} minutos.`;
  }
  return "";
}

function nextTemplateDate(template, todayIso, lastEditableDay, nowMs) {
  const weekday = resolveWeekdayIndex(template.weekdayCode);
  const today = parseIsoDateParts(todayIso);
  if (weekday === undefined || !today) return "";
  for (let offset = 0; offset <= 21; offset += 1) {
    const probe = new Date(
      Date.UTC(today.year, today.month - 1, today.day + offset),
    );
    if (probe.getUTCDay() !== weekday) continue;
    const probeIso = probe.toISOString().slice(0, 10);
    if (lastEditableDay && probeIso > lastEditableDay) return "";
    const hasUpcomingSlot = template.slots.some(
      (slot) => eventStartMs(probeIso, slot.startTime) > nowMs,
    );
    if (hasUpcomingSlot) return probeIso;
  }
  return "";
}

function validateTemplateDates(dateSlots, todayIso, lastEditableDay) {
  const seen = new Set();
  for (const slot of dateSlots) {
    if (!slot.value) return "Informe todas as datas.";
    if (slot.value < todayIso) return "Escolha datas a partir de hoje.";
    if (lastEditableDay && slot.value > lastEditableDay) {
      return `Escolha datas dentro da janela da agenda (até ${formatIsoDatePtBr(lastEditableDay)}).`;
    }
    if (seen.has(slot.value)) {
      return `A data ${formatIsoDatePtBr(slot.value)} aparece mais de uma vez.`;
    }
    seen.add(slot.value);
  }
  return "";
}

function validateTemplateTimes(timeSlots) {
  const seen = new Set();
  for (const slot of timeSlots) {
    if (
      !WALL_TIME_REGEX.test(slot.startTime || "") ||
      !WALL_TIME_REGEX.test(slot.endTime || "")
    ) {
      return "Informe início e término de todos os horários.";
    }
    if (slot.endTime <= slot.startTime) {
      return `O término (${slot.endTime}) deve ser após o início (${slot.startTime}).`;
    }
    if (seen.has(slot.startTime)) {
      return `O horário ${slot.startTime} aparece mais de uma vez.`;
    }
    seen.add(slot.startTime);
  }
  return "";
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
    recurringEvents,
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
  const leadFieldIdPrefix = useId();
  const templateSelectId = useId();
  const templateErrorId = useId();
  const locationInputId = useId();
  const descriptionInputId = useId();

  const dialogRef = useRef(null);
  const nameInputRef = useRef(null);
  const dateInputRef = useRef(null);
  const startTimeInputRef = useRef(null);
  const templateSelectRef = useRef(null);
  const slotSeqRef = useRef(1);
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
  const [leadById, setLeadById] = useState(() =>
    isEditing ? initialLeadsOf(event) : {},
  );
  const [leadErrors, setLeadErrors] = useState({});
  const [location, setLocation] = useState(() =>
    isEditing ? (event.location ?? "") : "",
  );
  const [description, setDescription] = useState(() =>
    isEditing ? (event.description ?? "") : "",
  );
  const [selectedIds, setSelectedIds] = useState(() =>
    isEditing ? event.departmentIds || [] : [],
  );

  const [createMode, setCreateMode] = useState("specific");
  const [templateId, setTemplateId] = useState("");
  const [templateError, setTemplateError] = useState("");
  const [templateDates, setTemplateDates] = useState(() => [
    { id: 1, value: "" },
  ]);
  const [templateTimes, setTemplateTimes] = useState(() => [
    { id: 1, startTime: "19:00", endTime: "21:00" },
  ]);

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

  const isTemplateCreate = !isEditing && createMode === "template";
  const templateOptions = useMemo(
    () =>
      [...(recurringEvents || [])].sort((a, b) =>
        a.name.localeCompare(b.name, "pt-BR"),
      ),
    [recurringEvents],
  );
  const templateOccurrences = isTemplateCreate
    ? templateDates.flatMap((dateSlot) =>
        templateTimes.map((timeSlot) => ({
          date: dateSlot.value,
          startTime: timeSlot.startTime,
          endTime: timeSlot.endTime,
        })),
      )
    : [];
  const templateEventCount = templateOccurrences.length;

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

  const savedLeadOf = (departmentId) =>
    (event?.departments || []).find(
      (department) => department.id === departmentId,
    )?.leadMinutes ?? 0;
  const startMoved =
    !isEditing || dateIso !== event.dateIso || startTime !== initialStartTime;
  const earliestStartMs = isTemplateCreate
    ? Math.min(
        ...templateOccurrences.map((occurrence) =>
          eventStartMs(occurrence.date, occurrence.startTime),
        ),
      )
    : eventStartMs(dateIso, startTime);
  const lateLeadMessageOf = (departmentId, departmentName) => {
    const leadMinutes = leadMinutesOf(leadById[departmentId]);
    if (!leadMinutes) return "";
    if (!startMoved && leadMinutes === savedLeadOf(departmentId)) return "";
    const startMs = earliestStartMs;
    if (!Number.isFinite(startMs)) return "";
    const scheduleStartMs = startMs - leadMinutes * 60 * 1000;
    if (scheduleStartMs > nowMs) return "";
    return `Com ${leadMinutes} min de antecedência, ${departmentName} começaria às ${clockOf(scheduleStartMs)}, que já passou.`;
  };

  const updateLead = (departmentId, change) => {
    setLeadById((prev) => ({
      ...prev,
      [departmentId]: {
        enabled: false,
        minutes: DEFAULT_LEAD_MINUTES,
        ...prev[departmentId],
        ...change,
      },
    }));
    setLeadErrors((prev) => ({ ...prev, [departmentId]: "" }));
    if (formError) setFormError("");
  };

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

  const nextSlotId = () => {
    slotSeqRef.current += 1;
    return slotSeqRef.current;
  };

  const clearSlotErrors = () => {
    if (dateError) setDateError("");
    if (timesError) setTimesError("");
    if (formError) setFormError("");
  };

  const applyTemplate = (nextTemplateId) => {
    setTemplateId(nextTemplateId);
    setTemplateError("");
    clearSlotErrors();
    const template = templateOptions.find(
      (option) => option.id === nextTemplateId,
    );
    if (!template) return;
    setName(template.name);
    setNameError("");
    setDescription(template.description || "");
    setTemplateTimes(
      template.slots.map((slot) => ({
        id: nextSlotId(),
        startTime: slot.startTime,
        endTime: slot.endTime,
      })),
    );
    setTemplateDates([
      {
        id: nextSlotId(),
        value: nextTemplateDate(
          template,
          todayIso,
          lastEditableDay,
          Date.now(),
        ),
      },
    ]);
    const templateDepartmentId = template.isGeneral
      ? null
      : template.departmentId;
    if (
      templateDepartmentId &&
      canToggle(templateDepartmentId) &&
      departmentOptions.some(
        (department) => department.id === templateDepartmentId,
      )
    ) {
      setSelectedIds((prev) =>
        prev.includes(templateDepartmentId)
          ? prev
          : [...prev, templateDepartmentId],
      );
    }
  };

  const switchCreateMode = (nextMode) => {
    if (nextMode === createMode) return;
    setCreateMode(nextMode);
    setNameError("");
    setTemplateError("");
    setLeadErrors({});
    clearSlotErrors();
    if (nextMode === "template" && !templateId && templateOptions.length > 0) {
      applyTemplate(templateOptions[0].id);
    }
  };

  const addTemplateDate = () => {
    if (templateDates.length >= MAX_TEMPLATE_DATES) return;
    setTemplateDates((prev) => [...prev, { id: nextSlotId(), value: "" }]);
    clearSlotErrors();
  };

  const updateTemplateDate = (slotId, value) => {
    setTemplateDates((prev) =>
      prev.map((slot) => (slot.id === slotId ? { ...slot, value } : slot)),
    );
    clearSlotErrors();
  };

  const removeTemplateDate = (slotId) => {
    setTemplateDates((prev) =>
      prev.length > 1 ? prev.filter((slot) => slot.id !== slotId) : prev,
    );
    clearSlotErrors();
  };

  const addTemplateTime = () => {
    if (templateTimes.length >= MAX_TEMPLATE_TIMES) return;
    setTemplateTimes((prev) => [
      ...prev,
      { id: nextSlotId(), startTime: "", endTime: "" },
    ]);
    clearSlotErrors();
  };

  const updateTemplateTime = (slotId, field, value) => {
    setTemplateTimes((prev) =>
      prev.map((slot) => {
        if (slot.id !== slotId) return slot;
        if (field !== "startTime") return { ...slot, [field]: value };
        const followsDefault =
          !slot.endTime || slot.endTime === defaultEndTimeFor(slot.startTime);
        return {
          ...slot,
          startTime: value,
          endTime: followsDefault ? defaultEndTimeFor(value) : slot.endTime,
        };
      }),
    );
    clearSlotErrors();
  };

  const removeTemplateTime = (slotId) => {
    setTemplateTimes((prev) =>
      prev.length > 1 ? prev.filter((slot) => slot.id !== slotId) : prev,
    );
    clearSlotErrors();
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

  const createFromTemplate = async (trimmed, leadMinutesByDepartment) => {
    setIsSaving(true);
    const occurrences = [...templateOccurrences].sort((a, b) =>
      `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`),
    );
    let createdCount = 0;
    const failures = [];
    for (const occurrence of occurrences) {
      const result = await createAgendaEvent({
        name: trimmed.name,
        ...(trimmed.location && { location: trimmed.location }),
        ...(trimmed.description && { description: trimmed.description }),
        date: occurrence.date,
        endDate: occurrence.date,
        startTime: occurrence.startTime,
        endTime: occurrence.endTime,
        departmentIds: selectedIds,
        leadMinutesByDepartment,
      });
      if (result.ok && result.data) {
        createdCount += 1;
      } else {
        failures.push(
          `${formatIsoDatePtBr(occurrence.date)} às ${occurrence.startTime}: ${
            result.error || "erro inesperado"
          }`,
        );
      }
    }

    if (createdCount === 0) {
      setIsSaving(false);
      setFormError(
        failures[0] || "Não foi possível criar os eventos. Tente novamente.",
      );
      return;
    }

    await onSaved?.();
    notifySchedulesChanged();
    broadcastWorkspaceSync();
    await closeDrawerAfterSave(dialogRef.current, {
      label: createdCount > 1 ? "Rascunhos salvos" : "Rascunho salvo",
    });
    setIsSaving(false);
    if (failures.length > 0) {
      toast.error(
        `${createdCount} de ${occurrences.length} eventos criados. Não deu certo: ${failures.join("; ")}.`,
      );
      return;
    }
    toast.success(
      createdCount > 1
        ? `${createdCount} eventos criados. Publique-os para aparecerem na agenda.`
        : `Publique "${trimmed.name}" para ele aparecer na agenda.`,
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

    const nextTemplateError =
      isTemplateCreate && !templateId ? "Escolha um culto modelo." : "";
    const nextNameError = validateName(name);
    const passedOccurrence = isTemplateCreate
      ? templateOccurrences.find(
          (occurrence) =>
            eventStartMs(occurrence.date, occurrence.startTime) <= Date.now(),
        )
      : null;
    const templateDatesError = isTemplateCreate
      ? validateTemplateDates(templateDates, todayIso, lastEditableDay)
      : "";
    const templateTimesError = isTemplateCreate
      ? validateTemplateTimes(templateTimes) ||
        (!templateDatesError && passedOccurrence
          ? `O horário ${passedOccurrence.startTime} de ${formatIsoDatePtBr(passedOccurrence.date)} já passou.`
          : "")
      : "";
    const nextDateError = isTemplateCreate
      ? templateDatesError
      : dateUnchanged && endDateUnchanged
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
    const nextTimesError = isTemplateCreate
      ? templateTimesError
      : nextDateError
        ? ""
        : validateTimeRange(
            dateIso,
            resolvedEndDate,
            startTime,
            endTime,
            todayIso,
            { dateUnchanged, startTimeUnchanged },
          );

    const departmentNameOf = (departmentId) =>
      departmentOptions.find((department) => department.id === departmentId)
        ?.name ?? "o ministério";
    const nextLeadErrors = Object.fromEntries(
      selectedIds
        .map((departmentId) => [
          departmentId,
          validateLead(leadById[departmentId]) ||
            lateLeadMessageOf(departmentId, departmentNameOf(departmentId)),
        ])
        .filter(([, message]) => message),
    );

    setTemplateError(nextTemplateError);
    setNameError(nextNameError);
    setDateError(nextDateError);
    setTimesError(nextTimesError);
    setLeadErrors(nextLeadErrors);
    setFormError("");

    if (nextTemplateError) return templateSelectRef.current?.focus();
    if (nextNameError) return nameInputRef.current?.focus();
    if (nextDateError) return dateInputRef.current?.focus();
    if (nextTimesError) return startTimeInputRef.current?.focus();
    const [firstLeadErrorId] = Object.keys(nextLeadErrors);
    if (firstLeadErrorId) {
      return document
        .getElementById(`${leadFieldIdPrefix}-${firstLeadErrorId}`)
        ?.focus();
    }

    const leadMinutesByDepartment = Object.fromEntries(
      selectedIds
        .map((departmentId) => [
          departmentId,
          leadMinutesOf(leadById[departmentId]),
        ])
        .filter(
          ([departmentId, leadMinutes]) =>
            leadMinutes !== savedLeadOf(departmentId),
        ),
    );

    const trimmed = {
      name: String(name ?? "").trim(),
      location: String(location ?? "").trim(),
      description: String(description ?? "").trim(),
    };

    if (isTemplateCreate) {
      await createFromTemplate(trimmed, leadMinutesByDepartment);
      return;
    }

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
      if (Object.keys(leadMinutesByDepartment).length > 0) {
        patch.leadMinutesByDepartment = leadMinutesByDepartment;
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
        departmentIds: selectedIds,
        leadMinutesByDepartment,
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

  const renderTemplateSlots = () => (
    <>
      <fieldset
        className={styles.timesFieldset}
        aria-describedby={dateError ? dateErrorId : undefined}
      >
        <legend className={styles.fieldsetLegendRow}>
          <span>{templateDates.length > 1 ? "Datas" : "Data"}</span>
          <span className={styles.requiredTag}>Obrigatório</span>
        </legend>
        <div className={styles.slotList}>
          {templateDates.map((slot, index) => (
            <div key={slot.id} className={styles.slotRow}>
              <input
                ref={index === 0 ? dateInputRef : undefined}
                type="date"
                aria-label={`Data ${index + 1}`}
                min={todayIso}
                max={lastEditableDay || undefined}
                value={slot.value}
                disabled={isSaving}
                aria-invalid={dateError ? "true" : "false"}
                className={`${styles.input} ${styles.slotInput} ${
                  dateError ? styles.inputError : ""
                }`}
                onChange={(changeEvent) =>
                  updateTemplateDate(slot.id, changeEvent.currentTarget.value)
                }
              />
              {templateDates.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remover data ${index + 1}`}
                  title="Remover data"
                  disabled={isSaving}
                  className={styles.slotRemoveButton}
                  onClick={() => removeTemplateDate(slot.id)}
                >
                  <CloseIcon />
                </button>
              )}
            </div>
          ))}
        </div>
        {dateError && (
          <div id={dateErrorId} className={styles.errorMsg}>
            <AlertCircleIcon className={styles.errorIcon} />
            <span>{dateError}</span>
          </div>
        )}
        <button
          type="button"
          disabled={isSaving || templateDates.length >= MAX_TEMPLATE_DATES}
          className={styles.slotAddButton}
          onClick={addTemplateDate}
        >
          <PlusIcon />
          <span>Adicionar data</span>
        </button>
      </fieldset>

      <fieldset
        className={styles.timesFieldset}
        aria-describedby={timesError ? timesErrorId : undefined}
      >
        <legend className={styles.fieldsetLegendRow}>
          <span>
            {templateTimes.length > 1
              ? "Horários (início – fim)"
              : "Horário (início – fim)"}
          </span>
          <span className={styles.requiredTag}>Obrigatório</span>
        </legend>
        <div className={`${styles.slotList} ${styles.slotListStacked}`}>
          {templateTimes.map((slot, index) => (
            <div key={slot.id} className={styles.slotRow}>
              <div className={styles.slotTimePair}>
                <input
                  ref={index === 0 ? startTimeInputRef : undefined}
                  type="time"
                  aria-label={`Horário início ${index + 1}`}
                  value={slot.startTime}
                  disabled={isSaving}
                  aria-invalid={timesError ? "true" : "false"}
                  className={`${styles.input} ${styles.slotInput} ${
                    timesError ? styles.inputError : ""
                  }`}
                  onChange={(changeEvent) =>
                    updateTemplateTime(
                      slot.id,
                      "startTime",
                      changeEvent.currentTarget.value,
                    )
                  }
                />
                <input
                  type="time"
                  aria-label={`Horário término ${index + 1}`}
                  value={slot.endTime}
                  disabled={isSaving}
                  aria-invalid={timesError ? "true" : "false"}
                  className={`${styles.input} ${styles.slotInput} ${
                    timesError ? styles.inputError : ""
                  }`}
                  onChange={(changeEvent) =>
                    updateTemplateTime(
                      slot.id,
                      "endTime",
                      changeEvent.currentTarget.value,
                    )
                  }
                />
              </div>
              {templateTimes.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remover horário ${index + 1}`}
                  title="Remover horário"
                  disabled={isSaving}
                  className={styles.slotRemoveButton}
                  onClick={() => removeTemplateTime(slot.id)}
                >
                  <CloseIcon />
                </button>
              )}
            </div>
          ))}
        </div>
        {timesError && (
          <div id={timesErrorId} className={styles.errorMsg}>
            <AlertCircleIcon className={styles.errorIcon} />
            <span>{timesError}</span>
          </div>
        )}
        <button
          type="button"
          disabled={isSaving || templateTimes.length >= MAX_TEMPLATE_TIMES}
          className={styles.slotAddButton}
          onClick={addTemplateTime}
        >
          <PlusIcon />
          <span>Adicionar horário</span>
        </button>
      </fieldset>

      <div className={styles.slotSummaryNote}>
        <CalendarIcon />
        <span>
          {templateEventCount > 1 ? "Serão criados " : "Será criado "}
          <strong>
            {templateEventCount}{" "}
            {templateEventCount === 1 ? "evento" : "eventos"}
          </strong>{" "}
          ({templateDates.length}{" "}
          {templateDates.length === 1 ? "data" : "datas"} ×{" "}
          {templateTimes.length}{" "}
          {templateTimes.length === 1 ? "horário" : "horários"}), um para cada
          horário de cada dia.
        </span>
      </div>
    </>
  );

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
      <div className={formStyles.header}>
        <button
          type="button"
          aria-label="Fechar formulário"
          className={actionStyles.closeButton}
          onClick={() => closeAnimatedRightDrawer(dialogRef.current)}
        >
          <CloseIcon />
        </button>

        <h2 id={drawerTitleId} className={actionStyles.title}>
          {isEditing
            ? "Editar evento"
            : templateEventCount > 1
              ? "Novos eventos"
              : "Novo evento"}
        </h2>
        {lastEditableDay && (
          <p className={formStyles.windowNote}>
            Criação liberada até {formatIsoDatePtBr(lastEditableDay)}
          </p>
        )}
      </div>

      <form className={styles.drawerForm} noValidate onSubmit={handleSubmit}>
        <div className={styles.drawerBody}>
          {!isEditing && (
            <div
              className={styles.modeSegmentGroup}
              role="group"
              aria-label="Tipo de criação"
            >
              <button
                type="button"
                aria-pressed={createMode === "specific"}
                disabled={isSaving}
                className={`${styles.modeSegmentButton} ${
                  createMode === "specific" ? styles.modeSegmentActive : ""
                }`}
                onClick={() => switchCreateMode("specific")}
              >
                <CalendarIcon />
                <span>Data específica</span>
              </button>
              <button
                type="button"
                aria-pressed={createMode === "template"}
                disabled={isSaving}
                className={`${styles.modeSegmentButton} ${
                  createMode === "template" ? styles.modeSegmentActive : ""
                }`}
                onClick={() => switchCreateMode("template")}
              >
                <ChurchIcon />
                <span>Culto modelo</span>
              </button>
            </div>
          )}

          {isTemplateCreate && (
            <div className={styles.fieldGroup}>
              <div className={styles.fieldLabelRow}>
                <label htmlFor={templateSelectId} className={styles.fieldLabel}>
                  Culto modelo
                </label>
                <span className={styles.requiredTag}>Obrigatório</span>
              </div>
              {templateOptions.length > 0 ? (
                <select
                  ref={templateSelectRef}
                  id={templateSelectId}
                  name="template"
                  value={templateId}
                  disabled={isSaving}
                  aria-invalid={templateError ? "true" : "false"}
                  aria-describedby={templateError ? templateErrorId : undefined}
                  className={`${styles.drawerSelect} ${
                    templateError ? styles.inputError : ""
                  }`}
                  onChange={(changeEvent) =>
                    applyTemplate(changeEvent.currentTarget.value)
                  }
                >
                  <option value="" disabled>
                    Selecione um culto modelo...
                  </option>
                  {templateOptions.map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.name} — {template.weekday} (
                      {template.slots
                        .map((slot) => `${slot.startTime}–${slot.endTime}`)
                        .join(", ")}
                      )
                    </option>
                  ))}
                </select>
              ) : (
                <p className={styles.multiDeptHint}>
                  Nenhum culto modelo cadastrado. Crie um na aba Cultos modelos
                  para reutilizá-lo aqui.
                </p>
              )}
              {templateError && (
                <div id={templateErrorId} className={styles.errorMsg}>
                  <AlertCircleIcon className={styles.errorIcon} />
                  <span>{templateError}</span>
                </div>
              )}
            </div>
          )}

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

          {isTemplateCreate ? (
            renderTemplateSlots()
          ) : (
            <>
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
                      <label
                        htmlFor={dateInputId}
                        className={styles.fieldLabel}
                      >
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
                      <label
                        htmlFor={endDateInputId}
                        className={styles.fieldLabel}
                      >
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
                      Evento de vários dias: cada ministério recebe uma escala
                      cobrindo todo o período. Na aba Escalas, o líder pode
                      dividi-la em subescalas por dia.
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
                      <label
                        htmlFor={endTimeInputId}
                        className={styles.fieldLabel}
                      >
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
            </>
          )}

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
              <div className={styles.departmentLeadList}>
                {departmentOptions.map((department) => {
                  const selected = selectedIds.includes(department.id);
                  const locked = !canToggle(department.id);
                  const lead = leadById[department.id];
                  const leadError = leadErrors[department.id];
                  const leadInputId = `${leadFieldIdPrefix}-${department.id}`;
                  const leadErrorId = `${leadInputId}-error`;
                  return (
                    <div
                      key={department.id}
                      className={`${styles.departmentLeadItem} ${
                        selected ? styles.departmentLeadItemSelected : ""
                      }`}
                    >
                      <label
                        className={`${styles.departmentLeadOption} ${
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

                      {selected && (
                        <div className={styles.leadControls}>
                          <label className={styles.leadToggle}>
                            <input
                              type="checkbox"
                              role="switch"
                              aria-label={`${department.name}: chegar antes do evento`}
                              className={styles.switchInput}
                              checked={Boolean(lead?.enabled)}
                              disabled={locked || isSaving}
                              onChange={(changeEvent) =>
                                updateLead(department.id, {
                                  enabled: changeEvent.currentTarget.checked,
                                })
                              }
                            />
                            <span>Chegar antes</span>
                          </label>
                          {lead?.enabled && (
                            <div
                              className={`${styles.leadMinutesField} ${
                                leadError ? styles.leadMinutesFieldError : ""
                              }`}
                            >
                              <input
                                id={leadInputId}
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={MAX_LEAD_MINUTES}
                                step={5}
                                value={lead.minutes}
                                disabled={locked || isSaving}
                                aria-label={`Minutos de antecedência de ${department.name}`}
                                aria-invalid={leadError ? "true" : "false"}
                                aria-describedby={
                                  leadError ? leadErrorId : undefined
                                }
                                className={styles.leadMinutesInput}
                                onChange={(changeEvent) =>
                                  updateLead(department.id, {
                                    minutes: changeEvent.currentTarget.value,
                                  })
                                }
                              />
                              <span className={styles.leadMinutesSuffix}>
                                min
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {selected && leadError && (
                        <div
                          id={leadErrorId}
                          className={`${styles.errorMsg} ${styles.leadErrorMsg}`}
                        >
                          <AlertCircleIcon className={styles.errorIcon} />
                          <span>{leadError}</span>
                        </div>
                      )}
                    </div>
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

        <div className={`${formStyles.footer} ${saveFooterClassName}`}>
          <button
            type="button"
            className={actionStyles.cancelButton}
            disabled={isSaving}
            onClick={() => closeAnimatedRightDrawer(dialogRef.current)}
          >
            Cancelar
          </button>
          <SaveButton
            isSaving={isSaving}
            disabled={isSaving}
            className={actionStyles.confirmButton}
          >
            {isEditing
              ? "Salvar alterações"
              : templateEventCount > 1
                ? `Criar ${templateEventCount} rascunhos`
                : "Salvar rascunho"}
          </SaveButton>
        </div>
      </form>
    </dialog>
  );
}
