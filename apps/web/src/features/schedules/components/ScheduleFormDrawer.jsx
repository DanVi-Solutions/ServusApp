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
import { ActionDialog } from "@/components/ui/ActionDialog";
import { SaveButton, saveFooterClassName } from "@/components/ui/SaveButton";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CalendarIcon,
  CalendarXIcon,
  ChurchIcon,
  CloseIcon,
  PlusIcon,
} from "@/components/ui/icons";
import {
  assignCredentialToSchedule,
  createSchedule,
  getScheduleCandidates,
  getScheduleWindow,
  unassignCredentialFromSchedule,
  updateSchedule,
} from "@/features/schedules/services/schedulesService";
import {
  APP_TIME_ZONE,
  buildIsoDateTimeInZone,
  extractDateAndTimeInZone,
  formatIsoDatePtBr,
  getTodayIsoInZone,
  isScheduleAtInsideWindow,
  normalizeWallTime,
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
import {
  canAssignMemberToSchedule,
  computeInitials,
  CREDENTIAL_STATUS,
  getAssignableDepartments,
  getDepartmentIds,
  isAdmin,
} from "@/lib/roles";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import { worshipServiceLabel } from "@/lib/worshipServices";
import { MemberOptionCard } from "./MemberOptionCard";
import actionStyles from "@/components/ui/ActionDialog.module.css";
import formStyles from "@/components/ui/FormDrawer.module.css";
import styles from "./MonthlyScheduleView.module.css";

const MAX_DATE_SLOTS = 31;
const MAX_TIME_SLOTS = 12;

function validateTitleValue(value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) {
    return "Informe o nome do evento.";
  }
  if (trimmed.length < 2) {
    return "Digite pelo menos 2 caracteres para o nome do evento.";
  }
  if (trimmed.length > 80) {
    return "O nome do evento pode ter no máximo 80 caracteres.";
  }
  return "";
}

function validateDateIsoValue(value, todayIso, scheduleWindow) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) {
    return "Informe uma data válida para a escala.";
  }
  if (!parseIsoDateParts(trimmed)) {
    return "Data inválida. Escolha uma data válida no calendário.";
  }
  if (todayIso && trimmed < todayIso) {
    return `Não é permitido criar ou editar escalas no passado (antes de ${formatIsoDatePtBr(todayIso)}).`;
  }
  if (
    scheduleWindow?.lastEditableDay &&
    trimmed > scheduleWindow.lastEditableDay
  ) {
    return `Data fora do período liberado. O limite atual é ${formatIsoDatePtBr(scheduleWindow.lastEditableDay)}.`;
  }
  return "";
}

function validateTimeValue(value) {
  if (!normalizeWallTime(value)) {
    return "Informe um horário válido no formato HH:mm.";
  }
  return "";
}

function validateVolunteersNeededValue(value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) {
    return "Informe quantas pessoas podem se inscrever nesta escala.";
  }
  const num = Number(trimmed);
  if (!Number.isInteger(num) || num < 1 || num > 100) {
    return "Informe um número inteiro entre 1 e 100 pessoas.";
  }
  return "";
}

const CANDIDATES_DEBOUNCE = 300;

