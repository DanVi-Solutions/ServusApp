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
  CalendarXIcon,
  CheckIcon,
  ChurchIcon,
  ClockIcon,
  CloseIcon,
  PlusIcon,
} from "@/components/ui/icons";
import { addDaysIso } from "@/features/agenda/utils/agendaDates";
import {
  assignCredentialToSchedule,
  createSubSchedule,
  getScheduleCandidates,
  getScheduleWindow,
  unassignCredentialFromSchedule,
  updateSchedule,
} from "@/features/schedules/services/schedulesService";
import {
  APP_TIME_ZONE,
  buildIsoDateTimeInZone,
  enumerateDatesBetween,
  formatIsoDatePtBr,
  getTodayIsoInZone,
  getWeekdayIndex,
  isScheduleAtInsideWindow,
  normalizeWallTime,
  WEEKDAY_FULL_PT,
} from "@/features/schedules/utils/scheduleDates";
import {
  ASSIGNMENT_WARNING_LABELS,
  attentionReasons,
  availabilityRank,
  describeRemovedAssignees,
  isBookedNearby,
  isUnavailableMember,
  needsAttention,
} from "@/features/schedules/utils/candidateAvailability";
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
} from "@/lib/roles";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import { MemberOptionCard } from "./MemberOptionCard";
import styles from "./MonthlyScheduleView.module.css";

const CANDIDATES_DEBOUNCE = 300;

function validateVolunteersNeededValue(value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) {
    return "Informe quantas pessoas podem se inscrever nesta subescala.";
  }
  const num = Number(trimmed);
  if (!Number.isInteger(num) || num < 1 || num > 100) {
    return "Informe um número inteiro entre 1 e 100 pessoas.";
  }
  return "";
}