function defaultScheduleEndTime(startTime) {
  const normalized = normalizeWallTime(startTime);
  if (!normalized) return "21:00";
  const [hours, minutes] = normalized.split(":").map(Number);
  const total = hours * 60 + minutes + 120;
  if (total >= 24 * 60) return "23:59";
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function findNearestDateForModel(
  weekdayCodeOrLabel,
  safeTimes,
  baseTodayIso,
  windowObj,
) {
  const targetWeekday = resolveWeekdayIndex(weekdayCodeOrLabel);
  const startParts = parseIsoDateParts(baseTodayIso);
  if (targetWeekday === undefined || !startParts) return "";

  const maxDate = windowObj?.lastEditableDay || "";
  for (let offset = 0; offset <= 21; offset += 1) {
    const probe = new Date(
      Date.UTC(startParts.year, startParts.month - 1, startParts.day + offset),
    );
    if (probe.getUTCDay() !== targetWeekday) continue;

    const dateIso = `${probe.getUTCFullYear()}-${String(probe.getUTCMonth() + 1).padStart(2, "0")}-${String(probe.getUTCDate()).padStart(2, "0")}`;
    if (maxDate && dateIso > maxDate) break;

    if (!windowObj) return dateIso;

    const hasValidSlot = safeTimes.some((time) => {
      const isoAt = buildIsoDateTimeInZone(dateIso, time, APP_TIME_ZONE);
      return isoAt && isScheduleAtInsideWindow(isoAt, windowObj);
    });
    if (hasValidSlot) return dateIso;
  }

  return "";
}

const isUnavailableMember = (availability) =>
  Boolean(availability) && !availability.available;

const missesWorship = (availability) => Boolean(availability?.worshipConflict);

const isBookedNearby = (member) =>
  Boolean(member.availability?.scheduleConflict);

const listFormatter = new Intl.ListFormat("pt-BR", {
  style: "long",
  type: "conjunction",
});

const describeRemovedAssignees = (removedAssignees) => {
  const names = listFormatter.format(
    removedAssignees.map((removed) => removed.credential.name),
  );
  const reason =
    removedAssignees.length === 1
      ? `${names} saiu da escala porque tem outra escala perto do novo horário.`
      : `${names} saíram da escala porque têm outra escala perto do novo horário.`;
  return `${reason} Escale outra pessoa se precisar.`;
};

const needsAttention = (availability) =>
  isUnavailableMember(availability) || missesWorship(availability);

const availabilityRank = (availability) => {
  const unavailableRank = !isUnavailableMember(availability)
    ? 0
    : availability.isUnavailable
      ? 2
      : 1;
  return unavailableRank * 2 + (missesWorship(availability) ? 1 : 0);
};

const attentionReasons = (availability) => [
  ...(isUnavailableMember(availability)
    ? [
        availability.isUnavailable
          ? "registrou ausência neste horário"
          : "não marcou disponibilidade neste dia e período",
      ]
    : []),
  ...(missesWorship(availability)
    ? [
        `vai deixar de ir ao próprio culto (domingo, ${worshipServiceLabel(availability.worshipService)})`,
      ]
    : []),
];

const ASSIGNMENT_WARNING_LABELS = {
  NO_WEEKLY_AVAILABILITY: "sem disponibilidade semanal marcada",
  UNAVAILABLE: "com ausência registrada no horário",
  WORSHIP_SERVICE: "no horário do culto da pessoa",
  OVER_CAPACITY: "acima da capacidade informada",
};

export function ScheduleFormDrawer({
  mode = "create",
  event = null,
  scheduleWindow: initialScheduleWindow = null,
  onClose,
}) {
  const {
    activeMinistry,
    departments,
    participants,
    currentUser,
    recurringEvents,
    notifySchedulesChanged,
  } = usePrivateWorkspace();
  const toast = useToast();

  const isEditing = mode === "edit" && Boolean(event);
  const isFromAgenda = isEditing && Boolean(event?.agendaEventId);
  const userIsAdmin = isAdmin(currentUser);
  const userDepartmentIds = useMemo(
    () => getDepartmentIds(currentUser),
    [currentUser],
  );
  const assignableDepartments = useMemo(
    () => getAssignableDepartments(currentUser, departments),
    [currentUser, departments],
  );
  const activeMinistryId =
    activeMinistry?.id && !activeMinistry.isGlobal
      ? activeMinistry.id
      : userDepartmentIds[0] || "";
  const activeDepartment = useMemo(() => {
    if (userIsAdmin) return null;
    return (
      assignableDepartments.find((dept) => dept.id === activeMinistryId) ||
      assignableDepartments[0] ||
      null
    );
  }, [activeMinistryId, assignableDepartments, userIsAdmin]);

  const drawerTitleId = useId();
  const recurringSelectId = useId();
  const recurringErrorId = useId();
  const recurringMinistrySelectId = useId();
  const drawerTitleInputId = useId();
  const drawerTitleErrorId = useId();
  const drawerDateInputId = useId();
  const drawerDateErrorId = useId();
  const drawerEndDateInputId = useId();
  const drawerTimeInputId = useId();
  const drawerEndTimeInputId = useId();
  const drawerTimeErrorId = useId();
  const datesErrorId = useId();
  const timesErrorId = useId();
  const drawerMinistrySelectId = useId();
  const selfSignupSwitchId = useId();
  const requireCheckInQrSwitchId = useId();
  const multiDaySwitchId = useId();
  const volunteersNeededInputId = useId();
  const volunteersNeededErrorId = useId();
  const drawerDetailsInputId = useId();

  const dialogRef = useRef(null);
  const recurringSelectRef = useRef(null);
  const titleInputRef = useRef(null);
  const dateInputRef = useRef(null);
  const endDateInputRef = useRef(null);
  const timeInputRef = useRef(null);
  const endTimeInputRef = useRef(null);
  const dateSlotInputRefs = useRef(new Map());
  const timeSlotInputRefs = useRef(new Map());
  const volunteersNeededInputRef = useRef(null);
  const unavailableDialogRef = useRef(null);
  const announceTimerRef = useRef(null);
  const isCleaningUpRef = useRef(false);
  const slotSeqRef = useRef(3);

  const nextSlotId = () => {
    slotSeqRef.current += 1;
    return slotSeqRef.current;
  };

  const [scheduleWindow, setScheduleWindow] = useState(initialScheduleWindow);
  const [scheduleMode, setScheduleMode] = useState("specific");
  const [selectedRecurringId, setSelectedRecurringId] = useState("");
  const [recurringTargetDeptId, setRecurringTargetDeptId] = useState("all");
  const [recurringError, setRecurringError] = useState("");

  const [formTitle, setFormTitle] = useState(() =>
    isEditing ? event.title || "" : "",
  );
  const [formDateIso, setFormDateIso] = useState(() =>
    isEditing ? event.dateIso || "" : "",
  );
  const [formEndDateIso, setFormEndDateIso] = useState(() =>
    isEditing ? event.endDateIso || event.dateIso || "" : "",
  );
  const [formEndDateTouched, setFormEndDateTouched] = useState(() =>
    Boolean(
      isEditing && (event?.endDateIso || event?.dateIso) !== event?.dateIso,
    ),
  );
  const [formMultiDay, setFormMultiDay] = useState(() =>
    Boolean(isEditing && event?.isMultiDay),
  );
  const [formTime, setFormTime] = useState(() =>
    isEditing ? event.time || "19:00" : "19:00",
  );
  const [formEndTime, setFormEndTime] = useState(() =>
    isEditing
      ? event.endTime || defaultScheduleEndTime(event.time || "19:00")
      : "21:00",
  );
  const [formEndTimeTouched, setFormEndTimeTouched] = useState(() =>
    Boolean(isEditing && event?.endTime),
  );
  const [dateSlots, setDateSlots] = useState(() => [{ id: 1, value: "" }]);
  const [timeSlots, setTimeSlots] = useState(() => [
    { id: 2, value: "19:00", endValue: "21:00" },
  ]);

  const [formMinistryId, setFormMinistryId] = useState(() => {
    if (isEditing) {
      return event.ministryId || "";
    }
    const assignable = getAssignableDepartments(currentUser, departments);
    const activeId =
      activeMinistry?.id && !activeMinistry.isGlobal
        ? activeMinistry.id
        : getDepartmentIds(currentUser)[0] || "";
    return activeId && assignable.some((dept) => dept.id === activeId)
      ? activeId
      : assignable[0]?.id || "";
  });
  const [formSelfSignup, setFormSelfSignup] = useState(() =>
    isEditing ? Boolean(event.selfSignup) : false,
  );
  const [formRequireCheckInQr, setFormRequireCheckInQr] = useState(() =>
    isEditing ? event.requireCheckInQr !== false : true,
  );
  const [formVolunteersNeeded, setFormVolunteersNeeded] = useState(() =>
    isEditing && event.volunteersNeeded ? String(event.volunteersNeeded) : "1",
  );
  const [pickedMemberIds, setSelectedMemberIds] = useState(() =>
    isEditing ? (event.assignments || []).map((person) => person.memberId) : [],
  );
  const [formDetails, setFormDetails] = useState(() =>
    isEditing ? event.details || "" : "",
  );
  const [availableMemberMeta, setAvailableMemberMeta] = useState({});
  const assignedMemberIds = useMemo(
    () =>
      new Set(
        isEditing
          ? (event.assignments || []).map((person) => person.memberId)
          : [],
      ),
    [event, isEditing],
  );
  const selectedMemberIds = useMemo(
    () =>
      pickedMemberIds.filter(
        (id) =>
          assignedMemberIds.has(id) ||
          !availableMemberMeta[id]?.scheduleConflict,
      ),
    [assignedMemberIds, availableMemberMeta, pickedMemberIds],
  );
  const isMovingSchedule =
    isEditing &&
    (formDateIso !== event.dateIso ||
      formEndDateIso !== (event.endDateIso || event.dateIso) ||
      formTime !== event.time ||
      formEndTime !== (event.endTime || ""));
  const [unavailablePicksToConfirm, setUnavailablePicksToConfirm] = useState(
    [],
  );
  const [isLoadingAvailableMembers, setIsLoadingAvailableMembers] = useState(
    () => Boolean(isEditing && event?.id),
  );

  const [dirtyFields, setDirtyFields] = useState({
    title: false,
    dateIso: false,
    time: false,
    dates: false,
    times: false,
    volunteersNeeded: false,
  });
  const [fieldErrors, setFieldErrors] = useState({
    title: "",
    dateIso: "",
    time: "",
    dates: "",
    times: "",
    volunteersNeeded: "",
  });
  const [drawerFormError, setDrawerFormError] = useState("");
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);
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
    if (initialScheduleWindow) return undefined;
    let active = true;
    getScheduleWindow().then((res) => {
      if (!active || !res.ok || !res.data) return;
      setScheduleWindow(res.data);
    });
    return () => {
      active = false;
    };
  }, [initialScheduleWindow]);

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
      canCollapse: () => !isSavingSchedule,
    });
  }, [isSavingSchedule]);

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

  const todayIso = useMemo(() => {
    if (scheduleWindow?.editableFrom) {
      return extractDateAndTimeInZone(
        scheduleWindow.editableFrom,
        APP_TIME_ZONE,
      ).dateIso;
    }
    return getTodayIsoInZone(APP_TIME_ZONE);
  }, [scheduleWindow]);

  const isRecurringCreate = !isEditing && scheduleMode === "recurring";
  const isEditingMultiDay = Boolean(isEditing && event?.isMultiDay);
  const formStartDateIso = isFromAgenda ? event.dateIso : formDateIso;
  const formResolvedEndDateIso = isFromAgenda
    ? event.endDateIso || event.dateIso
    : formEndDateIso || formDateIso;
  const spansSeveralDays = Boolean(
    !isRecurringCreate &&
    formStartDateIso &&
    formResolvedEndDateIso > formStartDateIso,
  );
  const isMultiDayForm = spansSeveralDays && formMultiDay;
  const isConvertingToMultiDay = isMultiDayForm && !isEditingMultiDay;
  const isLeavingMultiDay = isEditingMultiDay && !isMultiDayForm;
  const isShrinkingMultiDay =
    isEditingMultiDay &&
    isMultiDayForm &&
    (formStartDateIso > event.dateIso ||
      formResolvedEndDateIso < (event.endDateIso || event.dateIso));
  const hasAssignedPeople = Boolean(isEditing && event?.assignments?.length);
  const isMultiDate = isRecurringCreate ? dateSlots.length > 1 : isMultiDayForm;
  const isMultiTime = isRecurringCreate && timeSlots.length > 1;

  const selectableRecurringEvents = useMemo(() => {
    if (!recurringEvents.length) return [];
    if (userIsAdmin) return recurringEvents;
    const targetDeptId = activeDepartment?.id || "";
    if (!targetDeptId) return [];
    return recurringEvents.filter((item) => {
      if (item.isGeneral) return true;
      const eventDeptIds =
        Array.isArray(item.departmentIds) && item.departmentIds.length > 0
          ? item.departmentIds
          : item.departmentId
            ? [item.departmentId]
            : [];
      return eventDeptIds.includes(targetDeptId);
    });
  }, [activeDepartment?.id, recurringEvents, userIsAdmin]);

  const selectedRecurringEvent = useMemo(
    () =>
      selectableRecurringEvents.find(
        (item) => item.id === selectedRecurringId,
      ) || null,
    [selectableRecurringEvents, selectedRecurringId],
  );

  const availableRecurringDepartments = useMemo(() => {
    if (!selectedRecurringEvent) return [];
    if (!userIsAdmin) {
      if (!activeDepartment) return [];
      if (selectedRecurringEvent.isGeneral) return [activeDepartment];
      const scopedIds =
        Array.isArray(selectedRecurringEvent.departmentIds) &&
        selectedRecurringEvent.departmentIds.length > 0
          ? selectedRecurringEvent.departmentIds
          : selectedRecurringEvent.departmentId
            ? [selectedRecurringEvent.departmentId]
            : [];
      return scopedIds.includes(activeDepartment.id) ? [activeDepartment] : [];
    }
    if (selectedRecurringEvent.isGeneral) return assignableDepartments;
    const scopedIds =
      Array.isArray(selectedRecurringEvent.departmentIds) &&
      selectedRecurringEvent.departmentIds.length > 0
        ? selectedRecurringEvent.departmentIds
        : selectedRecurringEvent.departmentId
          ? [selectedRecurringEvent.departmentId]
          : [];
    return assignableDepartments.filter((dept) => scopedIds.includes(dept.id));
  }, [
    activeDepartment,
    assignableDepartments,
    selectedRecurringEvent,
    userIsAdmin,
  ]);

  const isRecurringMinistryLocked = !userIsAdmin;
  const isSpecificMinistryLocked = isEditing || !userIsAdmin;
  const effectiveFormMinistryId =
    !isEditing && !userIsAdmin ? activeDepartment?.id || "" : formMinistryId;

  const editingMinistryId = event?.ministryId || "";

  const resolvedCreateDepartmentIds = useMemo(() => {
    if (isEditing) return editingMinistryId ? [editingMinistryId] : [];
    if (isRecurringCreate) {
      if (!selectedRecurringEvent) return [];
      if (isRecurringMinistryLocked) {
        return availableRecurringDepartments[0]?.id
          ? [availableRecurringDepartments[0].id]
          : [];
      }
      if (recurringTargetDeptId === "all") {
        return availableRecurringDepartments.map((dept) => dept.id);
      }
      return availableRecurringDepartments.some(
        (dept) => dept.id === recurringTargetDeptId,
      )
        ? [recurringTargetDeptId]
        : [];
    }
    return effectiveFormMinistryId ? [effectiveFormMinistryId] : [];
  }, [
    availableRecurringDepartments,
    editingMinistryId,
    effectiveFormMinistryId,
    isEditing,
    isRecurringCreate,
    isRecurringMinistryLocked,
    recurringTargetDeptId,
    selectedRecurringEvent,
  ]);

  const singleMemberMinistryId = useMemo(() => {
    if (isEditing) return effectiveFormMinistryId;
    return resolvedCreateDepartmentIds.length === 1
      ? resolvedCreateDepartmentIds[0]
      : "";
  }, [effectiveFormMinistryId, isEditing, resolvedCreateDepartmentIds]);

  const showMemberSelector =
    !formSelfSignup &&
    !isMultiDate &&
    Boolean(singleMemberMinistryId) &&
    (isEditing || !isRecurringCreate || Boolean(selectedRecurringEvent));

  const roleByMemberId = useMemo(() => {
    const map = new Map();
    for (const person of participants) {
      if (person?.id && person.roleCode) {
        map.set(person.id, person.roleCode);
      }
    }
    for (const [credId, info] of Object.entries(availableMemberMeta)) {
      if (info?.credential?.role) {
        map.set(credId, info.credential.role);
      }
    }
    if (isEditing && event) {
      for (const asg of event.assignments || []) {
        if (asg?.memberId && asg.roleCode && !map.has(asg.memberId)) {
          map.set(asg.memberId, asg.roleCode);
        }
      }
    }
    return map;
  }, [availableMemberMeta, event, isEditing, participants]);

  const candidatesDateIso = isRecurringCreate
    ? dateSlots[0]?.value || ""
    : formDateIso;
  const candidateTimes = useMemo(() => {
    if (!isRecurringCreate) {
      const normalized = normalizeWallTime(formTime);
      return normalized ? [normalized] : [];
    }
    const valid = [
      ...new Set(
        timeSlots.map((slot) => normalizeWallTime(slot.value)).filter(Boolean),
      ),
    ];
    return valid.length > 0 ? valid : ["19:00"];
  }, [formTime, isRecurringCreate, timeSlots]);

  const candidateEndsAt = useMemo(() => {
    if (isRecurringCreate || isMultiDayForm || !formResolvedEndDateIso) {
      return "";
    }
    const endNorm = normalizeWallTime(formEndTime);
    if (!endNorm) return "";
    return buildIsoDateTimeInZone(
      formResolvedEndDateIso,
      endNorm,
      APP_TIME_ZONE,
    );
  }, [formEndTime, formResolvedEndDateIso, isMultiDayForm, isRecurringCreate]);

  const candidateScheduleAts = useMemo(() => {
    if (!showMemberSelector || !singleMemberMinistryId || !candidatesDateIso) {
      return [];
    }
    return [
      ...new Set(
        candidateTimes
          .map((time) =>
            buildIsoDateTimeInZone(candidatesDateIso, time, APP_TIME_ZONE),
          )
          .filter(Boolean),
      ),
    ];
  }, [
    candidateTimes,
    candidatesDateIso,
    showMemberSelector,
    singleMemberMinistryId,
  ]);

  const candidateScheduleAtsKey = candidateScheduleAts.join("|");
  const editingScheduleId = isEditing ? event?.id : undefined;

  useEffect(() => {
    if (!candidateScheduleAtsKey || !singleMemberMinistryId) return undefined;
    const scheduleAts = candidateScheduleAtsKey.split("|");
    let active = true;
    const timer = window.setTimeout(async () => {
      const responses = await Promise.all(
        scheduleAts.map((scheduleAt) =>
          getScheduleCandidates({
            departmentId: singleMemberMinistryId,
            scheduleAt,
            endsAt: candidateEndsAt || undefined,
            scheduleId: editingScheduleId,
          }),
        ),
      );
      if (!active) return;
      setIsLoadingAvailableMembers(false);
      const mergedById = new Map();
      for (const res of responses) {
        if (!res.ok || !Array.isArray(res.data)) continue;
        for (const item of res.data) {
          const credId = item?.credential?.id;
          if (!credId) continue;
          const prev = mergedById.get(credId);
          if (!prev) {
            mergedById.set(credId, { ...item });
          } else {
            const hasWeeklyAvailability =
              Boolean(prev.hasWeeklyAvailability) &&
              Boolean(item.hasWeeklyAvailability);
            const isUnavailable =
              Boolean(prev.isUnavailable) || Boolean(item.isUnavailable);
            mergedById.set(credId, {
              ...prev,
              hasWeeklyAvailability,
              isUnavailable,
              available: hasWeeklyAvailability && !isUnavailable,
              worshipConflict:
                Boolean(prev.worshipConflict) || Boolean(item.worshipConflict),
              worshipService:
                prev.worshipService ?? item.worshipService ?? null,
              scheduleConflict:
                prev.scheduleConflict ?? item.scheduleConflict ?? null,
            });
          }
        }
      }
      if (mergedById.size > 0) {
        setAvailableMemberMeta(Object.fromEntries(mergedById));
      }
    }, CANDIDATES_DEBOUNCE);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    candidateEndsAt,
    candidateScheduleAtsKey,
    editingScheduleId,
    singleMemberMinistryId,
  ]);

  const visibleMembers = useMemo(() => {
    if (!singleMemberMinistryId) return [];

    const activeInDept = participants.filter(
      (member) =>
        member.status !== CREDENTIAL_STATUS.INACTIVE &&
        member.departmentIds?.includes(singleMemberMinistryId) &&
        canAssignMemberToSchedule(currentUser, member),
    );

    const byId = new Map();
    for (const person of activeInDept) {
      byId.set(person.id, {
        id: person.id,
        initials: person.initials || computeInitials(person.name),
        name: person.name,
        handle: person.handle || "",
        availability: availableMemberMeta[person.id] || null,
      });
    }

    for (const [credId, info] of Object.entries(availableMemberMeta)) {
      const candidateRole =
        info?.credential?.role || roleByMemberId.get(credId) || "";
      if (
        !byId.has(credId) &&
        info?.credential &&
        canAssignMemberToSchedule(currentUser, {
          id: credId,
          role: candidateRole,
        })
      ) {
        byId.set(credId, {
          id: credId,
          initials: computeInitials(info.credential.name),
          name: info.credential.name,
          handle: info.credential.username
            ? `@${info.credential.username}`
            : "",
          availability: info,
        });
      }
    }

    if (isEditing && event) {
      for (const asg of event.assignments || []) {
        const assigneeRole =
          asg.roleCode || roleByMemberId.get(asg.memberId) || "";
        if (
          !byId.has(asg.memberId) &&
          canAssignMemberToSchedule(currentUser, {
            id: asg.memberId,
            role: assigneeRole,
          })
        ) {
          byId.set(asg.memberId, {
            id: asg.memberId,
            initials: asg.initials,
            name: asg.name,
            handle: asg.handle || "",
            availability: availableMemberMeta[asg.memberId] || null,
          });
        }
      }
    }

    return [...byId.values()].sort(
      (a, b) =>
        Number(isBookedNearby(a)) - Number(isBookedNearby(b)) ||
        availabilityRank(a.availability) - availabilityRank(b.availability) ||
        a.name.localeCompare(b.name, "pt-BR"),
    );
  }, [
    availableMemberMeta,
    currentUser,
    event,
    isEditing,
    participants,
    roleByMemberId,
    singleMemberMinistryId,
  ]);

  const resetScheduleFormValidation = () => {
    setDirtyFields({
      title: false,
      dateIso: false,
      time: false,
      dates: false,
      times: false,
      volunteersNeeded: false,
    });
    setFieldErrors({
      title: "",
      dateIso: "",
      time: "",
      dates: "",
      times: "",
      volunteersNeeded: "",
    });
    setRecurringError("");
    setDrawerFormError("");
  };

  const populateSlotsFromModel = (template, windowObj) => {
    if (!template) return;
    const rawSlots =
      Array.isArray(template.slots) && template.slots.length > 0
        ? template.slots.map((slot) => ({
            startTime: normalizeWallTime(slot?.startTime),
            endTime:
              normalizeWallTime(slot?.endTime) ||
              defaultScheduleEndTime(slot?.startTime),
          }))
        : (Array.isArray(template.times) && template.times.length > 0
            ? template.times
            : template.time
              ? [template.time]
              : []
          ).map((t) => {
            const startTime = normalizeWallTime(t);
            return {
              startTime,
              endTime: defaultScheduleEndTime(startTime),
            };
          });

    const seen = new Map();
    for (const s of rawSlots) {
      if (s.startTime) seen.set(s.startTime, s);
    }
    const sortedSlots = [...seen.values()].sort((a, b) =>
      a.startTime.localeCompare(b.startTime),
    );
    const safeSlots =
      sortedSlots.length > 0
        ? sortedSlots
        : [{ startTime: "19:00", endTime: "21:00" }];
    const safeTimes = safeSlots.map((s) => s.startTime);

    const nearestDateIso = findNearestDateForModel(
      template.weekdayCode || template.weekday,
      safeTimes,
      todayIso,
      windowObj,
    );

    const nextDateSlots = [{ id: nextSlotId(), value: nearestDateIso }];
    const nextTimeSlots = safeSlots
      .slice(0, MAX_TIME_SLOTS)
      .map((slotItem) => ({
        id: nextSlotId(),
        value: slotItem.startTime,
        endValue: slotItem.endTime,
      }));

    setDateSlots(nextDateSlots);
    setTimeSlots(nextTimeSlots);
    setFieldErrors((prev) => ({ ...prev, dates: "", times: "" }));
  };

  const applyRecurringSelection = (recurringId) => {
    setSelectedRecurringId(recurringId);
    setRecurringError("");
    setDrawerFormError("");

    const template = selectableRecurringEvents.find(
      (item) => item.id === recurringId,
    );
    if (!template) return;

    if (!userIsAdmin) {
      setRecurringTargetDeptId(activeDepartment?.id || "");
    } else {
      setRecurringTargetDeptId("all");
    }

    populateSlotsFromModel(template, scheduleWindow);
  };

  const handleSwitchToRecurringMode = () => {
    setScheduleMode("recurring");
    resetScheduleFormValidation();

    if (selectableRecurringEvents.length > 0) {
      const currentMatch = selectableRecurringEvents.find(
        (item) => item.id === selectedRecurringId,
      );
      const defaultTemplate =
        currentMatch ||
        selectableRecurringEvents.find(
          (item) =>
            item.departmentId === activeMinistryId ||
            item.departmentIds?.includes(activeMinistryId),
        ) ||
        selectableRecurringEvents[0];
      applyRecurringSelection(defaultTemplate.id);
    }
  };

  const handleSwitchToSpecificMode = () => {
    setScheduleMode("specific");
    setFormDateIso("");
    setFormEndDateIso("");
    setFormEndDateTouched(false);
    setFormTime("19:00");
    setFormEndTime("21:00");
    setFormEndTimeTouched(false);
    setSelectedMemberIds([]);
    resetScheduleFormValidation();
  };

  const handleSpecificStartDateChange = (nextDate) => {
    setFormDateIso(nextDate);
    if (
      !formEndDateTouched ||
      !formEndDateIso ||
      (nextDate && formEndDateIso < nextDate)
    ) {
      setFormEndDateIso(nextDate);
    }
    setDirtyFields((prev) => ({ ...prev, dateIso: true }));
    if (fieldErrors.dateIso || fieldErrors.dates) {
      setFieldErrors((prev) => ({ ...prev, dateIso: "", dates: "" }));
    }
    if (drawerFormError) setDrawerFormError("");
  };

  const handleSpecificEndDateChange = (nextEndDate) => {
    setFormEndDateIso(nextEndDate);
    setFormEndDateTouched(Boolean(nextEndDate && nextEndDate !== formDateIso));
    if (fieldErrors.dateIso || fieldErrors.dates || fieldErrors.time) {
      setFieldErrors((prev) => ({
        ...prev,
        dateIso: "",
        dates: "",
        time: "",
      }));
    }
    if (drawerFormError) setDrawerFormError("");
  };

  const handleSpecificStartTimeChange = (nextTime) => {
    setFormTime(nextTime);
    if (!formEndTimeTouched && !isMultiDayForm) {
      setFormEndTime(defaultScheduleEndTime(nextTime));
    }
    setDirtyFields((prev) => ({ ...prev, time: true }));
    if (fieldErrors.time) {
      setFieldErrors((prev) => ({ ...prev, time: "" }));
    }
    if (drawerFormError) setDrawerFormError("");
  };

  const handleSpecificEndTimeChange = (nextEndTime) => {
    setFormEndTime(nextEndTime);
    setFormEndTimeTouched(true);
    if (fieldErrors.time) {
      setFieldErrors((prev) => ({ ...prev, time: "" }));
    }
    if (drawerFormError) setDrawerFormError("");
  };

  const handleAddDateSlot = () => {
    if (dateSlots.length >= MAX_DATE_SLOTS) return;
    const newId = nextSlotId();
    setDateSlots((prev) => [...prev, { id: newId, value: "" }]);
    setSelectedMemberIds([]);
    if (fieldErrors.dates) {
      setFieldErrors((prev) => ({ ...prev, dates: "" }));
    }
    if (drawerFormError) setDrawerFormError("");
    window.requestAnimationFrame(() => {
      dateSlotInputRefs.current.get(newId)?.focus();
    });
  };

  const handleUpdateDateSlot = (slotId, nextValue) => {
    setDateSlots((prev) =>
      prev.map((slot) =>
        slot.id === slotId ? { ...slot, value: nextValue } : slot,
      ),
    );
    if (fieldErrors.dates) {
      setFieldErrors((prev) => ({ ...prev, dates: "" }));
    }
    if (drawerFormError) setDrawerFormError("");
  };

  const handleRemoveDateSlot = (slotId) => {
    if (dateSlots.length <= 1) return;
    setDateSlots((prev) => prev.filter((slot) => slot.id !== slotId));
    if (fieldErrors.dates) {
      setFieldErrors((prev) => ({ ...prev, dates: "" }));
    }
  };

  const handleAddTimeSlot = () => {
    if (timeSlots.length >= MAX_TIME_SLOTS) return;
    const newId = nextSlotId();
    setTimeSlots((prev) => [...prev, { id: newId, value: "", endValue: "" }]);
    if (fieldErrors.times) {
      setFieldErrors((prev) => ({ ...prev, times: "" }));
    }
    if (drawerFormError) setDrawerFormError("");
    window.requestAnimationFrame(() => {
      timeSlotInputRefs.current.get(newId)?.focus();
    });
  };

  const handleUpdateTimeSlot = (slotId, nextValue, field = "value") => {
    setTimeSlots((prev) =>
      prev.map((slot) => {
        if (slot.id !== slotId) return slot;
        if (field === "value") {
          const prevDefault = slot.value
            ? defaultScheduleEndTime(slot.value)
            : "";
          const shouldAutoEnd = !slot.endValue || slot.endValue === prevDefault;
          return {
            ...slot,
            value: nextValue,
            endValue: shouldAutoEnd
              ? defaultScheduleEndTime(nextValue)
              : slot.endValue,
          };
        }
        return { ...slot, [field]: nextValue };
      }),
    );
    if (fieldErrors.times) {
      setFieldErrors((prev) => ({ ...prev, times: "" }));
    }
    if (drawerFormError) setDrawerFormError("");
  };

  const handleRemoveTimeSlot = (slotId) => {
    if (timeSlots.length <= 1) return;
    setTimeSlots((prev) => prev.filter((slot) => slot.id !== slotId));
    if (fieldErrors.times) {
      setFieldErrors((prev) => ({ ...prev, times: "" }));
    }
  };

  const handleToggleMember = (member) => {
    setSelectedMemberIds((prev) =>
      prev.includes(member.id)
        ? prev.filter((id) => id !== member.id)
        : [...prev, member.id],
    );
  };

  const handleFieldBlur = (field) => {
    if (!dirtyFields[field]) return;

    let errorMessage = "";
    if (field === "title") {
      errorMessage = validateTitleValue(formTitle);
    } else if (field === "dateIso") {
      errorMessage = validateDateIsoValue(
        formDateIso,
        todayIso,
        scheduleWindow,
      );
    } else if (field === "time") {
      errorMessage = validateTimeValue(formTime);
    } else if (field === "volunteersNeeded" && formSelfSignup) {
      errorMessage = validateVolunteersNeededValue(formVolunteersNeeded);
    }

    setFieldErrors((prev) =>
      prev[field] === errorMessage ? prev : { ...prev, [field]: errorMessage },
    );
    if (errorMessage) {
      announce(errorMessage);
    }
  };

  const validateDateSlotsList = () => {
    const seenDates = new Set();
    const validDates = [];

    for (const slot of dateSlots) {
      const msg = validateDateIsoValue(slot.value, todayIso, scheduleWindow);
      if (msg) {
        return { error: msg, focusSlotId: slot.id, dates: [] };
      }
      if (seenDates.has(slot.value)) {
        return {
          error: `A data ${formatIsoDatePtBr(slot.value)} foi informada mais de uma vez.`,
          focusSlotId: slot.id,
          dates: [],
        };
      }
      seenDates.add(slot.value);
      validDates.push(slot.value);
    }

    if (validDates.length === 0) {
      return {
        error: "Adicione ao menos uma data para a escala.",
        focusSlotId: dateSlots[0]?.id ?? null,
        dates: [],
      };
    }

    return { error: "", focusSlotId: null, dates: validDates };
  };

  const validateTimeSlotsList = () => {
    const seenTimes = new Set();
    const validSlots = [];

    for (const slot of timeSlots) {
      const normalized = normalizeWallTime(slot.value);
      const normalizedEnd = normalizeWallTime(slot.endValue);
      if (!normalized || !normalizedEnd) {
        return {
          error:
            "Informe início e término de todos os horários no formato HH:mm.",
          focusSlotId: slot.id,
          slots: [],
        };
      }
      if (normalizedEnd <= normalized) {
        return {
          error: `O término (${normalizedEnd}) deve ser após o início (${normalized}).`,
          focusSlotId: slot.id,
          slots: [],
        };
      }
      if (seenTimes.has(normalized)) {
        return {
          error: `O horário ${normalized} foi adicionado mais de uma vez.`,
          focusSlotId: slot.id,
          slots: [],
        };
      }
      seenTimes.add(normalized);
      validSlots.push({ startTime: normalized, endTime: normalizedEnd });
    }

    if (validSlots.length === 0) {
      return {
        error: "Adicione ao menos um horário para a escala.",
        focusSlotId: timeSlots[0]?.id ?? null,
        slots: [],
      };
    }

    return { error: "", focusSlotId: null, slots: validSlots };
  };

  const handleScheduleSubmit = async (
    submitEvent,
    { acknowledgedUnavailable = false } = {},
  ) => {
    submitEvent?.preventDefault();
    if (isSavingSchedule) return;

    setDrawerFormError("");

    if (isEditing && event) {
      const effectiveDateIso = formStartDateIso;
      const effectiveEndDateIso = formResolvedEndDateIso;
      const nextTitleError = validateTitleValue(formTitle);
      let nextDateError = isFromAgenda
        ? ""
        : validateDateIsoValue(effectiveDateIso, todayIso, scheduleWindow);
      if (!nextDateError && !isFromAgenda) {
        if (!effectiveEndDateIso || effectiveEndDateIso < effectiveDateIso) {
          nextDateError = "A data fim não pode ser anterior à data início.";
        } else if (
          scheduleWindow?.lastEditableDay &&
          effectiveEndDateIso > scheduleWindow.lastEditableDay
        ) {
          nextDateError = `A data final deve estar dentro do período liberado (até ${formatIsoDatePtBr(scheduleWindow.lastEditableDay)}).`;
        }
      }

      let nextTimeError = validateTimeValue(formTime);
      if (!nextTimeError && !normalizeWallTime(formEndTime)) {
        nextTimeError = "Informe o horário de término no formato HH:mm.";
      }
      if (
        !nextTimeError &&
        effectiveEndDateIso === effectiveDateIso &&
        normalizeWallTime(formEndTime) <= normalizeWallTime(formTime)
      ) {
        nextTimeError =
          "No mesmo dia, o horário de término deve ser posterior ao início.";
      }
      const nextVolError =
        !isMultiDayForm && formSelfSignup
          ? validateVolunteersNeededValue(formVolunteersNeeded)
          : "";
      if (!nextDateError && isConvertingToMultiDay && hasAssignedPeople) {
        nextDateError =
          "Tire as pessoas escaladas antes de dividir a escala em subescalas.";
      }

      setDirtyFields((prev) => ({
        ...prev,
        title: true,
        ...(isFromAgenda ? {} : { dateIso: true }),
        time: true,
        volunteersNeeded: true,
      }));
      setFieldErrors((prev) => ({
        ...prev,
        title: nextTitleError,
        dateIso: nextDateError,
        time: nextTimeError,
        volunteersNeeded: nextVolError,
      }));

      if (nextTitleError) {
        announce(nextTitleError);
        titleInputRef.current?.focus();
        return;
      }
      if (!isFromAgenda && nextDateError) {
        announce(nextDateError);
        dateInputRef.current?.focus();
        return;
      }
      if (nextTimeError) {
        announce(nextTimeError);
        timeInputRef.current?.focus();
        return;
      }

      const scheduleAt = buildIsoDateTimeInZone(
        effectiveDateIso,
        formTime,
        APP_TIME_ZONE,
      );
      const endsAt = buildIsoDateTimeInZone(
        effectiveEndDateIso,
        formEndTime,
        APP_TIME_ZONE,
      );
      if (!scheduleAt || !endsAt) {
        const msg = "Não foi possível montar as datas e horários informados.";
        const errorKey = isFromAgenda ? "time" : "dateIso";
        setFieldErrors((prev) => ({ ...prev, [errorKey]: msg }));
        (isFromAgenda ? timeInputRef : dateInputRef).current?.focus();
        return;
      }

      if (
        scheduleWindow &&
        !isScheduleAtInsideWindow(scheduleAt, scheduleWindow)
      ) {
        const msg = `Horário fora do período liberado: escolha entre agora e ${formatIsoDatePtBr(scheduleWindow.lastEditableDay)}.`;
        const errorKey = isFromAgenda ? "time" : "dateIso";
        setFieldErrors((prev) => ({ ...prev, [errorKey]: msg }));
        announce(msg);
        (isFromAgenda ? timeInputRef : dateInputRef).current?.focus();
        return;
      }

      if (nextVolError) {
        announce(nextVolError);
        volunteersNeededInputRef.current?.focus();
        return;
      }

      const alreadyAssignedIds = new Set(
        (event.assignments || []).map((person) => person.memberId),
      );
      const unavailablePicks =
        isMultiDayForm || formSelfSignup
          ? []
          : visibleMembers.filter(
              (member) =>
                selectedMemberIds.includes(member.id) &&
                !alreadyAssignedIds.has(member.id) &&
                needsAttention(member.availability),
            );
      if (unavailablePicks.length > 0 && !acknowledgedUnavailable) {
        setUnavailablePicksToConfirm(unavailablePicks);
        unavailableDialogRef.current?.showModal();
        return;
      }

      const trimmedTitle = formTitle.trim();
      const trimmedDetails = formDetails.trim();

      const patch = {};
      if (trimmedTitle !== event.title) {
        patch.name = trimmedTitle;
      }

      const prevScheduleTime = buildIsoDateTimeInZone(
        event.dateIso,
        event.time,
        APP_TIME_ZONE,
      );
      if (scheduleAt !== prevScheduleTime) {
        patch.scheduleAt = scheduleAt;
      }

      const prevEndsAt = event.endsAt
        ? buildIsoDateTimeInZone(
            event.endDateIso || event.dateIso,
            event.endTime || defaultScheduleEndTime(event.time),
            APP_TIME_ZONE,
          )
        : "";
      if (endsAt !== prevEndsAt) {
        patch.endsAt = endsAt;
      }

      if (trimmedDetails !== (event.details || "").trim()) {
        patch.description = trimmedDetails || null;
      }

      if (isMultiDayForm !== isEditingMultiDay) {
        patch.isMultiDay = isMultiDayForm;
      }

      if (!isMultiDayForm) {
        if (formSelfSignup !== Boolean(event.selfSignup)) {
          patch.selfSignup = formSelfSignup;
          patch.volunteersNeeded = formSelfSignup
            ? Number(formVolunteersNeeded)
            : null;
        } else if (
          formSelfSignup &&
          Number(formVolunteersNeeded) !== event.volunteersNeeded
        ) {
          patch.volunteersNeeded = Number(formVolunteersNeeded);
        }

        if (formRequireCheckInQr !== (event.requireCheckInQr !== false)) {
          patch.requireCheckInQr = formRequireCheckInQr;
        }
      }

      setIsSavingSchedule(true);

      let updatedSchedule = null;
      if (Object.keys(patch).length > 0) {
        const updateRes = await updateSchedule(event.id, patch);
        if (!updateRes.ok) {
          setIsSavingSchedule(false);
          const msg =
            updateRes.error ||
            "Não foi possível salvar as alterações da escala.";
          setDrawerFormError(msg);
          announce(msg);
          return;
        }
        updatedSchedule = updateRes.data;
      }

      const collectedWarnings = [];
      let assignmentError = "";
      const removedAssignees = updatedSchedule?.removedAssignees ?? [];
      const removedIds = new Set(
        removedAssignees.map((removed) => removed.credential.id),
      );

      if (!isMultiDayForm && !formSelfSignup) {
        const currentIds = new Set(
          (event.assignments || [])
            .map((a) => a.memberId)
            .filter((id) => !removedIds.has(id)),
        );
        const targetIds = new Set(
          selectedMemberIds.filter((id) => !removedIds.has(id)),
        );
        const toAdd = [...targetIds].filter(
          (id) =>
            !currentIds.has(id) &&
            canAssignMemberToSchedule(currentUser, {
              id,
              role: roleByMemberId.get(id),
            }),
        );
        const toRemove = [...currentIds].filter(
          (id) =>
            !targetIds.has(id) &&
            canAssignMemberToSchedule(currentUser, {
              id,
              role: roleByMemberId.get(id),
            }),
        );

        const ops = [
          ...toAdd.map((credentialId) =>
            assignCredentialToSchedule(event.id, credentialId),
          ),
          ...toRemove.map((credentialId) =>
            unassignCredentialFromSchedule(event.id, credentialId),
          ),
        ];

        if (ops.length > 0) {
          const results = await Promise.all(ops);
          for (const res of results) {
            if (!res.ok && !assignmentError) {
              assignmentError =
                res.error || "Falha ao atualizar membros da escala.";
            } else if (res.ok && Array.isArray(res.data?.warnings)) {
              for (const w of res.data.warnings) {
                if (ASSIGNMENT_WARNING_LABELS[w]) {
                  collectedWarnings.push(ASSIGNMENT_WARNING_LABELS[w]);
                }
              }
            }
          }
        }
      }

      setIsSavingSchedule(false);

      if (assignmentError) {
        notifySchedulesChanged();
        setDrawerFormError(assignmentError);
        announce(assignmentError);
        return;
      }

      notifySchedulesChanged();
      await closeDrawerAfterSave(dialogRef.current);

      const uniqueWarnings = [...new Set(collectedWarnings)];
      const notes = [
        uniqueWarnings.length > 0
          ? `Avisos: ${uniqueWarnings.join(", ")}.`
          : "",
        removedAssignees.length > 0
          ? describeRemovedAssignees(removedAssignees)
          : "",
      ].filter(Boolean);
      if (notes.length > 0) {
        toast.success(`Escala "${trimmedTitle}" salva. ${notes.join(" ")}`);
      }
      return;
    }

    // CREATE MODE (supports specific date(s) & culto modelo with 1+ dates and 1+ times)
    let targetTitle = "";
    let targetDetails = "";

    if (isRecurringCreate) {
      if (!selectedRecurringEvent) {
        const msg = "Selecione um culto modelo.";
        setRecurringError(msg);
        announce(msg);
        recurringSelectRef.current?.focus();
        return;
      }
      if (resolvedCreateDepartmentIds.length === 0) {
        const msg =
          "Não há ministérios disponíveis sob sua gestão para este culto modelo.";
        setRecurringError(msg);
        announce(msg);
        return;
      }
      targetTitle = selectedRecurringEvent.name;
      targetDetails = selectedRecurringEvent.description || "";
    } else {
      const nextTitleError = validateTitleValue(formTitle);
      setDirtyFields((prev) => ({ ...prev, title: true }));
      setFieldErrors((prev) => ({ ...prev, title: nextTitleError }));
      if (nextTitleError) {
        announce(nextTitleError);
        titleInputRef.current?.focus();
        return;
      }
      if (resolvedCreateDepartmentIds.length === 0) {
        setDrawerFormError("Selecione um ministério para criar a escala.");
        return;
      }
      targetTitle = formTitle.trim();
      targetDetails = formDetails.trim();
    }

    const schedulePairs = [];
    if (isRecurringCreate) {
      const datesCheck = validateDateSlotsList();
      setDirtyFields((prev) => ({ ...prev, dates: true }));
      setFieldErrors((prev) => ({ ...prev, dates: datesCheck.error }));
      if (datesCheck.error) {
        announce(datesCheck.error);
        if (datesCheck.focusSlotId !== null) {
          dateSlotInputRefs.current.get(datesCheck.focusSlotId)?.focus();
        }
        return;
      }

      const timesCheck = validateTimeSlotsList();
      setDirtyFields((prev) => ({ ...prev, times: true }));
      setFieldErrors((prev) => ({ ...prev, times: timesCheck.error }));
      if (timesCheck.error) {
        announce(timesCheck.error);
        if (timesCheck.focusSlotId !== null) {
          timeSlotInputRefs.current.get(timesCheck.focusSlotId)?.focus();
        }
        return;
      }

      for (const dateIso of datesCheck.dates) {
        for (const slot of timesCheck.slots) {
          const scheduleAt = buildIsoDateTimeInZone(
            dateIso,
            slot.startTime,
            APP_TIME_ZONE,
          );
          const endsAt = buildIsoDateTimeInZone(
            dateIso,
            slot.endTime,
            APP_TIME_ZONE,
          );
          if (!scheduleAt || !endsAt) {
            const msg = `Não foi possível montar a data ${formatIsoDatePtBr(dateIso)} às ${slot.startTime}.`;
            setFieldErrors((prev) => ({ ...prev, dates: msg }));
            announce(msg);
            return;
          }
          if (
            scheduleWindow &&
            !isScheduleAtInsideWindow(scheduleAt, scheduleWindow)
          ) {
            const msg = `Data/horário (${formatIsoDatePtBr(dateIso)} às ${slot.startTime}) fora do período liberado (até ${formatIsoDatePtBr(scheduleWindow.lastEditableDay)}).`;
            setFieldErrors((prev) => ({ ...prev, dates: msg }));
            announce(msg);
            return;
          }
          schedulePairs.push({
            dateIso,
            time: slot.startTime,
            scheduleAt,
            endsAt,
          });
        }
      }
    } else {
      const effectiveEndDate = formEndDateIso || formDateIso;
      let nextDateError = validateDateIsoValue(
        formDateIso,
        todayIso,
        scheduleWindow,
      );
      if (!nextDateError && effectiveEndDate < formDateIso) {
        nextDateError = "A data final não pode ser anterior à data de início.";
      } else if (
        !nextDateError &&
        scheduleWindow?.lastEditableDay &&
        effectiveEndDate > scheduleWindow.lastEditableDay
      ) {
        nextDateError = `A data final deve estar dentro do período liberado (até ${formatIsoDatePtBr(scheduleWindow.lastEditableDay)}).`;
      }
      setDirtyFields((prev) => ({ ...prev, dateIso: true }));
      setFieldErrors((prev) => ({ ...prev, dateIso: nextDateError }));
      if (nextDateError) {
        announce(nextDateError);
        dateInputRef.current?.focus();
        return;
      }

      let nextTimeError = validateTimeValue(formTime);
      if (!nextTimeError && !normalizeWallTime(formEndTime)) {
        nextTimeError = "Informe o horário de término no formato HH:mm.";
      }
      if (
        !nextTimeError &&
        effectiveEndDate === formDateIso &&
        normalizeWallTime(formEndTime) <= normalizeWallTime(formTime)
      ) {
        nextTimeError =
          "No mesmo dia, o horário de término deve ser posterior ao início.";
      }
      setDirtyFields((prev) => ({ ...prev, time: true }));
      setFieldErrors((prev) => ({ ...prev, time: nextTimeError }));
      if (nextTimeError) {
        announce(nextTimeError);
        timeInputRef.current?.focus();
        return;
      }

      const scheduleAt = buildIsoDateTimeInZone(
        formDateIso,
        formTime,
        APP_TIME_ZONE,
      );
      const endsAt = buildIsoDateTimeInZone(
        effectiveEndDate,
        formEndTime,
        APP_TIME_ZONE,
      );
      if (!scheduleAt || !endsAt) {
        const msg = "Não foi possível montar as datas e horários informados.";
        setFieldErrors((prev) => ({ ...prev, dateIso: msg }));
        announce(msg);
        return;
      }
      if (
        scheduleWindow &&
        !isScheduleAtInsideWindow(scheduleAt, scheduleWindow)
      ) {
        const msg = `Data/horário fora do período liberado (até ${formatIsoDatePtBr(scheduleWindow.lastEditableDay)}).`;
        setFieldErrors((prev) => ({ ...prev, dateIso: msg }));
        announce(msg);
        return;
      }
      schedulePairs.push({
        dateIso: formDateIso,
        time: formTime,
        scheduleAt,
        endsAt,
      });
    }

    const nextVolError =
      !isMultiDayForm && formSelfSignup
        ? validateVolunteersNeededValue(formVolunteersNeeded)
        : "";
    setDirtyFields((prev) => ({ ...prev, volunteersNeeded: true }));
    setFieldErrors((prev) => ({ ...prev, volunteersNeeded: nextVolError }));
    if (nextVolError) {
      announce(nextVolError);
      volunteersNeededInputRef.current?.focus();
      return;
    }

    const canAssignSelectedMembers =
      showMemberSelector && !isMultiDayForm && selectedMemberIds.length > 0;
    const unavailablePicks = canAssignSelectedMembers
      ? visibleMembers.filter(
          (member) =>
            selectedMemberIds.includes(member.id) &&
            needsAttention(member.availability),
        )
      : [];
    if (unavailablePicks.length > 0 && !acknowledgedUnavailable) {
      setUnavailablePicksToConfirm(unavailablePicks);
      unavailableDialogRef.current?.showModal();
      return;
    }

    const payloads = [];
    for (const departmentId of resolvedCreateDepartmentIds) {
      for (const pair of schedulePairs) {
        payloads.push({
          departmentId,
          name: targetTitle,
          scheduleAt: pair.scheduleAt,
          endsAt: pair.endsAt,
          description: targetDetails,
          isMultiDay: isMultiDayForm,
          selfSignup: isMultiDayForm ? false : Boolean(formSelfSignup),
          requireCheckInQr: isMultiDayForm
            ? true
            : Boolean(formRequireCheckInQr),
          ...(!isMultiDayForm && formSelfSignup
            ? { volunteersNeeded: Number(formVolunteersNeeded) }
            : {}),
          ...(isRecurringCreate && selectedRecurringEvent
            ? { recurringEventId: selectedRecurringEvent.id }
            : {}),
        });
      }
    }

    setIsSavingSchedule(true);
    const createdIds = [];
    let skippedCount = 0;
    let firstError = "";

    for (const body of payloads) {
      const res = await createSchedule(body);
      if (res.ok && res.data?.id) {
        createdIds.push(res.data.id);
      } else if (res.status === 409) {
        skippedCount += 1;
      } else if (!firstError) {
        firstError = res.error || "Não foi possível criar a(s) escala(s).";
      }
    }

    if (createdIds.length === 0) {
      setIsSavingSchedule(false);
      if (skippedCount > 0 && payloads.length > 1) {
        notifySchedulesChanged();
        await closeAnimatedRightDrawer(dialogRef.current);
        toast.success(
          `Nenhuma escala nova criada (${skippedCount} já existia(m)).`,
        );
        return;
      }
      const msg =
        firstError ||
        (skippedCount > 0
          ? "Já existe uma escala cadastrada para este dia e horário."
          : "Não foi possível criar a(s) escala(s).");
      setDrawerFormError(msg);
      announce(msg);
      return;
    }

    const collectedWarnings = [];
    let assignWarningError = "";
    const assignableSelectedIds = canAssignSelectedMembers
      ? selectedMemberIds.filter((id) =>
          canAssignMemberToSchedule(currentUser, {
            id,
            role: roleByMemberId.get(id),
          }),
        )
      : [];

    if (assignableSelectedIds.length > 0) {
      for (const createdId of createdIds) {
        const assignResults = await Promise.all(
          assignableSelectedIds.map((credentialId) =>
            assignCredentialToSchedule(createdId, credentialId),
          ),
        );
        for (const res of assignResults) {
          if (!res.ok && !assignWarningError) {
            assignWarningError =
              res.error || "Um ou mais membros não puderam ser escalados.";
          } else if (res.ok && Array.isArray(res.data?.warnings)) {
            for (const w of res.data.warnings) {
              if (ASSIGNMENT_WARNING_LABELS[w]) {
                collectedWarnings.push(ASSIGNMENT_WARNING_LABELS[w]);
              }
            }
          }
        }
      }
    }

    setIsSavingSchedule(false);
    notifySchedulesChanged();

    if (assignWarningError) {
      await closeAnimatedRightDrawer(dialogRef.current);
      toast.error(
        `${createdIds.length} ${createdIds.length === 1 ? "escala criada" : "escalas criadas"} para "${targetTitle}", porém: ${assignWarningError}`,
      );
      return;
    }

    const uniqueWarnings = [...new Set(collectedWarnings)];
    const extra = [];
    if (skippedCount > 0) extra.push(`${skippedCount} já existente(s)`);
    if (firstError) extra.push("algumas falharam");
    if (uniqueWarnings.length > 0)
      extra.push(`avisos: ${uniqueWarnings.join(", ")}`);

    await closeDrawerAfterSave(dialogRef.current, {
      label: createdIds.length > 1 ? `${createdIds.length} criadas` : "Salvo",
    });

    if (extra.length > 0) {
      toast.success(
        `${createdIds.length} ${createdIds.length === 1 ? "escala criada" : "escalas criadas"} como rascunho para "${targetTitle}" (${extra.join("; ")}).`,
      );
    }
  };

  const totalCreateCount = useMemo(() => {
    if (isEditing) return 1;
    const deptCount = Math.max(1, resolvedCreateDepartmentIds.length);
    if (!isRecurringCreate) return deptCount;
    return dateSlots.length * timeSlots.length * deptCount;
  }, [
    dateSlots.length,
    isEditing,
    isRecurringCreate,
    resolvedCreateDepartmentIds.length,
    timeSlots.length,
  ]);

  const canSubmitForm =
    !isSavingSchedule &&
    (!isRecurringCreate ||
      (Boolean(selectedRecurringEvent) &&
        resolvedCreateDepartmentIds.length > 0));

  const renderSlotsInputs = () => (
    <>
      <div className={styles.drawerField}>
        <div className={styles.fieldLabelRow}>
          <span className={styles.drawerLabel}>
            {dateSlots.length > 1 ? "Datas" : "Data"}
          </span>
          <span className={styles.requiredTag}>Obrigatório</span>
        </div>

        <div className={styles.slotList}>
          {dateSlots.map((slot, index) => (
            <div key={slot.id} className={styles.slotRow}>
              <input
                ref={(el) => {
                  if (el) {
                    dateSlotInputRefs.current.set(slot.id, el);
                  } else {
                    dateSlotInputRefs.current.delete(slot.id);
                  }
                }}
                type="date"
                aria-label={`Data ${index + 1}`}
                value={slot.value}
                min={todayIso}
                max={scheduleWindow?.lastEditableDay || undefined}
                required
                aria-invalid={fieldErrors.dates ? "true" : "false"}
                aria-describedby={fieldErrors.dates ? datesErrorId : undefined}
                className={`${styles.drawerInput} ${styles.slotInput} ${
                  fieldErrors.dates ? styles.drawerInputError : ""
                }`}
                onChange={(e) =>
                  handleUpdateDateSlot(slot.id, e.currentTarget.value)
                }
              />
              {dateSlots.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remover data ${index + 1}`}
                  title="Remover data"
                  disabled={isSavingSchedule}
                  className={styles.slotRemoveButton}
                  onClick={() => handleRemoveDateSlot(slot.id)}
                >
                  <CloseIcon />
                </button>
              )}
            </div>
          ))}
        </div>

        {fieldErrors.dates && (
          <div id={datesErrorId} className={styles.fieldErrorMsg}>
            <AlertCircleIcon className={styles.fieldErrorIcon} />
            <span>{fieldErrors.dates}</span>
          </div>
        )}

        <button
          type="button"
          disabled={isSavingSchedule || dateSlots.length >= MAX_DATE_SLOTS}
          className={styles.slotAddButton}
          onClick={handleAddDateSlot}
        >
          <PlusIcon />
          <span>Adicionar data</span>
        </button>
      </div>

      <div className={styles.drawerField}>
        <div className={styles.fieldLabelRow}>
          <span className={styles.drawerLabel}>
            {timeSlots.length > 1
              ? "Horários (início – fim)"
              : "Horário (início – fim)"}
          </span>
          <span className={styles.requiredTag}>Obrigatório</span>
        </div>

        <div className={`${styles.slotList} ${styles.slotListStacked}`}>
          {timeSlots.map((slot, index) => (
            <div key={slot.id} className={styles.slotRow}>
              <div
                className={styles.drawerTwoCol}
                style={{ flex: 1, minWidth: 0 }}
              >
                <input
                  ref={(el) => {
                    if (el) {
                      timeSlotInputRefs.current.set(slot.id, el);
                    } else {
                      timeSlotInputRefs.current.delete(slot.id);
                    }
                  }}
                  type="time"
                  aria-label={`Horário início ${index + 1}`}
                  value={slot.value}
                  required
                  aria-invalid={fieldErrors.times ? "true" : "false"}
                  aria-describedby={
                    fieldErrors.times ? timesErrorId : undefined
                  }
                  className={`${styles.drawerInput} ${styles.slotInput} ${
                    fieldErrors.times ? styles.drawerInputError : ""
                  }`}
                  onChange={(e) =>
                    handleUpdateTimeSlot(
                      slot.id,
                      e.currentTarget.value,
                      "value",
                    )
                  }
                />
                <input
                  type="time"
                  aria-label={`Horário término ${index + 1}`}
                  value={slot.endValue ?? ""}
                  required
                  aria-invalid={fieldErrors.times ? "true" : "false"}
                  aria-describedby={
                    fieldErrors.times ? timesErrorId : undefined
                  }
                  className={`${styles.drawerInput} ${styles.slotInput} ${
                    fieldErrors.times ? styles.drawerInputError : ""
                  }`}
                  onChange={(e) =>
                    handleUpdateTimeSlot(
                      slot.id,
                      e.currentTarget.value,
                      "endValue",
                    )
                  }
                />
              </div>
              {timeSlots.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remover horário ${index + 1}`}
                  title="Remover horário"
                  disabled={isSavingSchedule}
                  className={styles.slotRemoveButton}
                  onClick={() => handleRemoveTimeSlot(slot.id)}
                >
                  <CloseIcon />
                </button>
              )}
            </div>
          ))}
        </div>

        {fieldErrors.times && (
          <div id={timesErrorId} className={styles.fieldErrorMsg}>
            <AlertCircleIcon className={styles.fieldErrorIcon} />
            <span>{fieldErrors.times}</span>
          </div>
        )}

        <button
          type="button"
          disabled={isSavingSchedule || timeSlots.length >= MAX_TIME_SLOTS}
          className={styles.slotAddButton}
          onClick={handleAddTimeSlot}
        >
          <PlusIcon />
          <span>Adicionar horário</span>
        </button>
      </div>

      {totalCreateCount > 1 && (
        <div className={styles.slotSummaryNote}>
          <CalendarIcon />
          <span>
            Serão criadas <strong>{totalCreateCount} escalas</strong> (
            {dateSlots.length} {dateSlots.length === 1 ? "data" : "datas"} ×{" "}
            {timeSlots.length} {timeSlots.length === 1 ? "horário" : "horários"}
            {resolvedCreateDepartmentIds.length > 1
              ? ` × ${resolvedCreateDepartmentIds.length} ministérios`
              : ""}
            ).
          </span>
        </div>
      )}
    </>
  );

  const renderSelfSignupSection = () => (
    <div
      className={`${styles.switchCard} ${
        formSelfSignup ? styles.switchCardActive : ""
      }`}
    >
      <div className={styles.switchHeaderRow}>
        <div className={styles.switchLead}>
          <label htmlFor={selfSignupSwitchId} className={styles.switchTitle}>
            Permitir inscrição voluntária
          </label>
          <p className={styles.switchHint}>
            {totalCreateCount > 1 ? (
              <>
                Os próprios membros escolhem se querem entrar. Esta opção será
                aplicada a <strong>todas as {totalCreateCount} escalas</strong>{" "}
                criadas.
              </>
            ) : (
              "Os próprios membros do ministério escolhem se querem entrar nesta escala até completar o número de vagas."
            )}
          </p>
        </div>

        <input
          id={selfSignupSwitchId}
          type="checkbox"
          role="switch"
          name="selfSignup"
          checked={formSelfSignup}
          className={styles.switchInput}
          onChange={(e) => {
            setFormSelfSignup(e.currentTarget.checked);
            if (fieldErrors.volunteersNeeded) {
              setFieldErrors((prev) => ({
                ...prev,
                volunteersNeeded: "",
              }));
            }
          }}
        />
      </div>

      {formSelfSignup && (
        <div className={styles.volunteersNeededBox}>
          <div className={styles.fieldLabelRow}>
            <label
              htmlFor={volunteersNeededInputId}
              className={styles.drawerLabel}
            >
              {totalCreateCount > 1
                ? "Vagas por escala (quantas pessoas podem entrar)"
                : "Quantas pessoas podem entrar na escala"}
            </label>
            <span className={styles.requiredTag}>Obrigatório</span>
          </div>
          <input
            ref={volunteersNeededInputRef}
            id={volunteersNeededInputId}
            name="volunteersNeeded"
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            step={1}
            value={formVolunteersNeeded}
            required
            aria-invalid={fieldErrors.volunteersNeeded ? "true" : "false"}
            aria-describedby={
              fieldErrors.volunteersNeeded ? volunteersNeededErrorId : undefined
            }
            className={`${styles.drawerInput} ${
              fieldErrors.volunteersNeeded ? styles.drawerInputError : ""
            }`}
            onChange={(e) => {
              const nextVal = e.currentTarget.value;
              setFormVolunteersNeeded(nextVal);
              setDirtyFields((prev) => ({
                ...prev,
                volunteersNeeded: true,
              }));
              if (
                fieldErrors.volunteersNeeded &&
                !validateVolunteersNeededValue(nextVal)
              ) {
                setFieldErrors((prev) => ({
                  ...prev,
                  volunteersNeeded: "",
                }));
              }
            }}
            onBlur={() => handleFieldBlur("volunteersNeeded")}
          />
          {fieldErrors.volunteersNeeded && (
            <div id={volunteersNeededErrorId} className={styles.fieldErrorMsg}>
              <AlertCircleIcon className={styles.fieldErrorIcon} />
              <span>{fieldErrors.volunteersNeeded}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderRequireCheckInQrSection = () => (
    <div
      className={`${styles.switchCard} ${
        formRequireCheckInQr ? styles.switchCardActive : ""
      }`}
    >
      <div className={styles.switchHeaderRow}>
        <div className={styles.switchLead}>
          <label
            htmlFor={requireCheckInQrSwitchId}
            className={styles.switchTitle}
          >
            Exigir presença por QR Code
          </label>
          <p className={styles.switchHint}>
            {totalCreateCount > 1 ? (
              <>
                No check-in, os voluntários precisarão ler o QR Code oficial da
                igreja pela câmera do celular. Esta opção será aplicada a{" "}
                <strong>todas as {totalCreateCount} escalas</strong> criadas.
              </>
            ) : (
              "Quando ativado, o check-in exige ler o QR Code para confirmar a presença com a câmera do celular."
            )}
          </p>
        </div>

        <input
          id={requireCheckInQrSwitchId}
          type="checkbox"
          role="switch"
          name="requireCheckInQr"
          checked={formRequireCheckInQr}
          className={styles.switchInput}
          onChange={(e) => setFormRequireCheckInQr(e.currentTarget.checked)}
        />
      </div>
    </div>
  );

  const multiDayHint = () => {
    if (isConvertingToMultiDay && hasAssignedPeople) {
      return "Tire as pessoas escaladas antes de dividir a escala em subescalas.";
    }
    if (isLeavingMultiDay) {
      return "As subescalas desta escala serão canceladas e os escalados, avisados.";
    }
    if (isShrinkingMultiDay) {
      return "Subescalas fora do novo período serão canceladas e os escalados, avisados.";
    }
    if (isMultiDayForm) {
      return "Cada dia ganha subescalas com horário e equipe próprios. A inscrição livre fica desativada.";
    }
    return "Desligado, é uma escala única do início ao fim do período, com a mesma equipe.";
  };

  const renderMultiDaySection = () => (
    <div
      className={`${styles.switchCard} ${
        isMultiDayForm ? styles.switchCardActive : ""
      }`}
    >
      <div className={styles.switchHeaderRow}>
        <div className={styles.switchLead}>
          <label htmlFor={multiDaySwitchId} className={styles.switchTitle}>
            Dividir em subescalas por dia
          </label>
          <p className={styles.switchHint}>{multiDayHint()}</p>
        </div>

        <input
          id={multiDaySwitchId}
          type="checkbox"
          role="switch"
          name="isMultiDay"
          checked={formMultiDay}
          disabled={isSavingSchedule}
          className={styles.switchInput}
          onChange={(e) => {
            setFormMultiDay(e.currentTarget.checked);
            if (fieldErrors.dateIso) {
              setFieldErrors((prev) => ({ ...prev, dateIso: "" }));
            }
            if (drawerFormError) setDrawerFormError("");
          }}
        />
      </div>
    </div>
  );

  const renderMemberSelectorSection = () => {
    if (isMultiDayForm) {
      return (
        <p className={styles.recurringEmptyNote}>
          Evento de vários dias: após salvar, adicione as subescalas de cada dia
          com seus respectivos horários e membros diretamente no card do evento.
        </p>
      );
    }

    if (formSelfSignup) return null;

    if (isMultiDate) {
      return (
        <p className={styles.recurringEmptyNote}>
          Com várias datas selecionadas, você poderá escalar a equipe em cada
          dia depois ou ativar a inscrição voluntária acima.
        </p>
      );
    }

    if (
      !isEditing &&
      isRecurringCreate &&
      selectedRecurringEvent &&
      resolvedCreateDepartmentIds.length > 1
    ) {
      return (
        <p className={styles.recurringEmptyNote}>
          Para escalar membros já na criação, selecione um único ministério
          acima.
        </p>
      );
    }

    if (!showMemberSelector) return null;

    return (
      <fieldset className={styles.memberFieldset}>
        <legend className={styles.fieldsetLegendRow}>
          <span>Membro(s) escalado(s)</span>
          <span className={styles.optionalTag}>Opcional</span>
        </legend>

        {!isEditing && isMultiTime && (
          <p className={styles.switchHint}>
            Opcional: os membros selecionados serão escalados nos{" "}
            {timeSlots.length} horários escolhidos deste dia.
          </p>
        )}

        {isLoadingAvailableMembers ? (
          <p className={styles.recurringEmptyNote}>
            Verificando disponibilidade dos membros...
          </p>
        ) : visibleMembers.length === 0 ? (
          <p className={styles.recurringEmptyNote}>
            Nenhum membro elegível disponível neste ministério ainda.
          </p>
        ) : (
          <div className={styles.memberSelectorGrid}>
            {visibleMembers.map((member) => {
              const isSelected = selectedMemberIds.includes(member.id);
              const leavesOnSave =
                isMovingSchedule &&
                isSelected &&
                assignedMemberIds.has(member.id);

              return (
                <MemberOptionCard
                  key={member.id}
                  name="selectedMembers"
                  value={member.id}
                  initials={member.initials}
                  displayName={member.name}
                  handle={member.handle}
                  availability={member.availability}
                  checked={isSelected}
                  conflictTag={
                    leavesOnSave ? "Sai da escala ao salvar" : undefined
                  }
                  onChange={() => handleToggleMember(member)}
                />
              );
            })}
          </div>
        )}
      </fieldset>
    );
  };

  return (
    <dialog
      ref={dialogRef}
      data-side-drawer="right"
      aria-labelledby={drawerTitleId}
      className={styles.scheduleDrawer}
      onCancel={(eventObj) => {
        if (eventObj.cancelable) {
          eventObj.preventDefault();
          if (!isSavingSchedule) {
            closeAnimatedRightDrawer(dialogRef.current);
          }
        }
      }}
      onClose={handleDialogClose}
    >
      <div className="visually-hidden" aria-live="polite" role="status">
        {liveAnnouncement}
      </div>

      <div className={formStyles.header}>
        <button
          type="button"
          aria-label="Fechar formulário de escala"
          disabled={isSavingSchedule}
          className={actionStyles.closeButton}
          onClick={() => closeAnimatedRightDrawer(dialogRef.current)}
        >
          <CloseIcon />
        </button>

        <h2 id={drawerTitleId} className={actionStyles.title}>
          {isEditing
            ? "Editar escala"
            : isRecurringCreate || totalCreateCount > 1
              ? "Adicionar escalas"
              : "Adicionar à escala"}
        </h2>
        {!isEditing && scheduleWindow?.lastEditableDay && (
          <p className={formStyles.windowNote}>
            Criação liberada até{" "}
            {formatIsoDatePtBr(scheduleWindow.lastEditableDay)}
          </p>
        )}
      </div>

      <form
        className={styles.scheduleDrawerForm}
        noValidate
        onSubmit={handleScheduleSubmit}
      >
        <div className={styles.scheduleDrawerBody}>
          {!isEditing && (
            <div
              className={styles.modeSegmentGroup}
              role="group"
              aria-label="Tipo de agendamento"
            >
              <button
                type="button"
                aria-pressed={scheduleMode === "specific"}
                disabled={isSavingSchedule}
                className={`${styles.modeSegmentButton} ${
                  scheduleMode === "specific" ? styles.modeSegmentActive : ""
                }`}
                onClick={handleSwitchToSpecificMode}
              >
                <CalendarIcon />
                <span>Data específica</span>
              </button>
              <button
                type="button"
                aria-pressed={scheduleMode === "recurring"}
                disabled={isSavingSchedule}
                className={`${styles.modeSegmentButton} ${
                  scheduleMode === "recurring" ? styles.modeSegmentActive : ""
                }`}
                onClick={handleSwitchToRecurringMode}
              >
                <ChurchIcon />
                <span>Culto modelo</span>
              </button>
            </div>
          )}

          {isRecurringCreate ? (
            <>
              <div className={styles.drawerField}>
                <div className={styles.fieldLabelRow}>
                  <label
                    htmlFor={recurringSelectId}
                    className={styles.drawerLabel}
                  >
                    Culto modelo
                  </label>
                  <span className={styles.requiredTag}>Obrigatório</span>
                </div>
                {selectableRecurringEvents.length > 0 ? (
                  <>
                    <select
                      ref={recurringSelectRef}
                      id={recurringSelectId}
                      name="recurringTemplate"
                      value={selectedRecurringId}
                      required
                      aria-invalid={recurringError ? "true" : "false"}
                      aria-describedby={
                        recurringError ? recurringErrorId : undefined
                      }
                      className={`${styles.drawerSelect} ${
                        recurringError ? styles.drawerInputError : ""
                      }`}
                      onChange={(e) =>
                        applyRecurringSelection(e.currentTarget.value)
                      }
                    >
                      <option value="" disabled>
                        Selecione um culto modelo...
                      </option>
                      {selectableRecurringEvents.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} — {item.weekday} (
                          {Array.isArray(item.slots) && item.slots.length > 0
                            ? item.slots
                                .map((s) => `${s.startTime}–${s.endTime}`)
                                .join(", ")
                            : (item.times || [item.time]).join(", ")}
                          )
                        </option>
                      ))}
                    </select>
                    {recurringError && (
                      <div
                        id={recurringErrorId}
                        className={styles.fieldErrorMsg}
                      >
                        <AlertCircleIcon className={styles.fieldErrorIcon} />
                        <span>{recurringError}</span>
                      </div>
                    )}
                  </>
                ) : (
                  <p className={styles.recurringEmptyNote}>
                    Nenhum culto modelo disponível. Cadastre modelos na aba
                    Cultos modelos para reutilizá-los ao criar escalas.
                  </p>
                )}
              </div>

              {selectedRecurringEvent && (
                <>
                  <div className={styles.drawerField}>
                    <div className={styles.fieldLabelRow}>
                      {isRecurringMinistryLocked ? (
                        <span className={styles.drawerLabel}>Ministério</span>
                      ) : (
                        <label
                          htmlFor={recurringMinistrySelectId}
                          className={styles.drawerLabel}
                        >
                          Ministério
                        </label>
                      )}
                      <span
                        className={
                          isRecurringMinistryLocked
                            ? styles.optionalTag
                            : styles.requiredTag
                        }
                      >
                        {isRecurringMinistryLocked
                          ? "Somente leitura"
                          : "Obrigatório"}
                      </span>
                    </div>

                    {isRecurringMinistryLocked ? (
                      <div className={styles.readonlyScopeBox}>
                        <strong className={styles.readonlyScopeValue}>
                          {availableRecurringDepartments[0]?.name ||
                            "Nenhum ministério disponível"}
                        </strong>
                      </div>
                    ) : (
                      <select
                        id={recurringMinistrySelectId}
                        name="recurringMinistry"
                        value={recurringTargetDeptId}
                        className={styles.drawerSelect}
                        onChange={(e) => {
                          setRecurringTargetDeptId(e.currentTarget.value);
                          setSelectedMemberIds([]);
                        }}
                      >
                        <option value="all">
                          {selectedRecurringEvent.isGeneral
                            ? userIsAdmin
                              ? "Todos os ministérios"
                              : "Todos os meus ministérios"
                            : availableRecurringDepartments.length === 1
                              ? availableRecurringDepartments[0].name
                              : `Todos do modelo (${availableRecurringDepartments.length})`}
                        </option>
                        {availableRecurringDepartments.length > 1 &&
                          availableRecurringDepartments.map((dept) => (
                            <option key={dept.id} value={dept.id}>
                              {dept.name}
                            </option>
                          ))}
                      </select>
                    )}
                  </div>

                  {renderSlotsInputs()}
                  {renderSelfSignupSection()}
                  {renderRequireCheckInQrSection()}
                  {renderMemberSelectorSection()}
                </>
              )}
            </>
          ) : (
            <>
              <div className={styles.drawerField}>
                <div className={styles.fieldLabelRow}>
                  <label
                    htmlFor={drawerTitleInputId}
                    className={styles.drawerLabel}
                  >
                    Nome do evento
                  </label>
                  <span className={styles.requiredTag}>Obrigatório</span>
                </div>
                <input
                  ref={titleInputRef}
                  id={drawerTitleInputId}
                  name="title"
                  type="text"
                  value={formTitle}
                  placeholder="Ex.: Culto de Celebração"
                  required
                  minLength={2}
                  maxLength={80}
                  aria-invalid={fieldErrors.title ? "true" : "false"}
                  aria-describedby={
                    fieldErrors.title ? drawerTitleErrorId : undefined
                  }
                  className={`${styles.drawerInput} ${
                    fieldErrors.title ? styles.drawerInputError : ""
                  }`}
                  onChange={(e) => {
                    const val = e.currentTarget.value;
                    setFormTitle(val);
                    setDirtyFields((prev) => ({ ...prev, title: true }));
                    if (fieldErrors.title && !validateTitleValue(val)) {
                      setFieldErrors((prev) => ({ ...prev, title: "" }));
                    }
                  }}
                  onBlur={() => handleFieldBlur("title")}
                />
                {fieldErrors.title && (
                  <div id={drawerTitleErrorId} className={styles.fieldErrorMsg}>
                    <AlertCircleIcon className={styles.fieldErrorIcon} />
                    <span>{fieldErrors.title}</span>
                  </div>
                )}
              </div>

              <div className={styles.drawerTwoCol}>
                <div className={styles.drawerField}>
                  <div className={styles.fieldLabelRow}>
                    <label
                      htmlFor={drawerDateInputId}
                      className={styles.drawerLabel}
                    >
                      Data início
                    </label>
                    <span
                      className={
                        isFromAgenda ? styles.optionalTag : styles.requiredTag
                      }
                    >
                      {isFromAgenda ? "Somente leitura" : "Obrigatório"}
                    </span>
                  </div>
                  <input
                    ref={dateInputRef}
                    id={drawerDateInputId}
                    name="dateIso"
                    type="date"
                    value={isFromAgenda ? event.dateIso : formDateIso}
                    min={isEditing ? undefined : todayIso}
                    max={scheduleWindow?.lastEditableDay || undefined}
                    required={!isFromAgenda}
                    disabled={isFromAgenda || isSavingSchedule}
                    title={
                      isFromAgenda
                        ? "A data de escalas da Agenda Anual só pode ser alterada na aba Agenda."
                        : undefined
                    }
                    aria-invalid={fieldErrors.dateIso ? "true" : "false"}
                    aria-describedby={
                      fieldErrors.dateIso ? drawerDateErrorId : undefined
                    }
                    className={`${styles.drawerInput} ${
                      fieldErrors.dateIso ? styles.drawerInputError : ""
                    }`}
                    onChange={(e) => {
                      if (isFromAgenda) return;
                      handleSpecificStartDateChange(e.currentTarget.value);
                    }}
                    onBlur={() => {
                      if (!isFromAgenda) handleFieldBlur("dateIso");
                    }}
                  />
                </div>

                {!isRecurringCreate && (
                  <div className={styles.drawerField}>
                    <div className={styles.fieldLabelRow}>
                      <label
                        htmlFor={drawerEndDateInputId}
                        className={styles.drawerLabel}
                      >
                        Data fim
                      </label>
                      <span
                        className={
                          isFromAgenda ? styles.optionalTag : styles.requiredTag
                        }
                      >
                        {isFromAgenda ? "Somente leitura" : "Obrigatório"}
                      </span>
                    </div>
                    <input
                      ref={endDateInputRef}
                      id={drawerEndDateInputId}
                      name="endDateIso"
                      type="date"
                      value={
                        isFromAgenda
                          ? event.endDateIso || event.dateIso
                          : formEndDateIso
                      }
                      min={formDateIso || (isEditing ? undefined : todayIso)}
                      max={scheduleWindow?.lastEditableDay || undefined}
                      required={!isFromAgenda}
                      disabled={isFromAgenda || isSavingSchedule}
                      aria-invalid={fieldErrors.dateIso ? "true" : "false"}
                      className={`${styles.drawerInput} ${
                        fieldErrors.dateIso ? styles.drawerInputError : ""
                      }`}
                      onChange={(e) => {
                        if (isFromAgenda) return;
                        handleSpecificEndDateChange(e.currentTarget.value);
                      }}
                    />
                  </div>
                )}
              </div>

              {fieldErrors.dateIso && (
                <div id={drawerDateErrorId} className={styles.fieldErrorMsg}>
                  <AlertCircleIcon className={styles.fieldErrorIcon} />
                  <span>{fieldErrors.dateIso}</span>
                </div>
              )}

              <div className={styles.drawerTwoCol}>
                <div className={styles.drawerField}>
                  <div className={styles.fieldLabelRow}>
                    <label
                      htmlFor={drawerTimeInputId}
                      className={styles.drawerLabel}
                    >
                      Horário início
                    </label>
                    <span className={styles.requiredTag}>Obrigatório</span>
                  </div>
                  <input
                    ref={timeInputRef}
                    id={drawerTimeInputId}
                    name="time"
                    type="time"
                    value={formTime}
                    required
                    aria-invalid={fieldErrors.time ? "true" : "false"}
                    aria-describedby={
                      fieldErrors.time ? drawerTimeErrorId : undefined
                    }
                    className={`${styles.drawerInput} ${
                      fieldErrors.time ? styles.drawerInputError : ""
                    }`}
                    onChange={(e) =>
                      handleSpecificStartTimeChange(e.currentTarget.value)
                    }
                    onBlur={() => handleFieldBlur("time")}
                  />
                </div>

                <div className={styles.drawerField}>
                  <div className={styles.fieldLabelRow}>
                    <label
                      htmlFor={drawerEndTimeInputId}
                      className={styles.drawerLabel}
                    >
                      Horário fim
                    </label>
                    <span className={styles.requiredTag}>Obrigatório</span>
                  </div>
                  <input
                    ref={endTimeInputRef}
                    id={drawerEndTimeInputId}
                    name="endTime"
                    type="time"
                    value={formEndTime}
                    required
                    aria-invalid={fieldErrors.time ? "true" : "false"}
                    aria-describedby={
                      fieldErrors.time ? drawerTimeErrorId : undefined
                    }
                    className={`${styles.drawerInput} ${
                      fieldErrors.time ? styles.drawerInputError : ""
                    }`}
                    onChange={(e) =>
                      handleSpecificEndTimeChange(e.currentTarget.value)
                    }
                  />
                </div>
              </div>

              {fieldErrors.time && (
                <div id={drawerTimeErrorId} className={styles.fieldErrorMsg}>
                  <AlertCircleIcon className={styles.fieldErrorIcon} />
                  <span>{fieldErrors.time}</span>
                </div>
              )}

              {spansSeveralDays && renderMultiDaySection()}

              {isFromAgenda && (
                <p className={styles.switchHint}>
                  Escala vinculada à Agenda Anual
                  {event?.agendaSlot ? ` (evento às ${event.agendaSlot})` : ""}.
                  A data só pode ser alterada na aba Agenda.
                </p>
              )}

              <div className={styles.drawerField}>
                <div className={styles.fieldLabelRow}>
                  {isSpecificMinistryLocked ? (
                    <span className={styles.drawerLabel}>Ministério</span>
                  ) : (
                    <label
                      htmlFor={drawerMinistrySelectId}
                      className={styles.drawerLabel}
                    >
                      Ministério
                    </label>
                  )}
                  <span
                    className={
                      isSpecificMinistryLocked
                        ? styles.optionalTag
                        : styles.requiredTag
                    }
                  >
                    {isSpecificMinistryLocked
                      ? "Somente leitura"
                      : "Obrigatório"}
                  </span>
                </div>

                {isSpecificMinistryLocked ? (
                  <div className={styles.readonlyScopeBox}>
                    <strong className={styles.readonlyScopeValue}>
                      {assignableDepartments.find(
                        (d) => d.id === effectiveFormMinistryId,
                      )?.name ||
                        activeDepartment?.name ||
                        event?.ministryName ||
                        "Nenhum ministério vinculado"}
                    </strong>
                  </div>
                ) : (
                  <select
                    id={drawerMinistrySelectId}
                    name="ministryId"
                    value={formMinistryId}
                    required
                    className={styles.drawerSelect}
                    onChange={(e) => {
                      setFormMinistryId(e.currentTarget.value);
                      setSelectedMemberIds([]);
                    }}
                  >
                    {assignableDepartments.length === 0 ? (
                      <option value="">Nenhum ministério disponível</option>
                    ) : (
                      assignableDepartments.map((ministry) => (
                        <option key={ministry.id} value={ministry.id}>
                          {ministry.name}
                        </option>
                      ))
                    )}
                  </select>
                )}
              </div>

              {!isMultiDayForm && renderSelfSignupSection()}
              {!isMultiDayForm && renderRequireCheckInQrSection()}
              {renderMemberSelectorSection()}

              <div className={styles.drawerField}>
                <div className={styles.fieldLabelRow}>
                  <label
                    htmlFor={drawerDetailsInputId}
                    className={styles.drawerLabel}
                  >
                    Detalhes
                  </label>
                  <span className={styles.optionalTag}>Opcional</span>
                </div>
                <textarea
                  id={drawerDetailsInputId}
                  name="details"
                  rows={3}
                  value={formDetails}
                  maxLength={255}
                  placeholder="Orientações técnicas, horário de chegada..."
                  className={styles.drawerTextarea}
                  onChange={(e) => setFormDetails(e.currentTarget.value)}
                />
              </div>
            </>
          )}

          {drawerFormError && (
            <div className={styles.formBannerError} role="alert">
              <AlertCircleIcon className={styles.fieldErrorIcon} />
              <span>{drawerFormError}</span>
            </div>
          )}
        </div>

        <div className={`${formStyles.footer} ${saveFooterClassName}`}>
          <button
            type="button"
            disabled={isSavingSchedule}
            className={actionStyles.cancelButton}
            onClick={() => closeAnimatedRightDrawer(dialogRef.current)}
          >
            Cancelar
          </button>
          <SaveButton
            isSaving={isSavingSchedule}
            disabled={!canSubmitForm}
            className={actionStyles.confirmButton}
          >
            <span>
              {isEditing
                ? "Salvar alterações"
                : totalCreateCount > 1
                  ? `Criar ${totalCreateCount} rascunhos`
                  : "Salvar rascunho"}
            </span>
          </SaveButton>
        </div>
      </form>

      <ActionDialog
        dialogRef={unavailableDialogRef}
        tone="warning"
        icon={<AlertTriangleIcon />}
        title="Confirmar escalação?"
        subject={
          unavailablePicksToConfirm.length === 1
            ? "Vale conversar com essa pessoa antes"
            : "Vale conversar com essas pessoas antes"
        }
        facts={unavailablePicksToConfirm.map((member) => ({
          icon: isUnavailableMember(member.availability) ? (
            <CalendarXIcon />
          ) : (
            <ChurchIcon />
          ),
          text: (
            <>
              <strong>{member.name}</strong>{" "}
              {attentionReasons(member.availability).join(" e ")}
            </>
          ),
        }))}
        cancelLabel="Voltar e revisar"
        confirmLabel="Salvar mesmo assim"
        onConfirm={(event) => {
          event.preventDefault();
          unavailableDialogRef.current?.close();
          handleScheduleSubmit(null, { acknowledgedUnavailable: true });
        }}
        onClose={() => setUnavailablePicksToConfirm([])}
      />
    </dialog>
  );
}