export function SubScheduleFormDrawer({
  mode = "create",
  parentSchedule,
  subSchedule = null,
  existingSubSchedules = [],
  scheduleWindow: initialScheduleWindow = null,
  onClose,
}) {
  const { participants, currentUser, notifySchedulesChanged } =
    usePrivateWorkspace();
  const toast = useToast();

  const isEditing = mode === "edit" && Boolean(subSchedule);
  const todayIso = useMemo(() => getTodayIsoInZone(APP_TIME_ZONE), []);
  const parentDateIso = parentSchedule?.dateIso || "";
  const parentEndDateIso = parentSchedule?.endDateIso || parentDateIso;
  const parentDays = useMemo(() => {
    if (!parentDateIso) return [];
    return enumerateDatesBetween(parentDateIso, parentEndDateIso);
  }, [parentDateIso, parentEndDateIso]);

  const drawerTitleId = useId();
  const daySelectId = useId();
  const timeInputId = useId();
  const dayErrorId = useId();
  const timeErrorId = useId();
  const selfSignupSwitchId = useId();
  const requireCheckInQrSwitchId = useId();
  const volunteersNeededInputId = useId();
  const volunteersNeededErrorId = useId();
  const detailsInputId = useId();

  const dialogRef = useRef(null);
  const timeInputRef = useRef(null);
  const volunteersNeededInputRef = useRef(null);
  const unavailableDialogRef = useRef(null);
  const announceTimerRef = useRef(null);
  const isCleaningUpRef = useRef(false);

  const [scheduleWindow, setScheduleWindow] = useState(initialScheduleWindow);

  const subScheduleId = subSchedule?.id || "";
  const subScheduleDateIso = subSchedule?.dateIso || "";

  const defaultDayIso = useMemo(() => {
    if (isEditing && subScheduleDateIso) return subScheduleDateIso;
    const upcoming = parentDays.find((day) => day >= todayIso);
    return upcoming || parentDays[0] || "";
  }, [isEditing, parentDays, subScheduleDateIso, todayIso]);

  const initialDaySubCount = useMemo(
    () =>
      existingSubSchedules.filter(
        (sub) => sub.dateIso === defaultDayIso && sub.id !== subScheduleId,
      ).length,
    [defaultDayIso, existingSubSchedules, subScheduleId],
  );

  const [dayIso, setDayIso] = useState(defaultDayIso);
  const [startTime, setStartTime] = useState(() => {
    if (isEditing) return subSchedule?.time || parentSchedule?.time || "08:00";
    return defaultDayIso === parentDateIso && initialDaySubCount === 0
      ? parentSchedule?.time || ""
      : "";
  });
  const [timeTouched, setTimeTouched] = useState(() => isEditing);
  const [formSelfSignup, setFormSelfSignup] = useState(() =>
    isEditing ? Boolean(subSchedule?.selfSignup) : false,
  );
  const [formRequireCheckInQr, setFormRequireCheckInQr] = useState(() =>
    isEditing ? subSchedule?.requireCheckInQr !== false : true,
  );
  const [formVolunteersNeeded, setFormVolunteersNeeded] = useState(() =>
    isEditing && subSchedule?.volunteersNeeded
      ? String(subSchedule.volunteersNeeded)
      : "1",
  );
  const [pickedMemberIds, setPickedMemberIds] = useState(() =>
    isEditing
      ? (subSchedule?.assignments || []).map((person) => person.memberId)
      : [],
  );
  const [formDetails, setFormDetails] = useState(() =>
    isEditing ? subSchedule?.details || subSchedule?.description || "" : "",
  );
  const [availableMemberMeta, setAvailableMemberMeta] = useState({});
  const [isLoadingAvailableMembers, setIsLoadingAvailableMembers] =
    useState(false);
  const [unavailablePicksToConfirm, setUnavailablePicksToConfirm] = useState(
    [],
  );

  const [dayError, setDayError] = useState("");
  const [timeError, setTimeError] = useState("");
  const [volunteersError, setVolunteersError] = useState("");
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
      timeInputRef.current?.focus();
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

  const siblingsOnSelectedDay = useMemo(
    () =>
      existingSubSchedules
        .filter((sub) => sub.dateIso === dayIso && sub.id !== subScheduleId)
        .sort((a, b) => (a.time || "").localeCompare(b.time || "")),
    [dayIso, existingSubSchedules, subScheduleId],
  );

  const normalizedStart = normalizeWallTime(startTime);

  const previewEndInfo = useMemo(() => {
    if (!dayIso || !normalizedStart || !parentSchedule) {
      return { endsAtIso: "", note: "" };
    }
    const nextSibling = siblingsOnSelectedDay.find(
      (sub) => (sub.time || "") > normalizedStart,
    );
    if (nextSibling) {
      return {
        endsAtIso: nextSibling.scheduleAt,
        note: `Término automático às ${nextSibling.time} (até a próxima subescala do dia).`,
      };
    }
    const isLastParentDay = dayIso === parentSchedule.endDateIso;
    if (isLastParentDay && parentSchedule.endTime) {
      return {
        endsAtIso:
          parentSchedule.endsAt ||
          buildIsoDateTimeInZone(dayIso, parentSchedule.endTime, APP_TIME_ZONE),
        note: `Término automático às ${parentSchedule.endTime} (encerramento do evento).`,
      };
    }
    return {
      endsAtIso: buildIsoDateTimeInZone(
        addDaysIso(dayIso, 1),
        "00:00",
        APP_TIME_ZONE,
      ),
      note: "",
    };
  }, [dayIso, normalizedStart, parentSchedule, siblingsOnSelectedDay]);

  const candidateScheduleAt = useMemo(() => {
    if (!dayIso || !normalizedStart) return "";
    return buildIsoDateTimeInZone(dayIso, normalizedStart, APP_TIME_ZONE);
  }, [dayIso, normalizedStart]);

  const departmentId = parentSchedule?.ministryId || "";
  const editingId = isEditing ? subSchedule?.id : undefined;

  useEffect(() => {
    if (
      formSelfSignup ||
      !departmentId ||
      !candidateScheduleAt ||
      !previewEndInfo.endsAtIso
    ) {
      return undefined;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      setIsLoadingAvailableMembers(true);
      const res = await getScheduleCandidates({
        departmentId,
        scheduleAt: candidateScheduleAt,
        endsAt: previewEndInfo.endsAtIso,
        scheduleId: editingId,
      });
      if (!active) return;
      setIsLoadingAvailableMembers(false);
      if (!res.ok || !Array.isArray(res.data)) return;
      const byId = {};
      for (const item of res.data) {
        if (item?.credential?.id) {
          byId[item.credential.id] = item;
        }
      }
      setAvailableMemberMeta(byId);
    }, CANDIDATES_DEBOUNCE);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    candidateScheduleAt,
    departmentId,
    editingId,
    formSelfSignup,
    previewEndInfo.endsAtIso,
  ]);

  const assignedMemberIds = useMemo(
    () =>
      new Set(
        isEditing && subSchedule
          ? (subSchedule.assignments || []).map((person) => person.memberId)
          : [],
      ),
    [isEditing, subSchedule],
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
    return map;
  }, [availableMemberMeta, participants]);

  const visibleMembers = useMemo(() => {
    if (!departmentId) return [];
    const activeInDept = participants.filter(
      (member) =>
        member.status !== CREDENTIAL_STATUS.INACTIVE &&
        member.departmentIds?.includes(departmentId) &&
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
    if (isEditing && subSchedule) {
      for (const asg of subSchedule.assignments || []) {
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
    departmentId,
    isEditing,
    participants,
    roleByMemberId,
    subSchedule,
  ]);

  const isMovingTime =
    isEditing &&
    subSchedule &&
    (dayIso !== subSchedule.dateIso || normalizedStart !== subSchedule.time);

  const handleDayChange = (nextDay) => {
    setDayIso(nextDay);
    setDayError("");
    setTimeError("");
    setFormError("");
    if (!isEditing) {
      const daySiblings = existingSubSchedules.filter(
        (sub) => sub.dateIso === nextDay,
      );
      if (nextDay === parentDateIso && daySiblings.length === 0) {
        setStartTime(parentSchedule?.time || "");
        setTimeTouched(false);
      } else if (!timeTouched) {
        setStartTime("");
      }
    }
  };

  const handleToggleMember = (member) => {
    setPickedMemberIds((prev) =>
      prev.includes(member.id)
        ? prev.filter((id) => id !== member.id)
        : [...prev, member.id],
    );
  };

  const handleSubmit = async (
    submitEvent,
    { acknowledgedUnavailable = false } = {},
  ) => {
    submitEvent?.preventDefault();
    if (isSaving || !parentSchedule) return;

    setFormError("");

    let nextDayError = "";
    if (!dayIso || !parentDays.includes(dayIso)) {
      nextDayError = "Selecione um dia dentro do período do evento.";
    }

    let nextTimeError = "";
    if (!normalizedStart) {
      nextTimeError = "Informe o horário de início no formato HH:mm.";
    } else if (
      dayIso === parentSchedule.dateIso &&
      parentSchedule.time &&
      normalizedStart < parentSchedule.time
    ) {
      nextTimeError = `No primeiro dia, o horário não pode ser antes de ${parentSchedule.time}.`;
    } else if (
      dayIso === parentSchedule.endDateIso &&
      parentSchedule.endTime &&
      normalizedStart >= parentSchedule.endTime
    ) {
      nextTimeError = `No último dia, o horário deve ser antes de ${parentSchedule.endTime}.`;
    } else if (
      siblingsOnSelectedDay.some((sub) => sub.time === normalizedStart)
    ) {
      nextTimeError = `Já existe uma subescala às ${normalizedStart} neste dia.`;
    }

    const scheduleAt =
      !nextDayError && !nextTimeError
        ? buildIsoDateTimeInZone(dayIso, normalizedStart, APP_TIME_ZONE)
        : "";
    if (!nextDayError && !nextTimeError) {
      if (!scheduleAt) {
        nextTimeError =
          "Não foi possível montar a data e o horário informados.";
      } else if (
        scheduleWindow &&
        !isScheduleAtInsideWindow(scheduleAt, scheduleWindow)
      ) {
        nextTimeError = `Horário fora do período liberado (até ${formatIsoDatePtBr(scheduleWindow.lastEditableDay)}).`;
      }
    }

    const nextVolError = formSelfSignup
      ? validateVolunteersNeededValue(formVolunteersNeeded)
      : "";

    setDayError(nextDayError);
    setTimeError(nextTimeError);
    setVolunteersError(nextVolError);

    if (nextDayError) {
      announce(nextDayError);
      return;
    }
    if (nextTimeError) {
      announce(nextTimeError);
      timeInputRef.current?.focus();
      return;
    }
    if (nextVolError) {
      announce(nextVolError);
      volunteersNeededInputRef.current?.focus();
      return;
    }

    const alreadyAssignedIds = new Set(
      isEditing
        ? (subSchedule?.assignments || []).map((person) => person.memberId)
        : [],
    );
    const unavailablePicks = formSelfSignup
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

    const trimmedDetails = formDetails.trim();
    setIsSaving(true);

    if (isEditing && subSchedule) {
      const patch = {};
      const prevScheduleAt = buildIsoDateTimeInZone(
        subSchedule.dateIso,
        subSchedule.time,
        APP_TIME_ZONE,
      );
      if (scheduleAt !== prevScheduleAt) {
        patch.scheduleAt = scheduleAt;
      }
      if (trimmedDetails !== (subSchedule.details || "").trim()) {
        patch.description = trimmedDetails || null;
      }
      if (formSelfSignup !== Boolean(subSchedule.selfSignup)) {
        patch.selfSignup = formSelfSignup;
        patch.volunteersNeeded = formSelfSignup
          ? Number(formVolunteersNeeded)
          : null;
      } else if (
        formSelfSignup &&
        Number(formVolunteersNeeded) !== subSchedule.volunteersNeeded
      ) {
        patch.volunteersNeeded = Number(formVolunteersNeeded);
      }
      if (formRequireCheckInQr !== (subSchedule.requireCheckInQr !== false)) {
        patch.requireCheckInQr = formRequireCheckInQr;
      }

      let removedAssignees = [];
      if (Object.keys(patch).length > 0) {
        const updateRes = await updateSchedule(subSchedule.id, patch);
        if (!updateRes.ok) {
          setIsSaving(false);
          const msg = updateRes.error || "Não foi possível salvar a subescala.";
          setFormError(msg);
          announce(msg);
          return;
        }
        removedAssignees = updateRes.data?.removedAssignees ?? [];
      }

      const collectedWarnings = [];
      let assignmentError = "";
      const removedIds = new Set(
        removedAssignees.map((removed) => removed.credential.id),
      );

      if (!formSelfSignup) {
        const currentIds = new Set(
          (subSchedule.assignments || [])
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
            assignCredentialToSchedule(subSchedule.id, credentialId),
          ),
          ...toRemove.map((credentialId) =>
            unassignCredentialFromSchedule(subSchedule.id, credentialId),
          ),
        ];
        if (ops.length > 0) {
          const results = await Promise.all(ops);
          for (const res of results) {
            if (!res.ok && !assignmentError) {
              assignmentError =
                res.error || "Falha ao atualizar membros da subescala.";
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

      setIsSaving(false);
      if (assignmentError) {
        notifySchedulesChanged();
        setFormError(assignmentError);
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
        toast.success(`Subescala atualizada. ${notes.join(" ")}`);
      }
      return;
    }

    const createRes = await createSubSchedule(parentSchedule.id, {
      scheduleAt,
      description: trimmedDetails,
      selfSignup: Boolean(formSelfSignup),
      requireCheckInQr: Boolean(formRequireCheckInQr),
      ...(formSelfSignup
        ? { volunteersNeeded: Number(formVolunteersNeeded) }
        : {}),
    });

    if (!createRes.ok || !createRes.data?.id) {
      setIsSaving(false);
      const msg = createRes.error || "Não foi possível criar a subescala.";
      setFormError(msg);
      announce(msg);
      return;
    }

    const createdId = createRes.data.id;
    const collectedWarnings = [];
    let assignWarningError = "";
    const assignableSelected = !formSelfSignup
      ? selectedMemberIds.filter((id) =>
          canAssignMemberToSchedule(currentUser, {
            id,
            role: roleByMemberId.get(id),
          }),
        )
      : [];

    if (assignableSelected.length > 0) {
      const assignResults = await Promise.all(
        assignableSelected.map((credentialId) =>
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

    setIsSaving(false);
    notifySchedulesChanged();

    if (assignWarningError) {
      await closeAnimatedRightDrawer(dialogRef.current);
      toast.error(`Subescala criada, porém: ${assignWarningError}`);
      return;
    }

    await closeDrawerAfterSave(dialogRef.current, {
      label: "Subescala criada",
    });
    const uniqueWarnings = [...new Set(collectedWarnings)];
    if (uniqueWarnings.length > 0) {
      toast.success(`Subescala criada (avisos: ${uniqueWarnings.join(", ")}).`);
    }
  };

  if (!parentSchedule) return null;

  return (
    <dialog
      ref={dialogRef}
      data-side-drawer="right"
      aria-labelledby={drawerTitleId}
      className={styles.scheduleDrawer}
      onCancel={(cancelEvent) => {
        if (cancelEvent.cancelable) {
          cancelEvent.preventDefault();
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

      <div className={styles.scheduleDrawerHeader}>
        <div>
          <p className={styles.scheduleDrawerEyebrow}>{parentSchedule.title}</p>
          <h2 id={drawerTitleId} className={styles.scheduleDrawerTitle}>
            {isEditing ? "Editar subescala" : "Nova subescala"}
          </h2>
          <p className={styles.scheduleDrawerWindowNote}>
            Evento de {formatIsoDatePtBr(parentSchedule.dateIso)} (
            {parentSchedule.time}) a{" "}
            {formatIsoDatePtBr(parentSchedule.endDateIso)} (
            {parentSchedule.endTime}).
          </p>
        </div>

        <button
          type="button"
          aria-label="Fechar subescala"
          disabled={isSaving}
          className={styles.drawerCloseButton}
          onClick={() => closeAnimatedRightDrawer(dialogRef.current)}
        >
          <CloseIcon />
        </button>
      </div>

      <form
        className={styles.scheduleDrawerForm}
        noValidate
        onSubmit={handleSubmit}
      >
        <div className={styles.scheduleDrawerBody}>
          <div className={styles.drawerTwoCol}>
            <div className={styles.drawerField}>
              <div className={styles.fieldLabelRow}>
                <label htmlFor={daySelectId} className={styles.drawerLabel}>
                  Dia do evento
                </label>
                <span className={styles.requiredTag}>Obrigatório</span>
              </div>
              <select
                id={daySelectId}
                name="dayIso"
                value={dayIso}
                disabled={isSaving}
                aria-invalid={dayError ? "true" : "false"}
                aria-describedby={dayError ? dayErrorId : undefined}
                className={`${styles.drawerSelect} ${dayError ? styles.drawerInputError : ""}`}
                onChange={(e) => handleDayChange(e.currentTarget.value)}
              >
                {parentDays.map((day) => {
                  const count = existingSubSchedules.filter(
                    (s) => s.dateIso === day && s.id !== subSchedule?.id,
                  ).length;
                  const weekdayName = WEEKDAY_FULL_PT[getWeekdayIndex(day)];
                  return (
                    <option key={day} value={day}>
                      {formatIsoDatePtBr(day)} ({weekdayName})
                      {count > 0 ? ` · ${count} subescala(s)` : ""}
                    </option>
                  );
                })}
              </select>
              {dayError && (
                <div id={dayErrorId} className={styles.fieldErrorMsg}>
                  <AlertCircleIcon className={styles.fieldErrorIcon} />
                  <span>{dayError}</span>
                </div>
              )}
            </div>

            <div className={styles.drawerField}>
              <div className={styles.fieldLabelRow}>
                <label htmlFor={timeInputId} className={styles.drawerLabel}>
                  Horário de início
                </label>
                <span className={styles.requiredTag}>Obrigatório</span>
              </div>
              <input
                ref={timeInputRef}
                id={timeInputId}
                name="startTime"
                type="time"
                value={startTime}
                required
                aria-invalid={timeError ? "true" : "false"}
                aria-describedby={timeError ? timeErrorId : undefined}
                className={`${styles.drawerInput} ${timeError ? styles.drawerInputError : ""}`}
                onChange={(e) => {
                  setStartTime(e.currentTarget.value);
                  setTimeTouched(true);
                  setTimeError("");
                  setFormError("");
                }}
              />
              {timeError && (
                <div id={timeErrorId} className={styles.fieldErrorMsg}>
                  <AlertCircleIcon className={styles.fieldErrorIcon} />
                  <span>{timeError}</span>
                </div>
              )}
            </div>
          </div>

          {previewEndInfo.note && (
            <div className={styles.slotSummaryNote}>
              <ClockIcon />
              <span>{previewEndInfo.note}</span>
            </div>
          )}

          <div
            className={`${styles.switchCard} ${
              formSelfSignup ? styles.switchCardActive : ""
            }`}
          >
            <div className={styles.switchHeaderRow}>
              <div className={styles.switchLead}>
                <label
                  htmlFor={selfSignupSwitchId}
                  className={styles.switchTitle}
                >
                  Inscrição voluntária
                </label>
                <p className={styles.switchHint}>
                  Os membros se candidatam diretamente às vagas deste horário.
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
                  const checked = e.currentTarget.checked;
                  setFormSelfSignup(checked);
                  if (!checked) setVolunteersError("");
                }}
              />
            </div>

            {formSelfSignup && (
              <div className={styles.volunteersInlineRow}>
                <label
                  htmlFor={volunteersNeededInputId}
                  className={styles.volunteersInlineLabel}
                >
                  Quantidade de vagas
                </label>
                <input
                  ref={volunteersNeededInputRef}
                  id={volunteersNeededInputId}
                  name="volunteersNeeded"
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  value={formVolunteersNeeded}
                  aria-invalid={volunteersError ? "true" : "false"}
                  aria-describedby={
                    volunteersError ? volunteersNeededErrorId : undefined
                  }
                  className={`${styles.drawerInput} ${styles.volunteersNumberInput} ${
                    volunteersError ? styles.drawerInputError : ""
                  }`}
                  onChange={(e) => {
                    setFormVolunteersNeeded(e.currentTarget.value);
                    if (volunteersError) setVolunteersError("");
                  }}
                />
                {volunteersError && (
                  <div
                    id={volunteersNeededErrorId}
                    className={styles.fieldErrorMsg}
                  >
                    <AlertCircleIcon className={styles.fieldErrorIcon} />
                    <span>{volunteersError}</span>
                  </div>
                )}
              </div>
            )}
          </div>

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
                  Check-in presencial por QR Code
                </label>
                <p className={styles.switchHint}>
                  Exige leitura do QR Code do ministério para confirmar
                  presença.
                </p>
              </div>
              <input
                id={requireCheckInQrSwitchId}
                type="checkbox"
                role="switch"
                name="requireCheckInQr"
                checked={formRequireCheckInQr}
                className={styles.switchInput}
                onChange={(e) =>
                  setFormRequireCheckInQr(e.currentTarget.checked)
                }
              />
            </div>
          </div>

          {!formSelfSignup && (
            <fieldset className={styles.memberFieldset}>
              <legend className={styles.fieldsetLegendRow}>
                <span>Membros desta subescala</span>
                <span className={styles.optionalTag}>Opcional</span>
              </legend>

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
                      isMovingTime &&
                      isSelected &&
                      assignedMemberIds.has(member.id);
                    return (
                      <MemberOptionCard
                        key={member.id}
                        name="subScheduleMembers"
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
          )}

          <div className={styles.drawerField}>
            <div className={styles.fieldLabelRow}>
              <label htmlFor={detailsInputId} className={styles.drawerLabel}>
                Detalhes do turno
              </label>
              <span className={styles.optionalTag}>Opcional</span>
            </div>
            <textarea
              id={detailsInputId}
              name="details"
              rows={2}
              value={formDetails}
              maxLength={255}
              placeholder="Orientações deste turno ou dia..."
              className={styles.drawerTextarea}
              onChange={(e) => setFormDetails(e.currentTarget.value)}
            />
          </div>

          {formError && (
            <div className={styles.formBannerError} role="alert">
              <AlertCircleIcon className={styles.fieldErrorIcon} />
              <span>{formError}</span>
            </div>
          )}
        </div>

        <div
          className={`${styles.scheduleDrawerFooter} ${saveFooterClassName}`}
        >
          <button
            type="button"
            disabled={isSaving}
            className={styles.drawerCancelButton}
            onClick={() => closeAnimatedRightDrawer(dialogRef.current)}
          >
            Cancelar
          </button>
          <SaveButton
            isSaving={isSaving}
            disabled={isSaving}
            className={styles.drawerSubmitButton}
          >
            {isEditing ? <CheckIcon /> : <PlusIcon />}
            <span>
              {isEditing ? "Salvar alterações" : "Adicionar subescala"}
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
        onConfirm={(confirmEvent) => {
          confirmEvent.preventDefault();
          unavailableDialogRef.current?.close();
          handleSubmit(null, { acknowledgedUnavailable: true });
        }}
        onClose={() => setUnavailablePicksToConfirm([])}
      />
    </dialog>
  );
}
