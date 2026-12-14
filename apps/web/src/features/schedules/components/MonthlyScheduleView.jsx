"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AlertCircleIcon,
  ArrowRightIcon,
  BellIcon,
  CalendarCheckIcon,
  CalendarDaysIcon,
  CalendarIcon,
  CalendarPlusIcon,
  CalendarXIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ClockIcon,
  DownloadIcon,
  GripVerticalIcon,
  InfoCircleIcon,
  ListTreeIcon,
  MapPinIcon,
  MusicIcon,
  PencilIcon,
  PlusIcon,
  QrCodeIcon,
  SearchIcon,
  SendIcon,
  SmartphoneIcon,
  SwapIcon,
  TrashIcon,
  UndoOffIcon,
  UserPlusIcon,
  UsersIcon,
} from "@/components/ui/icons";
import { usePrivateWorkspace } from "@/components/layout/PrivateShell";
import { ActionDialog } from "@/components/ui/ActionDialog";
import { QuickActions } from "@/components/ui/QuickActions";
import { useToast } from "@/components/ui/ToastProvider";
import { CheckInScannerModal } from "@/features/schedules/components/CheckInScannerModal";
import { ScheduleTeam } from "@/features/schedules/components/ScheduleTeam";
import { closeDialogWithSuccess } from "@/lib/successCelebration";
import { SongCoverArt } from "@/features/songs/components/SongCoverArt";
import {
  removeSongFromSchedule,
  reorderSongsInSchedule,
} from "@/features/songs/services/songsService";
import {
  cancelChangeRequest,
  checkInToSchedule,
  confirmPresence,
  declineAssignment,
  deleteSchedule,
  formatScheduleForUi,
  getScheduleById,
  getScheduleWindow,
  getSubstituteCandidates,
  listMyAssignments,
  listMyChangeRequests,
  listOpenSchedules,
  listSchedules,
  requestScheduleChange,
  signUpForSchedule,
  updateSchedule,
} from "@/features/schedules/services/schedulesService";
import {
  ATTENDANCE_PHASE,
  attendancePhaseOf,
  checkInOpensAtOf,
  formatClock,
  formatDeadline,
  isAttendancePending,
} from "@/features/schedules/utils/attendance";
import { isMobileDevice as detectMobileDevice } from "@/lib/deviceCamera";
import {
  APP_TIME_ZONE,
  compareScheduleEvents,
  extractDateAndTimeInZone,
  formatScheduleDateDisplay,
  getStartOfCurrentMonthIsoInZone,
  isScheduleAtInsideWindow,
} from "@/features/schedules/utils/scheduleDates";
import {
  buildMonthlyExportPayload,
  exportMonthlySchedulePng,
} from "@/features/schedules/utils/exportSchedulePng";
import {
  canManageAnySchedule,
  canManageScheduleOf,
  canManageScheduleSongs,
  computeInitials,
  getAssignableDepartments,
  getDepartmentIds,
  hasScheduleManagementRole,
  isAdmin,
  isAtLeast,
  resolveRoleCode,
  ROLES,
} from "@/lib/roles";
import { hasEnded } from "@/lib/eventTiming";
import { ScheduleSkeleton } from "./ScheduleSkeleton";
import { AttendanceSummary } from "./AttendanceSummary";
import { MemberOptionCard } from "./MemberOptionCard";
import styles from "./MonthlyScheduleView.module.css";

function setupClosedByFallback(dialog, onDismiss) {
  if (!dialog || "closedBy" in HTMLDialogElement.prototype) {
    return undefined;
  }

  const isOutside = (event) => {
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };

  let pressedOutside = false;
  const handlePointerDown = (event) => {
    pressedOutside = isOutside(event);
  };
  const handlePointerUp = (event) => {
    if (pressedOutside && isOutside(event)) {
      onDismiss();
    }
    pressedOutside = false;
  };

  dialog.addEventListener("pointerdown", handlePointerDown);
  dialog.addEventListener("pointerup", handlePointerUp);

  return () => {
    dialog.removeEventListener("pointerdown", handlePointerDown);
    dialog.removeEventListener("pointerup", handlePointerUp);
  };
}

const LIVE_CLOCK_INTERVAL = 30 * 1000;
const NEXT_SCHEDULE_HOLD_MS = 60 * 60 * 1000;
const MOBILE_HOLD_TO_DRAG_MS = 500;
const MOBILE_HOLD_MOVE_TOLERANCE_PX = 10;
const subscribeNoop = () => () => {};
const getServerMobileSnapshot = () => null;

const scheduleMoment = (event) =>
  `${event.day} ${event.monthShort}, ${event.time}`;

function describeAbsenceSubject(target) {
  if (!target?.scheduleAt) return target?.title;
  const { dateIso, time } = extractDateAndTimeInZone(
    target.scheduleAt,
    APP_TIME_ZONE,
  );
  const { day, monthShort } = formatScheduleDateDisplay(dateIso);
  return `${target.title} · ${scheduleMoment({ day, monthShort, time })}`;
}

function describeAbsenceModal({ requiresSubstitute, substituteName }) {
  const substituteFacts = [
    {
      icon: <SendIcon />,
      text: substituteName ? (
        <>
          <strong>{substituteName}</strong> recebe o pedido
        </>
      ) : (
        "A pessoa indicada recebe o pedido"
      ),
    },
    {
      icon: <CheckCircleIcon />,
      tone: "success",
      text: "Se aceitar, fica com sua vaga",
    },
  ];

  if (requiresSubstitute) {
    return {
      tone: "primary",
      icon: <SwapIcon />,
      title: "Quem fica no seu lugar?",
      action: "Enviar pedido",
      facts: substituteFacts,
    };
  }

  return {
    tone: "warning",
    icon: <CalendarXIcon />,
    title: "Não vai conseguir ir?",
    action: substituteName ? "Enviar pedido" : "Avisar que não vou",
    facts: substituteName
      ? substituteFacts
      : [
          { icon: <BellIcon />, text: "Os líderes do ministério são avisados" },
          {
            icon: <ClockIcon />,
            tone: "muted",
            text: "Você segue na escala até alguém assumir",
          },
        ],
  };
}

function describeConfirmModal(modal) {
  const event = modal?.event;
  const attendance = modal?.attendance;

  switch (modal?.type) {
    case "check-in":
      return {
        tone: "success",
        icon: <CheckCircleIcon />,
        title: "Fazer check-in?",
        action: "Fazer check-in",
        subject: attendance && `${attendance.title} · ${attendance.time}`,
        facts: [
          { icon: <MapPinIcon />, text: "Faça quando já estiver no local" },
        ],
      };
    case "confirm-presence":
      return {
        tone: "primary",
        icon: <CalendarCheckIcon />,
        title: "Confirmar presença?",
        action: "Confirmar presença",
      };
    case "sign-up":
      return {
        tone: "primary",
        icon: <UserPlusIcon />,
        title: "Inscrever-se na escala?",
        action: "Inscrever-me",
        facts: [
          {
            icon: <CheckCircleIcon />,
            tone: "success",
            text: "Sua presença já entra confirmada",
          },
        ],
      };
    case "delete":
      return {
        tone: "danger",
        icon: <TrashIcon />,
        title: "Excluir escala?",
        action: "Excluir escala",
        subject: event && `${event.title} · ${scheduleMoment(event)}`,
        facts: [
          {
            icon: <UsersIcon />,
            text: "As participações da equipe também saem",
          },
          { icon: <UndoOffIcon />, text: "Não dá para desfazer" },
        ],
      };
    case "delete-song":
      return {
        tone: "danger",
        icon: <MusicIcon />,
        title: "Remover música do culto?",
        action: "Remover música",
        subject: modal.song?.title,
        facts: [
          {
            icon: <CalendarIcon />,
            text: (
              <>
                Sai de <strong>{event?.title}</strong>
              </>
            ),
          },
          {
            icon: <PlusIcon />,
            tone: "muted",
            text: "Você pode adicioná-la de novo depois",
          },
        ],
      };
    case "publish-all":
      return {
        tone: "primary",
        icon: <SendIcon />,
        title: "Publicar todas as escalas?",
        action: "Publicar todas",
        subject: `${modal.count} em rascunho`,
        facts: [
          {
            icon: <CalendarCheckIcon />,
            text: "Só as que estão no período liberado",
          },
          { icon: <UsersIcon />, text: "A equipe passa a ver as escalas" },
        ],
      };
    default:
      return {
        tone: "primary",
        icon: <SendIcon />,
        title: "Publicar escala?",
        action: "Publicar escala",
        subject: event && `${event.title} · ${scheduleMoment(event)}`,
        facts: [
          {
            icon: <UsersIcon />,
            text: "Os participantes do ministério passam a ver",
          },
        ],
      };
  }
}

const DRAFT_STATUS = { tone: "draft", label: "Escalado" };

const CHANGE_IN_PROGRESS = new Set(["REQUESTED", "REJECTED", "DECLINED"]);
const REPLACEABLE_STATUSES = new Set(["REQUESTED", "DECLINED"]);
const SCOPE_FROM_LINK = new Set(["my-scales", "open-signup", "all-ministries"]);

function attentionReasonOf(event, nowMs) {
  if (!event.published || Date.parse(event.scheduleAt) <= nowMs) return "";
  if (
    event.assignments.some((person) =>
      CHANGE_IN_PROGRESS.has(person.changeStatus),
    )
  ) {
    return "substituição em andamento";
  }
  if (event.selfSignup && event.freeSlots > 0) return "aguardando inscrições";
  if (!event.selfSignup && event.assignedCount === 0) return "ninguém escalado";
  return "";
}

function attendanceStatusOf(person) {
  if (person.changeStatus === "REQUESTED") {
    return { tone: "swap", label: "Troca pendente" };
  }
  if (person.changeStatus === "DECLINED") {
    return { tone: "declined", label: "Não vai participar" };
  }
  if (person.checkedInAt) return { tone: "present", label: "Presente" };
  if (person.confirmedAt) return { tone: "confirmed", label: "Confirmado" };
  if (person.changeStatus === "REJECTED") {
    return { tone: "declined", label: "Troca recusada" };
  }
  return { tone: "pending", label: "A confirmar" };
}

const HERO_PILL_TONE = {
  amber: styles.statusPillAmber,
  info: styles.statusPillInfo,
  lime: styles.statusPillLime,
};

function describeHeroAttendance(schedule, nowMs, isMobileDevice) {
  const phase = attendancePhaseOf({
    assignment: schedule,
    scheduleAt: schedule.scheduleAt,
    endsAt: schedule.endsAt,
    checkIn: schedule.checkIn,
    nowMs,
  });
  const target = { ...schedule, phase };
  const opensAt = schedule.checkIn ? formatClock(schedule.checkIn.opensAt) : "";
  const closesAt = schedule.checkIn
    ? formatDeadline(schedule.checkIn.closesAt, nowMs)
    : "";
  const hasStarted = Date.parse(schedule.scheduleAt) <= nowMs;

  switch (phase) {
    case ATTENDANCE_PHASE.SUBSTITUTION_REQUESTED:
      return {
        target,
        pill: { tone: "amber", label: "Substituição solicitada" },
        hint: "Aguardando a resposta de quem você indicou.",
      };
    case ATTENDANCE_PHASE.DECLINED:
      return {
        target,
        pill: { tone: "amber", label: "Aguardando substituição" },
        hint: "Os líderes do ministério foram avisados e vão escolher alguém para o seu lugar.",
      };
    case ATTENDANCE_PHASE.NEEDS_CONFIRMATION:
      return {
        target,
        pill:
          schedule.changeStatus === "REJECTED"
            ? { tone: "amber", label: "Indicação recusada" }
            : { tone: "amber", label: "Confirme" },
        hint:
          hasStarted && closesAt
            ? `A escala já começou. Confirme sua presença até ${closesAt} para fazer o check-in.`
            : "Confirme sua presença para liberar o check-in.",
      };
    case ATTENDANCE_PHASE.WAITING_CHECK_IN:
      return {
        target,
        pill: { tone: "info", label: "Presença confirmada" },
        hint: `O check-in abre às ${opensAt}, 10 minutos antes do início.`,
      };
    case ATTENDANCE_PHASE.CHECK_IN_OPEN:
      return {
        target,
        pill: { tone: "info", label: "Presença confirmada" },
        hint:
          schedule.requireCheckInQr !== false && isMobileDevice === false
            ? `Check-in aberto até ${closesAt}. Acesse pelo celular para ler o QR Code da igreja (indisponível no computador).`
            : `Check-in aberto até ${closesAt}.`,
      };
    case ATTENDANCE_PHASE.CHECKED_IN:
      return {
        target,
        pill: { tone: "lime", label: "Presente" },
        hint: `Check-in feito às ${formatClock(schedule.checkedInAt)}.`,
      };
    default:
      return {
        target,
        pill: { tone: "amber", label: "Check-in encerrado" },
        hint: "O prazo de check-in desta escala terminou.",
      };
  }
}

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function doesEventMatchSearch(event, normalizedQuery) {
  if (!normalizedQuery) return true;
  const haystack = [
    event.title,
    event.ministryName,
    ...(event.assignments || []).map(
      (person) => `${person.name} ${person.handle ?? ""}`,
    ),
  ]
    .map(normalizeText)
    .join(" ");

  return haystack.includes(normalizedQuery);
}

function EventSongsSection({
  eventItem,
  sectionId,
  canManageEventSongs,
  copyTargetSchedules,
  isExpanded,
  onToggleExpand,
  onExpand,
  isReordering,
  onReorderSongs,
  onOpenCopySet,
  onOpenAddSong,
  onOpenLyrics,
  onOpenEditSong,
  onDeleteSong,
}) {
  const [draggingSong, setDraggingSong] = useState(null);
  const [dragOverSongKey, setDragOverSongKey] = useState("");
  const [touchHoldingKey, setTouchHoldingKey] = useState("");
  const [touchDragOffsetY, setTouchDragOffsetY] = useState(0);
  const dragSongRef = useRef(null);
  const touchDragRef = useRef(null);

  const cleanupTouchDrag = useCallback(() => {
    const active = touchDragRef.current;
    if (active) {
      if (active.timerId !== null) {
        window.clearTimeout(active.timerId);
      }
      if (active.onTouchMove) {
        window.removeEventListener("touchmove", active.onTouchMove);
      }
      if (active.onTouchEnd) {
        window.removeEventListener("touchend", active.onTouchEnd);
      }
      if (active.onTouchCancel) {
        window.removeEventListener("touchcancel", active.onTouchCancel);
      }
      if (active.listEl) {
        active.listEl.style.touchAction = active.prevListTouchAction || "";
      }
      if (typeof document !== "undefined") {
        document.body.style.userSelect = active.prevBodyUserSelect || "";
      }
      touchDragRef.current = null;
    }
    setTouchHoldingKey("");
    setTouchDragOffsetY(0);
    setDraggingSong((prev) => (prev?.isTouch ? null : prev));
    setDragOverSongKey("");
  }, []);

  useEffect(() => cleanupTouchDrag, [cleanupTouchDrag]);

  if (!eventItem?.departmentHasSongs) return null;

  const eventSongs = Array.isArray(eventItem.songs) ? eventItem.songs : [];

  if (!canManageEventSongs && eventSongs.length === 0) {
    return null;
  }

  const handleSongHandleTouchStart = (e, songIdx) => {
    if (!canManageEventSongs || isReordering || e.touches.length !== 1) return;

    cleanupTouchDrag();
    const touch = e.touches[0];
    const listEl = e.currentTarget.closest("ol");
    const rowKey = `${sectionId}:${songIdx}`;

    const session = {
      active: false,
      timerId: null,
      fromIndex: songIdx,
      currentTargetIndex: songIdx,
      startX: touch.clientX,
      startY: touch.clientY,
      lastY: touch.clientY,
      dragOriginY: touch.clientY,
      listEl,
      prevListTouchAction: listEl ? listEl.style.touchAction : "",
      prevBodyUserSelect:
        typeof document !== "undefined" ? document.body.style.userSelect : "",
      rowMidpoints: [],
      onTouchMove: null,
      onTouchEnd: null,
      onTouchCancel: null,
    };

    const onTouchMove = (moveEvent) => {
      if (touchDragRef.current !== session) return;
      const moveTouch = moveEvent.touches[0];
      if (!moveTouch) return;

      session.lastY = moveTouch.clientY;

      if (!session.active) {
        const dx = Math.abs(moveTouch.clientX - session.startX);
        const dy = Math.abs(moveTouch.clientY - session.startY);
        if (
          dx > MOBILE_HOLD_MOVE_TOLERANCE_PX ||
          dy > MOBILE_HOLD_MOVE_TOLERANCE_PX
        ) {
          cleanupTouchDrag();
        }
        return;
      }

      if (moveEvent.cancelable) {
        moveEvent.preventDefault();
      }
      setTouchDragOffsetY(moveTouch.clientY - session.dragOriginY);

      if (session.rowMidpoints.length > 0) {
        let bestIdx = session.fromIndex;
        let bestDist = Infinity;
        for (let i = 0; i < session.rowMidpoints.length; i += 1) {
          const dist = Math.abs(moveTouch.clientY - session.rowMidpoints[i]);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = i;
          }
        }
        if (bestIdx !== session.currentTargetIndex) {
          session.currentTargetIndex = bestIdx;
          setDragOverSongKey(`${sectionId}:${bestIdx}`);
        }
      }
    };

    const onTouchEnd = () => {
      if (touchDragRef.current !== session) return;
      const { active, fromIndex, currentTargetIndex } = session;
      cleanupTouchDrag();
      if (active && currentTargetIndex !== fromIndex) {
        onReorderSongs(eventItem, fromIndex, currentTargetIndex);
      }
    };

    const onTouchCancel = () => {
      if (touchDragRef.current !== session) return;
      cleanupTouchDrag();
    };

    session.onTouchMove = onTouchMove;
    session.onTouchEnd = onTouchEnd;
    session.onTouchCancel = onTouchCancel;
    touchDragRef.current = session;
    setTouchHoldingKey(rowKey);

    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd);
    window.addEventListener("touchcancel", onTouchCancel);

    session.timerId = window.setTimeout(() => {
      if (touchDragRef.current !== session) return;
      session.active = true;
      session.dragOriginY = session.lastY;

      if (session.listEl) {
        session.listEl.style.touchAction = "none";
        const rows = [
          ...session.listEl.querySelectorAll('li[data-song-row="true"]'),
        ];
        session.rowMidpoints = rows.map((row) => {
          const rect = row.getBoundingClientRect();
          return rect.top + rect.height / 2;
        });
      }

      if (typeof document !== "undefined") {
        document.body.style.userSelect = "none";
      }
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.vibrate === "function"
      ) {
        navigator.vibrate(35);
      }

      setTouchHoldingKey("");
      setTouchDragOffsetY(0);
      setDraggingSong({
        scheduleId: sectionId,
        index: session.fromIndex,
        isTouch: true,
      });
      setDragOverSongKey(`${sectionId}:${session.fromIndex}`);
    }, MOBILE_HOLD_TO_DRAG_MS);
  };

  return (
    <section
      className={styles.eventSongsSection}
      aria-label={`Músicas de ${eventItem.title}`}
    >
      <div className={styles.eventSongsHeader}>
        <button
          type="button"
          aria-expanded={isExpanded}
          className={styles.eventSongsToggleBtn}
          onClick={() => onToggleExpand(sectionId)}
        >
          <span className={styles.eventSongsTitleLead}>
            <MusicIcon className={styles.eventSongsIcon} />
            <span className={styles.eventSongsTitle}>Músicas do culto</span>
            <span className={styles.eventSongsCountPill}>
              {eventSongs.length}
            </span>
          </span>
          <ChevronDownIcon
            className={`${styles.eventSongsChevron} ${
              isExpanded ? styles.eventSongsChevronOpen : ""
            }`}
          />
        </button>

        {(copyTargetSchedules.length > 0 || canManageEventSongs) && (
          <div className={styles.eventSongsActions}>
            {copyTargetSchedules.length > 0 && (
              <button
                type="button"
                className={styles.eventSongsBtn}
                onClick={() => onOpenCopySet(eventItem, copyTargetSchedules)}
              >
                <SwapIcon />
                <span>Copiar set</span>
              </button>
            )}

            {canManageEventSongs && (
              <button
                type="button"
                className={styles.eventSongsAddBtn}
                onClick={() =>
                  onOpenAddSong(eventItem, () => onExpand(sectionId))
                }
              >
                <PlusIcon />
                <span>Adicionar música</span>
              </button>
            )}
          </div>
        )}
      </div>

      {isExpanded &&
        (eventSongs.length === 0 ? (
          <p className={styles.eventSongsEmpty}>
            {canManageEventSongs
              ? "Nenhuma música adicionada ainda para este culto."
              : "Nenhuma música adicionada para este culto."}
          </p>
        ) : (
          <ol className={styles.eventSongsList}>
            {eventSongs.map((song, songIdx) => {
              const rowKey = `${sectionId}:${songIdx}`;
              const isBeingDragged =
                draggingSong?.scheduleId === sectionId &&
                draggingSong?.index === songIdx;
              const isTouchDragged =
                isBeingDragged && Boolean(draggingSong?.isTouch);
              const isHoldingForDrag = touchHoldingKey === rowKey;
              const isDropTarget =
                dragOverSongKey === rowKey && !isBeingDragged;

              return (
                <li
                  key={song.id}
                  data-song-row="true"
                  draggable={
                    canManageEventSongs &&
                    !isReordering &&
                    !draggingSong?.isTouch
                  }
                  style={
                    isTouchDragged
                      ? {
                          transform: `translateY(${touchDragOffsetY}px)`,
                        }
                      : undefined
                  }
                  className={`${styles.eventSongRow} ${
                    isBeingDragged && !isTouchDragged
                      ? styles.eventSongRowDragging
                      : ""
                  } ${
                    isTouchDragged ? styles.eventSongRowTouchDragging : ""
                  } ${isDropTarget ? styles.eventSongRowDropTarget : ""}`}
                  onDragStart={(e) => {
                    if (!canManageEventSongs || isReordering) {
                      return;
                    }
                    const info = {
                      scheduleId: sectionId,
                      index: songIdx,
                    };
                    dragSongRef.current = info;
                    setDraggingSong(info);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", song.id);
                  }}
                  onDragOver={(e) => {
                    const active = dragSongRef.current;
                    if (!active || active.scheduleId !== sectionId) {
                      return;
                    }
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dragOverSongKey !== rowKey) {
                      setDragOverSongKey(rowKey);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverSongKey === rowKey) {
                      setDragOverSongKey("");
                    }
                  }}
                  onDrop={(e) => {
                    const active = dragSongRef.current;
                    if (!active || active.scheduleId !== sectionId) {
                      return;
                    }
                    e.preventDefault();
                    const fromIdx = active.index;
                    dragSongRef.current = null;
                    setDraggingSong(null);
                    setDragOverSongKey("");
                    if (fromIdx !== songIdx) {
                      onReorderSongs(eventItem, fromIdx, songIdx);
                    }
                  }}
                  onDragEnd={() => {
                    dragSongRef.current = null;
                    setDraggingSong(null);
                    setDragOverSongKey("");
                  }}
                >
                  <div className={styles.eventSongLead}>
                    {canManageEventSongs && (
                      <button
                        type="button"
                        title="Arrastar para reordenar"
                        aria-label={`Reordenar ${song.title} (no celular, mantenha pressionado para arrastar)`}
                        disabled={isReordering}
                        className={`${styles.eventSongDragHandle} ${
                          isHoldingForDrag
                            ? styles.eventSongDragHandleHolding
                            : ""
                        }`}
                        onTouchStart={(e) =>
                          handleSongHandleTouchStart(e, songIdx)
                        }
                        onContextMenu={(e) => {
                          if (touchDragRef.current) {
                            e.preventDefault();
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "ArrowUp" && songIdx > 0) {
                            e.preventDefault();
                            onReorderSongs(eventItem, songIdx, songIdx - 1);
                          } else if (
                            e.key === "ArrowDown" &&
                            songIdx < eventSongs.length - 1
                          ) {
                            e.preventDefault();
                            onReorderSongs(eventItem, songIdx, songIdx + 1);
                          }
                        }}
                      >
                        <GripVerticalIcon />
                      </button>
                    )}

                    <span className={styles.eventSongPos}>{songIdx + 1}</span>
                    <SongCoverArt
                      coverUrl={song.coverUrl}
                      alt={`Capa de ${song.title}`}
                      size="sm"
                    />
                    <div className={styles.eventSongText}>
                      <div className={styles.eventSongTitleLine}>
                        <span className={styles.eventSongTitle}>
                          {song.title}
                        </span>
                        {song.musicalKey && (
                          <span className={styles.eventSongKey}>
                            Tom {song.musicalKey}
                          </span>
                        )}
                        {song.bpm && (
                          <span className={styles.eventSongBpm}>
                            {song.bpm} BPM
                          </span>
                        )}
                      </div>
                      <span className={styles.eventSongArtist}>
                        {song.artist}
                      </span>
                    </div>
                  </div>

                  <div className={styles.eventSongControls}>
                    <button
                      type="button"
                      className={`${styles.eventSongMiniBtn} ${styles.eventSongLyricsBtn}`}
                      onClick={() =>
                        onOpenLyrics(eventItem, song, canManageEventSongs)
                      }
                    >
                      <span>Ver letra</span>
                    </button>

                    {canManageEventSongs && (
                      <>
                        <button
                          type="button"
                          title="Editar música"
                          aria-label={`Editar ${song.title}`}
                          className={styles.eventSongMiniBtn}
                          onClick={() => onOpenEditSong(eventItem, song)}
                        >
                          <PencilIcon />
                        </button>

                        <button
                          type="button"
                          title="Remover música"
                          aria-label={`Remover ${song.title}`}
                          className={styles.eventSongDangerBtn}
                          onClick={() => onDeleteSong(eventItem, song)}
                        >
                          <TrashIcon />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        ))}
    </section>
  );
}

export function MonthlyScheduleView() {
  const {
    activeMinistry,
    departments,
    participants,
    currentUser,
    openWorkspaceDrawer,
    schedulesVersion,
    songsVersion,
    notifySongsChanged,
    broadcastWorkspaceSync,
  } = usePrivateWorkspace();
  const toast = useToast();

  const roleCode = resolveRoleCode(currentUser);
  const userIsAdmin = isAdmin(currentUser);
  const isGeneralManager = roleCode === ROLES.GENERAL_MANAGER;
  const isVolunteer = roleCode === ROLES.VOLUNTEER;
  const isManagementOnly = isAtLeast(currentUser, ROLES.GENERAL_MANAGER);
  const userDepartmentIds = useMemo(
    () => getDepartmentIds(currentUser),
    [currentUser],
  );
  const userManagedDepartments = useMemo(
    () => getAssignableDepartments(currentUser, departments),
    [currentUser, departments],
  );
  const canManageAny = useMemo(
    () => canManageAnySchedule(currentUser, departments),
    [currentUser, departments],
  );
  const canExportSchedule = hasScheduleManagementRole(currentUser);
  const activeMinistryId =
    activeMinistry?.id && !activeMinistry.isGlobal
      ? activeMinistry.id
      : userDepartmentIds[0] || "";

  const searchInputId = useId();
  const scopeSelectId = useId();

  const absenceDialogRef = useRef(null);
  const confirmDialogRef = useRef(null);
  const confirmCancelBtnRef = useRef(null);
  const hasLoadedSchedulesRef = useRef(false);
  const fetchSeqRef = useRef(0);
  const linkedAbsenceIdRef = useRef("");
  const lastScheduleSnapshotRef = useRef("");

  const [scheduleWindow, setScheduleWindow] = useState(null);
  const [referenceNowMs, setReferenceNowMs] = useState(0);
  const [events, setEvents] = useState([]);
  const [myAssignments, setMyAssignments] = useState([]);
  const [changeRequests, setChangeRequests] = useState({
    received: [],
    sent: [],
  });
  const [isLoadingSchedules, setIsLoadingSchedules] = useState(true);
  const [schedulesLoadError, setSchedulesLoadError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const defaultScopeFilter = userIsAdmin
    ? "all-ministries"
    : isVolunteer
      ? "my-scales"
      : "all-ministries";
  const [scopeFilter, setScopeFilter] = useState(() => {
    const linkedScope = new URLSearchParams(window.location.search).get(
      "scope",
    );
    return linkedScope && SCOPE_FROM_LINK.has(linkedScope) && !userIsAdmin
      ? linkedScope
      : defaultScopeFilter;
  });

  const [absenceTargetSchedule, setAbsenceTargetSchedule] = useState(null);
  const [suggestedSubstituteId, setSuggestedSubstituteId] = useState("");
  const [substituteCandidates, setSubstituteCandidates] = useState(null);
  const [absenceFormError, setAbsenceFormError] = useState("");
  const [isSubmittingAbsence, setIsSubmittingAbsence] = useState(false);
  const [cancelingAssignmentId, setCancelingAssignmentId] = useState("");

  const [liveNowMs, setLiveNowMs] = useState(0);
  const isMobileDevice = useSyncExternalStore(
    subscribeNoop,
    detectMobileDevice,
    getServerMobileSnapshot,
  );
  const [checkInModalTarget, setCheckInModalTarget] = useState(null);

  const [confirmModal, setConfirmModal] = useState(null);
  const [confirmError, setConfirmError] = useState("");
  const [isConfirmingAction, setIsConfirmingAction] = useState(false);
  const [isExportingSchedule, setIsExportingSchedule] = useState(false);
  const [reorderingSongScheduleId, setReorderingSongScheduleId] = useState("");
  const [expandedSongsScheduleId, setExpandedSongsScheduleId] = useState("");

  const fetchAllScheduleState = useCallback(async () => {
    const startOfMonthIso = getStartOfCurrentMonthIsoInZone(APP_TIME_ZONE);

    const [windowRes, listRes, mineRes, openRes, crRes] = await Promise.all([
      getScheduleWindow(),
      listSchedules(startOfMonthIso ? { from: startOfMonthIso } : {}),
      listMyAssignments(),
      userIsAdmin
        ? Promise.resolve({ ok: true, data: [] })
        : listOpenSchedules(),
      listMyChangeRequests(),
    ]);

    if (!listRes.ok || !Array.isArray(listRes.data)) {
      return {
        ok: false,
        error: listRes.error || "Não foi possível carregar as escalas.",
      };
    }

    const openMap = new Map(
      (openRes.ok && Array.isArray(openRes.data) ? openRes.data : []).map(
        (item) => [item.id, item],
      ),
    );

    const hydratedRaw = await Promise.all(
      listRes.data.map(async (summary) => {
        if (
          (summary.assignedCount ?? 0) === 0 &&
          (summary.songsCount ?? 0) === 0
        ) {
          return { ...summary, assignments: [], songs: [] };
        }
        const detailRes = await getScheduleById(summary.id);
        return detailRes.ok && detailRes.data ? detailRes.data : summary;
      }),
    );

    const formattedEvents = hydratedRaw
      .map((raw) => {
        const openMeta = openMap.get(raw.id);
        const merged = openMeta
          ? {
              ...raw,
              signedUp: openMeta.signedUp,
              freeSlots: openMeta.freeSlots,
            }
          : raw;
        return formatScheduleForUi(merged);
      })
      .filter(Boolean)
      .sort(compareScheduleEvents);

    return {
      ok: true,
      windowData: windowRes.ok ? windowRes.data : null,
      fetchedAtMs:
        windowRes.ok && windowRes.data?.editableFrom
          ? new Date(windowRes.data.editableFrom).getTime()
          : Date.now(),
      events: formattedEvents,
      myAssignments:
        mineRes.ok && Array.isArray(mineRes.data) ? mineRes.data : [],
      changeRequests:
        crRes.ok && crRes.data
          ? {
              received: Array.isArray(crRes.data.received)
                ? crRes.data.received
                : [],
              sent: Array.isArray(crRes.data.sent) ? crRes.data.sent : [],
            }
          : { received: [], sent: [] },
    };
  }, [userIsAdmin]);

  const refreshSchedules = useCallback(
    async ({ silent = false } = {}) => {
      const seq = ++fetchSeqRef.current;
      if (!silent || !hasLoadedSchedulesRef.current) {
        setSchedulesLoadError("");
      }
      const result = await fetchAllScheduleState();
      if (seq !== fetchSeqRef.current) return false;
      setIsLoadingSchedules(false);

      if (!result.ok) {
        if (!silent || !hasLoadedSchedulesRef.current) {
          setSchedulesLoadError(result.error);
        }
        return false;
      }

      hasLoadedSchedulesRef.current = true;
      setSchedulesLoadError("");
      const snapshotJson = JSON.stringify({
        windowData: result.windowData,
        events: result.events,
        myAssignments: result.myAssignments,
        changeRequests: result.changeRequests,
      });
      setReferenceNowMs(result.fetchedAtMs);
      if (snapshotJson !== lastScheduleSnapshotRef.current) {
        lastScheduleSnapshotRef.current = snapshotJson;
        if (result.windowData) {
          setScheduleWindow(result.windowData);
        }
        setEvents(result.events);
        setMyAssignments(result.myAssignments);
        setChangeRequests(result.changeRequests);
      }
      return true;
    },
    [fetchAllScheduleState],
  );

  useEffect(() => {
    let active = true;
    const seq = ++fetchSeqRef.current;

    async function initSchedules() {
      const result = await fetchAllScheduleState();
      if (!active || seq !== fetchSeqRef.current) return;

      setIsLoadingSchedules(false);
      if (!result.ok) {
        if (!hasLoadedSchedulesRef.current) {
          setSchedulesLoadError(result.error);
        }
        return;
      }

      hasLoadedSchedulesRef.current = true;
      setSchedulesLoadError("");
      const snapshotJson = JSON.stringify({
        windowData: result.windowData,
        events: result.events,
        myAssignments: result.myAssignments,
        changeRequests: result.changeRequests,
      });
      setReferenceNowMs(result.fetchedAtMs);
      if (snapshotJson !== lastScheduleSnapshotRef.current) {
        lastScheduleSnapshotRef.current = snapshotJson;
        if (result.windowData) {
          setScheduleWindow(result.windowData);
        }
        setEvents(result.events);
        setMyAssignments(result.myAssignments);
        setChangeRequests(result.changeRequests);
      }
    }

    initSchedules();

    return () => {
      active = false;
    };
  }, [fetchAllScheduleState, schedulesVersion, songsVersion]);

  useEffect(() => {
    const tick = () => setLiveNowMs(Date.now());
    const firstTick = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, LIVE_CLOCK_INTERVAL);
    return () => {
      window.clearTimeout(firstTick);
      window.clearInterval(timer);
    };
  }, []);

  const nowMs = liveNowMs || referenceNowMs;

  useEffect(() => {
    const cleanAbsence = setupClosedByFallback(absenceDialogRef.current, () => {
      if (!isSubmittingAbsence) {
        absenceDialogRef.current?.close("cancel");
      }
    });
    const cleanConfirm = setupClosedByFallback(confirmDialogRef.current, () => {
      if (!isConfirmingAction) {
        confirmDialogRef.current?.close("cancel");
      }
    });

    return () => {
      if (cleanAbsence) cleanAbsence();
      if (cleanConfirm) cleanConfirm();
    };
  }, [isConfirmingAction, isSubmittingAbsence]);

  const draftEvents = useMemo(
    () =>
      events.filter(
        (item) =>
          !item.parentScheduleId &&
          item.statusTone === "draft" &&
          canManageScheduleOf(currentUser, item.ministryId) &&
          (!isGeneralManager ||
            !activeMinistryId ||
            item.ministryId === activeMinistryId) &&
          (!scheduleWindow ||
            isScheduleAtInsideWindow(item.scheduleAt, scheduleWindow)),
      ),
    [activeMinistryId, currentUser, events, isGeneralManager, scheduleWindow],
  );

  const autoAssignableSchedules = useMemo(
    () =>
      events.filter(
        (item) =>
          !item.isMultiDay &&
          !item.selfSignup &&
          item.assignedCount === 0 &&
          Date.parse(item.scheduleAt) > nowMs &&
          canManageScheduleOf(currentUser, item.ministryId) &&
          (!isGeneralManager ||
            !activeMinistryId ||
            item.ministryId === activeMinistryId) &&
          (!scheduleWindow ||
            isScheduleAtInsideWindow(item.scheduleAt, scheduleWindow)),
      ),
    [
      activeMinistryId,
      currentUser,
      events,
      isGeneralManager,
      nowMs,
      scheduleWindow,
    ],
  );

  const pendingReceivedRequest = changeRequests.received?.[0] || null;

  const receivedRequestByScheduleId = useMemo(
    () =>
      new Map(
        (changeRequests.received || [])
          .filter((request) => request?.schedule?.id)
          .map((request) => [request.schedule.id, request]),
      ),
    [changeRequests.received],
  );

  const rejectedRequest = useMemo(() => {
    const rejected = (changeRequests.sent || []).find(
      (request) =>
        request?.changeStatus === "REJECTED" &&
        Date.parse(request.schedule?.scheduleAt) > nowMs,
    );
    if (!rejected) return null;

    const { dateIso, time } = extractDateAndTimeInZone(
      rejected.schedule.scheduleAt,
      APP_TIME_ZONE,
    );
    return {
      substituteName: rejected.credentialChange?.name || "A pessoa indicada",
      target: {
        assignmentId: rejected.id,
        scheduleId: rejected.schedule.id,
        ministryId: rejected.schedule.department?.id || "",
        title: rejected.schedule.name,
        fullDateLabel: formatScheduleDateDisplay(dateIso).fullDateLabel,
        time,
        scheduleAt: rejected.schedule.scheduleAt,
        changeStatus: "REJECTED",
      },
    };
  }, [changeRequests.sent, nowMs]);

  const sentChangeByAssignmentId = useMemo(
    () =>
      new Map(
        (changeRequests.sent || [])
          .filter((req) => req?.id)
          .map((req) => [req.id, req]),
      ),
    [changeRequests.sent],
  );

  const myAssignmentById = useMemo(
    () =>
      new Map(myAssignments.map((assignment) => [assignment.id, assignment])),
    [myAssignments],
  );

  const nextUserSchedule = useMemo(() => {
    if (myAssignments.length === 0) return null;

    const first = myAssignments.find((assignment) => {
      if (!assignment?.schedule) return false;
      const phase = attendancePhaseOf({
        assignment,
        scheduleAt: assignment.schedule.scheduleAt,
        endsAt: assignment.schedule.endsAt,
        checkIn: assignment.checkIn,
        nowMs,
      });
      if (isAttendancePending(phase)) return true;
      const heldUntil =
        Date.parse(assignment.schedule.scheduleAt) + NEXT_SCHEDULE_HOLD_MS;
      if (!(heldUntil > nowMs)) return false;
      return phase !== ATTENDANCE_PHASE.CONFIRMATION_MISSED;
    });
    if (!first) return null;

    const { dateIso, time } = extractDateAndTimeInZone(
      first.schedule.scheduleAt,
      APP_TIME_ZONE,
    );
    const dateInfo = formatScheduleDateDisplay(dateIso);
    const matchingSent = sentChangeByAssignmentId.get(first.id);

    return {
      assignmentId: first.id,
      scheduleId: first.schedule.id,
      scheduleAt: first.schedule.scheduleAt,
      endsAt: first.schedule.endsAt,
      day: dateInfo.day,
      monthShort: dateInfo.monthShort,
      weekdayFull: dateInfo.weekdayFull,
      ministryId: first.schedule.department?.id || "",
      ministryName: first.schedule.department?.name || "Ministério",
      title: first.schedule.name,
      fullDateLabel: dateInfo.fullDateLabel,
      time,
      description: first.schedule.description || "",
      changeStatus: matchingSent?.changeStatus || first.changeStatus || "NONE",
      credentialChange:
        matchingSent?.credentialChange || first.credentialChange || null,
      confirmedAt: first.confirmedAt ?? null,
      checkedInAt: first.checkedInAt ?? null,
      checkIn: first.checkIn ?? null,
      requireCheckInQr: first.schedule.requireCheckInQr !== false,
    };
  }, [myAssignments, nowMs, sentChangeByAssignmentId]);

  const hasOpenSelfSignupSlots = useCallback(
    (event) =>
      Boolean(
        event.selfSignup &&
        event.published &&
        Date.parse(event.scheduleAt) > nowMs &&
        typeof event.volunteersNeeded === "number" &&
        event.assignedCount < event.volunteersNeeded,
      ),
    [nowMs],
  );

  const subSchedulesByParentId = useMemo(() => {
    const map = new Map();
    for (const ev of events) {
      if (!ev.parentScheduleId) continue;
      if (!map.has(ev.parentScheduleId)) map.set(ev.parentScheduleId, []);
      map.get(ev.parentScheduleId).push(ev);
    }
    for (const list of map.values()) {
      list.sort(compareScheduleEvents);
    }
    return map;
  }, [events]);

  const { filteredEvents, filteredSubSchedulesByParentId } = useMemo(() => {
    const query = normalizeText(searchQuery);

    const matchesDepartmentScope = (event) => {
      if (isGeneralManager) {
        if (activeMinistryId && event.ministryId !== activeMinistryId) {
          return false;
        }
      } else if (!userIsAdmin) {
        const belongsToActiveMinistry = activeMinistryId
          ? event.ministryId === activeMinistryId
          : userDepartmentIds.includes(event.ministryId);
        if (!belongsToActiveMinistry) return false;
      }
      if (userIsAdmin && scopeFilter.startsWith("dept:")) {
        const deptId = scopeFilter.slice(5);
        if (event.ministryId !== deptId) return false;
      }
      return true;
    };

    const matchesVolunteerScope = (event) => {
      if (scopeFilter === "my-scales") {
        const isAssigned = event.assignments.some(
          (person) => person.memberId === currentUser.id,
        );
        const wasIndicated = receivedRequestByScheduleId.has(event.id);
        return isAssigned || wasIndicated || hasOpenSelfSignupSlots(event);
      }
      if (scopeFilter === "open-signup") {
        return hasOpenSelfSignupSlots(event);
      }
      return true;
    };

    const subsMap = new Map();
    const topEvents = [];

    for (const event of events) {
      if (event.parentScheduleId) continue;
      if (!matchesDepartmentScope(event)) continue;

      if (!event.isMultiDay) {
        if (
          matchesVolunteerScope(event) &&
          doesEventMatchSearch(event, query)
        ) {
          topEvents.push(event);
        }
        continue;
      }

      const allSubs = subSchedulesByParentId.get(event.id) || [];
      const parentSearchMatch = doesEventMatchSearch(event, query);
      const matchingSubs = allSubs.filter(
        (sub) =>
          matchesVolunteerScope(sub) &&
          (parentSearchMatch || doesEventMatchSearch(sub, query)),
      );
      subsMap.set(event.id, matchingSubs);

      if (scopeFilter === "my-scales" || scopeFilter === "open-signup") {
        if (matchingSubs.length > 0) topEvents.push(event);
      } else if (parentSearchMatch || matchingSubs.length > 0) {
        topEvents.push(event);
      }
    }

    return {
      filteredEvents: topEvents,
      filteredSubSchedulesByParentId: subsMap,
    };
  }, [
    activeMinistryId,
    currentUser.id,
    events,
    hasOpenSelfSignupSlots,
    isGeneralManager,
    receivedRequestByScheduleId,
    scopeFilter,
    searchQuery,
    subSchedulesByParentId,
    userDepartmentIds,
    userIsAdmin,
  ]);

  const isAwaitingMyAttendance = useCallback(
    (event) => {
      if (event.statusTone !== "published") return false;
      const mine = event.assignments.find(
        (person) => person.memberId === currentUser.id,
      );
      if (!mine) return false;
      const changeStatus =
        sentChangeByAssignmentId.get(mine.id)?.changeStatus ||
        mine.changeStatus ||
        "NONE";
      return isAttendancePending(
        attendancePhaseOf({
          assignment: { ...mine, changeStatus },
          scheduleAt: event.scheduleAt,
          endsAt: event.endsAt,
          checkIn: myAssignmentById.get(mine.id)?.checkIn ?? null,
          nowMs,
        }),
      );
    },
    [currentUser.id, myAssignmentById, nowMs, sentChangeByAssignmentId],
  );

  const { orderedEvents, firstPastIndex } = useMemo(() => {
    const isDone = (event) =>
      event.endsAt
        ? Date.parse(event.endsAt) <= nowMs
        : hasEnded(event.scheduleAt, nowMs);
    const hasStarted = (event) => Date.parse(event.scheduleAt) <= nowMs;
    const awaitsMe = (event) =>
      event.isMultiDay
        ? (filteredSubSchedulesByParentId.get(event.id) || []).some(
            (sub) => hasStarted(sub) && isAwaitingMyAttendance(sub),
          )
        : hasStarted(event) && isAwaitingMyAttendance(event);
    const pendingForMe = filteredEvents.filter(awaitsMe);
    const upcoming = filteredEvents.filter(
      (event) => !awaitsMe(event) && !isDone(event),
    );
    const done = filteredEvents.filter(
      (event) => !awaitsMe(event) && isDone(event),
    );
    return {
      orderedEvents: [...pendingForMe, ...upcoming, ...done],
      firstPastIndex:
        done.length > 0 ? pendingForMe.length + upcoming.length : Infinity,
    };
  }, [
    filteredEvents,
    filteredSubSchedulesByParentId,
    isAwaitingMyAttendance,
    nowMs,
  ]);

  const canResolveDeclinesOf = (ministryId) => {
    if (userIsAdmin) return true;
    return (
      isAtLeast(currentUser, ROLES.SCHEDULER_MANAGER) &&
      userDepartmentIds.includes(ministryId)
    );
  };

  const declinesToResolve = events.flatMap((eventItem) =>
    eventItem.published &&
    Date.parse(eventItem.scheduleAt) > nowMs &&
    canResolveDeclinesOf(eventItem.ministryId)
      ? eventItem.assignments
          .filter(
            (person) =>
              person.changeStatus === "DECLINED" &&
              person.memberId !== currentUser?.id,
          )
          .map((person) => ({ event: eventItem, person }))
      : [],
  );
  const nextDeclineToResolve = declinesToResolve[0] ?? null;

  const handleOpenSubstitutionDrawer = () => {
    if (!pendingReceivedRequest) return;
    openWorkspaceDrawer("substitution", { request: pendingReceivedRequest });
  };

  const absenceAssignmentId = absenceTargetSchedule?.assignmentId ?? "";
  useEffect(() => {
    if (!absenceAssignmentId) return undefined;
    let active = true;
    getSubstituteCandidates(absenceAssignmentId).then((res) => {
      if (!active) return;
      setSubstituteCandidates(
        res.ok && Array.isArray(res.data) ? res.data : [],
      );
      if (!res.ok) {
        setAbsenceFormError(
          res.error || "Não foi possível carregar quem pode substituir você.",
        );
      }
    });
    return () => {
      active = false;
    };
  }, [absenceAssignmentId]);

  const handleOpenAbsenceModal = (targetSchedule) => {
    const dialog = absenceDialogRef.current;
    if (!dialog || dialog.open || !targetSchedule?.assignmentId) return;

    setAbsenceTargetSchedule(targetSchedule);
    setSuggestedSubstituteId("");
    setAbsenceFormError("");
    setIsSubmittingAbsence(false);
    dialog.returnValue = "";
    setSubstituteCandidates(null);
    dialog.showModal();
  };
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    linkedAbsenceIdRef.current = params.get("absence") ?? "";
    if (params.has("scope") || params.has("absence")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    const assignmentId = linkedAbsenceIdRef.current;
    if (!assignmentId) return;
    const assignment = myAssignments.find((item) => item.id === assignmentId);
    if (!assignment?.schedule) return;
    linkedAbsenceIdRef.current = "";
    const { dateIso, time } = extractDateAndTimeInZone(
      assignment.schedule.scheduleAt,
      APP_TIME_ZONE,
    );
    handleOpenAbsenceModal({
      assignmentId: assignment.id,
      scheduleId: assignment.schedule.id,
      ministryId: assignment.schedule.department?.id || "",
      ministryName: assignment.schedule.department?.name || "",
      title: assignment.schedule.name,
      fullDateLabel: formatScheduleDateDisplay(dateIso).fullDateLabel,
      time,
      scheduleAt: assignment.schedule.scheduleAt,
      changeStatus: assignment.changeStatus || "NONE",
      checkIn: assignment.checkIn ?? null,
    });
  }, [myAssignments]);

  const handleAbsenceDialogClose = () => {
    const dialog = absenceDialogRef.current;
    if (dialog) {
      dialog.returnValue = "";
    }
    setAbsenceTargetSchedule(null);
    setSuggestedSubstituteId("");
    setSubstituteCandidates(null);
    setAbsenceFormError("");
    setIsSubmittingAbsence(false);
  };

  const absenceRequiresSubstitute =
    absenceTargetSchedule?.changeStatus === "DECLINED";
  const absenceModalContent = describeAbsenceModal({
    requiresSubstitute: absenceRequiresSubstitute,
    substituteName: substituteCandidates?.find(
      (candidate) => candidate.credential.id === suggestedSubstituteId,
    )?.credential.name,
  });

  const handleAbsenceSubmit = async (event) => {
    event.preventDefault();
    if (isSubmittingAbsence || !absenceTargetSchedule?.assignmentId) return;
    if (absenceRequiresSubstitute && !suggestedSubstituteId) return;

    setAbsenceFormError("");
    setIsSubmittingAbsence(true);

    const assignmentId = absenceTargetSchedule.assignmentId;
    const res = suggestedSubstituteId
      ? await requestScheduleChange({
          assignmentId,
          substituteId: suggestedSubstituteId,
        })
      : await declineAssignment(assignmentId);
    setIsSubmittingAbsence(false);

    if (!res.ok) {
      setAbsenceFormError(
        res.error ||
          (suggestedSubstituteId
            ? "Não foi possível enviar o pedido de substituição."
            : "Não foi possível avisar que você não vai participar."),
      );
      return;
    }

    const chosen = substituteCandidates?.find(
      (candidate) => candidate.credential.id === suggestedSubstituteId,
    );
    absenceDialogRef.current?.close("confirm");
    await refreshSchedules();
    broadcastWorkspaceSync();
    toast.success(
      chosen
        ? `Pedido enviado para ${chosen.credential.name}.`
        : "Pronto! Os líderes do ministério foram avisados e vão escolher alguém para o seu lugar.",
    );
  };

  const handleCancelAbsence = async (assignmentId, fullDateLabel) => {
    if (cancelingAssignmentId || !assignmentId) return;

    setCancelingAssignmentId(assignmentId);
    const res = await cancelChangeRequest(assignmentId);
    setCancelingAssignmentId("");

    if (!res.ok) {
      toast.error(
        res.error || "Não foi possível cancelar o pedido de substituição.",
      );
      return;
    }

    await refreshSchedules();
    broadcastWorkspaceSync();
    toast.success(
      fullDateLabel
        ? `Participação mantida na escala de ${fullDateLabel}.`
        : "Pedido de substituição cancelado.",
    );
  };

  const renderAttendanceActions = (target, variant) => {
    const isHero = variant === "hero";
    const secondaryClass = `${styles.cardActionButton} ${styles.cardWithdrawButton} ${
      isHero ? styles.heroActionButton : ""
    }`;
    const primaryClass = isHero
      ? styles.heroPrimaryButton
      : `${styles.cardActionButton} ${styles.cardSignupButton}`;
    const isBeforeStart = nowMs < Date.parse(target.scheduleAt);
    const isCanceling = cancelingAssignmentId === target.assignmentId;

    const absenceButton = isBeforeStart && (
      <button
        type="button"
        className={secondaryClass}
        onClick={() => handleOpenAbsenceModal(target)}
      >
        {target.changeStatus === "REJECTED"
          ? "Indicar outra pessoa"
          : target.changeStatus === "DECLINED"
            ? "Indicar substituto"
            : "Não conseguirei participar"}
      </button>
    );

    switch (target.phase) {
      case ATTENDANCE_PHASE.SUBSTITUTION_REQUESTED:
        return (
          <button
            type="button"
            disabled={isCanceling}
            className={secondaryClass}
            onClick={() =>
              handleCancelAbsence(target.assignmentId, target.fullDateLabel)
            }
          >
            {isCanceling ? "Cancelando..." : "Cancelar pedido de troca"}
          </button>
        );
      case ATTENDANCE_PHASE.DECLINED:
        return (
          <>
            {absenceButton}
            <button
              type="button"
              className={primaryClass}
              onClick={() =>
                openConfirmModal({
                  type: "confirm-presence",
                  attendance: target,
                })
              }
            >
              <CheckCircleIcon />
              <span>Vou participar</span>
            </button>
          </>
        );
      case ATTENDANCE_PHASE.NEEDS_CONFIRMATION:
        return (
          <>
            {absenceButton}
            <button
              type="button"
              className={primaryClass}
              onClick={() =>
                openConfirmModal({
                  type: "confirm-presence",
                  attendance: target,
                })
              }
            >
              <CheckCircleIcon />
              <span>Confirmar presença</span>
            </button>
          </>
        );
      case ATTENDANCE_PHASE.WAITING_CHECK_IN:
        return (
          <>
            {absenceButton}
            {isHero && (
              <button type="button" disabled className={primaryClass}>
                <ClockIcon />
                <span>
                  {target.checkIn
                    ? `Check-in às ${formatClock(target.checkIn.opensAt)}`
                    : "Check-in em breve"}
                </span>
              </button>
            )}
          </>
        );
      case ATTENDANCE_PHASE.CHECK_IN_OPEN:
        if (target.requireCheckInQr === false) {
          return (
            <>
              {absenceButton}
              <button
                type="button"
                className={primaryClass}
                onClick={() =>
                  openConfirmModal({ type: "check-in", attendance: target })
                }
              >
                <CheckCircleIcon />
                <span>Fazer check-in</span>
              </button>
            </>
          );
        }
        return (
          <>
            {absenceButton}
            <button
              type="button"
              disabled={isMobileDevice !== true}
              title={
                isMobileDevice === false
                  ? "Check-in indisponível no computador. Use a câmera do celular."
                  : undefined
              }
              className={primaryClass}
              onClick={() => {
                if (isMobileDevice === true) {
                  setCheckInModalTarget(target);
                }
              }}
            >
              {isMobileDevice === false ? <SmartphoneIcon /> : <QrCodeIcon />}
              <span>Fazer check-in</span>
            </button>
          </>
        );
      default:
        return null;
    }
  };

  const handleCheckInSuccess = useCallback(async () => {
    await refreshSchedules();
    broadcastWorkspaceSync();
  }, [broadcastWorkspaceSync, refreshSchedules]);

  const openCreateScheduleDrawer = () => {
    if (!canManageAny) return;
    openWorkspaceDrawer("schedule-form", {
      mode: "create",
      scheduleWindow,
    });
  };

  const openEditScheduleDrawer = (eventItem) => {
    if (!eventItem) return;
    if (eventItem.parentScheduleId) {
      const parent = events.find(
        (item) => item.id === eventItem.parentScheduleId,
      );
      if (parent) {
        openWorkspaceDrawer("sub-schedule-form", {
          mode: "edit",
          parentSchedule: parent,
          subSchedule: eventItem,
          existingSubSchedules: subSchedulesByParentId.get(parent.id) || [],
          scheduleWindow,
        });
        return;
      }
    }
    openWorkspaceDrawer("schedule-form", {
      mode: "edit",
      event: eventItem,
      scheduleWindow,
    });
  };

  const openCreateSubScheduleDrawer = (parentEvent) => {
    if (!parentEvent) return;
    openWorkspaceDrawer("sub-schedule-form", {
      mode: "create",
      parentSchedule: parentEvent,
      existingSubSchedules: subSchedulesByParentId.get(parentEvent.id) || [],
      scheduleWindow,
    });
  };

  const openConfirmModal = (payload) => {
    const dialog = confirmDialogRef.current;
    if (!dialog || dialog.open) return;

    setConfirmModal(payload);
    setConfirmError("");
    setIsConfirmingAction(false);
    dialog.returnValue = "";
    dialog.showModal();
    window.requestAnimationFrame(() => {
      confirmCancelBtnRef.current?.focus();
    });
  };

  const handleConfirmDialogClose = () => {
    const dialog = confirmDialogRef.current;
    if (dialog) {
      dialog.returnValue = "";
    }
    setConfirmModal(null);
    setConfirmError("");
    setIsConfirmingAction(false);
  };

  const handleConfirmActionSubmit = async (event) => {
    event.preventDefault();
    if (isConfirmingAction || !confirmModal) return;

    setConfirmError("");
    setIsConfirmingAction(true);

    if (confirmModal.type === "confirm-presence" && confirmModal.attendance) {
      const target = confirmModal.attendance;
      const res = await confirmPresence(target.assignmentId);

      if (!res.ok) {
        setIsConfirmingAction(false);
        setConfirmError(
          res.error || "Não foi possível confirmar sua presença.",
        );
        return;
      }

      const refreshing = refreshSchedules();
      await closeDialogWithSuccess(confirmDialogRef.current, {
        label: "Presença confirmada",
        caption: target.title,
      });
      await refreshing;
      broadcastWorkspaceSync();
      return;
    }

    if (confirmModal.type === "sign-up" && confirmModal.event) {
      const target = confirmModal.event;
      const res = await signUpForSchedule(target.id);

      if (!res.ok) {
        setIsConfirmingAction(false);
        setConfirmError(
          res.error || "Não foi possível realizar sua inscrição.",
        );
        return;
      }

      const refreshing = refreshSchedules();
      await closeDialogWithSuccess(confirmDialogRef.current, {
        label: "Inscrição feita",
        caption: "Sua presença já está confirmada",
      });
      await refreshing;
      broadcastWorkspaceSync();
      return;
    }

    if (confirmModal.type === "check-in" && confirmModal.attendance) {
      const target = confirmModal.attendance;
      const res = await checkInToSchedule(target.assignmentId);

      if (!res.ok) {
        setIsConfirmingAction(false);
        setConfirmError(res.error || "Não foi possível fazer o check-in.");
        return;
      }

      const refreshing = refreshSchedules();
      await closeDialogWithSuccess(confirmDialogRef.current, {
        variant: "check-in",
        label: "Check-in feito",
        caption: `${target.title} · ${target.time}`,
      });
      await refreshing;
      broadcastWorkspaceSync();
      return;
    }

    if (confirmModal.type === "delete" && confirmModal.event) {
      const targetName = confirmModal.event.title;
      const res = await deleteSchedule(confirmModal.event.id);
      setIsConfirmingAction(false);

      if (!res.ok) {
        setConfirmError(res.error || "Não foi possível excluir a escala.");
        return;
      }

      confirmDialogRef.current?.close("confirm");
      await refreshSchedules();
      broadcastWorkspaceSync();
      toast.success(`Escala "${targetName}" excluída definitivamente.`);
      return;
    }

    if (confirmModal.type === "publish-one" && confirmModal.event) {
      const targetName = confirmModal.event.title;
      const res = await updateSchedule(confirmModal.event.id, {
        published: true,
      });
      setIsConfirmingAction(false);

      if (!res.ok) {
        setConfirmError(res.error || "Não foi possível publicar a escala.");
        return;
      }

      confirmDialogRef.current?.close("confirm");
      await refreshSchedules();
      broadcastWorkspaceSync();
      toast.success(`Escala "${targetName}" publicada para a equipe.`);
      return;
    }

    if (confirmModal.type === "publish-all") {
      const results = await Promise.all(
        draftEvents.map((item) => updateSchedule(item.id, { published: true })),
      );
      setIsConfirmingAction(false);

      const failed = results.filter((r) => !r.ok);
      const publishedCount = results.length - failed.length;

      if (publishedCount > 0) {
        await refreshSchedules();
        broadcastWorkspaceSync();
      }

      if (failed.length > 0) {
        setConfirmError(
          failed[0].error ||
            `Não foi possível publicar ${failed.length} escala(s).`,
        );
        return;
      }

      confirmDialogRef.current?.close("confirm");
      toast.success(
        `Todas as ${publishedCount} escala(s) pendentes foram publicadas.`,
      );
      return;
    }

    if (
      confirmModal.type === "delete-song" &&
      confirmModal.event &&
      confirmModal.song
    ) {
      const targetTitle = confirmModal.song.title;
      const res = await removeSongFromSchedule(
        confirmModal.event.id,
        confirmModal.song.id,
      );
      setIsConfirmingAction(false);

      if (!res.ok) {
        setConfirmError(res.error || "Não foi possível remover a música.");
        return;
      }

      confirmDialogRef.current?.close("confirm");
      await refreshSchedules({ silent: true });
      notifySongsChanged();
      broadcastWorkspaceSync();
      toast.success(`"${targetTitle}" removida da escala.`);
    }
  };

  const toggleSongsSection = (scheduleId) => {
    setExpandedSongsScheduleId((prev) =>
      prev === scheduleId ? "" : scheduleId,
    );
  };

  const handleReorderScheduleSongs = async (eventItem, fromIndex, toIndex) => {
    if (
      !eventItem ||
      reorderingSongScheduleId === eventItem.id ||
      fromIndex === toIndex
    ) {
      return;
    }

    const songs = Array.isArray(eventItem.songs) ? eventItem.songs : [];
    if (
      fromIndex < 0 ||
      fromIndex >= songs.length ||
      toIndex < 0 ||
      toIndex >= songs.length
    ) {
      return;
    }

    const previousSongs = songs.slice();
    const reordered = songs.slice();
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);

    setEvents((prev) =>
      prev.map((item) =>
        item.id === eventItem.id ? { ...item, songs: reordered } : item,
      ),
    );
    setReorderingSongScheduleId(eventItem.id);

    const res = await reorderSongsInSchedule(
      eventItem.id,
      reordered.map((song) => song.id),
    );
    setReorderingSongScheduleId("");

    if (!res.ok) {
      setEvents((prev) =>
        prev.map((item) =>
          item.id === eventItem.id ? { ...item, songs: previousSongs } : item,
        ),
      );
      toast.error(res.error || "Não foi possível reordenar as músicas.");
      return;
    }

    await refreshSchedules({ silent: true });
    notifySongsChanged();
    broadcastWorkspaceSync();
  };

  const songManageableSchedules = useMemo(
    () =>
      events.filter(
        (item) => !item.isMultiDay && canManageScheduleSongs(currentUser, item),
      ),
    [currentUser, events],
  );

  const nextUserFullEvent = useMemo(
    () =>
      nextUserSchedule
        ? events.find((ev) => ev.id === nextUserSchedule.scheduleId) || null
        : null,
    [events, nextUserSchedule],
  );

  const renderEventSongsSection = (
    eventItem,
    { sectionId = eventItem.id } = {},
  ) => {
    if (eventItem?.isMultiDay || !eventItem?.departmentHasSongs) return null;

    const canManageEventSongs = canManageScheduleSongs(currentUser, eventItem);
    const eventSongs = Array.isArray(eventItem.songs) ? eventItem.songs : [];

    if (!canManageEventSongs && eventSongs.length === 0) {
      return null;
    }

    const copyTargetSchedules =
      eventSongs.length > 0
        ? songManageableSchedules.filter((target) => target.id !== eventItem.id)
        : [];

    return (
      <EventSongsSection
        eventItem={eventItem}
        sectionId={sectionId}
        canManageEventSongs={canManageEventSongs}
        copyTargetSchedules={copyTargetSchedules}
        isExpanded={expandedSongsScheduleId === sectionId}
        onToggleExpand={toggleSongsSection}
        onExpand={setExpandedSongsScheduleId}
        isReordering={reorderingSongScheduleId === eventItem.id}
        onReorderSongs={handleReorderScheduleSongs}
        onOpenCopySet={(sourceSchedule, targetSchedules) =>
          openWorkspaceDrawer("song-copy-set", {
            sourceSchedule,
            targetSchedules,
          })
        }
        onOpenAddSong={(schedule, onSaved) =>
          openWorkspaceDrawer("song-picker", {
            mode: "create",
            schedule,
            onSaved,
          })
        }
        onOpenLyrics={(schedule, song, canManage) =>
          openWorkspaceDrawer("song-lyrics", {
            schedule,
            song,
            canManage,
          })
        }
        onOpenEditSong={(schedule, song) =>
          openWorkspaceDrawer("song-picker", {
            mode: "edit",
            schedule,
            song,
          })
        }
        onDeleteSong={(event, song) =>
          openConfirmModal({
            type: "delete-song",
            event,
            song,
          })
        }
      />
    );
  };

  const renderLeafCard = (event, { isPastCard, isSubSchedule = false }) => {
    const isPublished = event.statusTone === "published";
    const myEventAssignment = event.assignments.find(
      (person) => person.memberId === currentUser.id,
    );
    const isUserScheduled = Boolean(myEventAssignment);
    const myChangeRequest = myEventAssignment
      ? sentChangeByAssignmentId.get(myEventAssignment.id) || null
      : null;
    const myChangeStatus =
      myChangeRequest?.changeStatus ||
      myEventAssignment?.changeStatus ||
      "NONE";
    const canManageThis = canManageScheduleOf(currentUser, event.ministryId);
    const isInEditableWindow =
      !scheduleWindow ||
      isScheduleAtInsideWindow(event.scheduleAt, scheduleWindow);
    const isMemberOfDepartment = userDepartmentIds.includes(event.ministryId);
    const isUpcoming = Date.parse(event.scheduleAt) > nowMs;
    const canDeleteSchedule =
      canManageThis &&
      (!event.agendaEventId || event.parentScheduleId || isManagementOnly) &&
      (isInEditableWindow || isAtLeast(currentUser, ROLES.DEPARTMENT_MANAGER));
    const receivedRequest = receivedRequestByScheduleId.get(event.id) ?? null;
    const canSelfAct =
      !userIsAdmin &&
      isMemberOfDepartment &&
      isPublished &&
      event.selfSignup &&
      isUpcoming;
    const myAttendance =
      isPublished && myEventAssignment
        ? (() => {
            const assignment = {
              ...myEventAssignment,
              changeStatus: myChangeStatus,
            };
            const checkIn =
              myAssignmentById.get(myEventAssignment.id)?.checkIn ?? null;
            return {
              assignmentId: myEventAssignment.id,
              scheduleId: event.id,
              ministryId: event.ministryId,
              ministryName: event.ministryName,
              title: event.title,
              fullDateLabel: event.fullDateLabel,
              time: event.time,
              scheduleAt: event.scheduleAt,
              changeStatus: myChangeStatus,
              checkIn,
              requireCheckInQr: event.requireCheckInQr !== false,
              phase: attendancePhaseOf({
                assignment,
                scheduleAt: event.scheduleAt,
                endsAt: event.endsAt,
                checkIn,
                nowMs,
              }),
            };
          })()
        : null;
    const attentionReason = attentionReasonOf(event, nowMs);
    const myAttendanceActions = myAttendance
      ? renderAttendanceActions(myAttendance, "card")
      : null;
    const hasFreeSlots =
      typeof event.volunteersNeeded === "number" &&
      event.assignedCount < event.volunteersNeeded;

    const cardClassName = isSubSchedule
      ? `${styles.multiDaySubCard} ${
          isUserScheduled && isPublished ? styles.multiDaySubCardAssigned : ""
        } ${isPastCard ? styles.multiDaySubCardPast : ""}`
      : `${styles.eventCard} ${
          !isPublished
            ? styles.eventCardDraft
            : isUserScheduled
              ? styles.eventCardAssigned
              : ""
        } ${isPastCard ? styles.eventCardPast : ""}`;

    return (
      <article
        key={event.id}
        data-user-scheduled={isUserScheduled ? "true" : undefined}
        className={cardClassName}
      >
        <header className={styles.eventHeader}>
          <div className={styles.eventDateTile}>
            <span
              className={`${styles.eventDay} ${
                event.endDateIso > event.dateIso ? styles.eventDayRange : ""
              }`}
            >
              {event.dayLabel || event.day}
            </span>
            <span className={styles.eventMonth}>{event.monthShort}</span>
            {attentionReason && (
              <span
                role="img"
                aria-label={`Precisa de atenção: ${attentionReason}`}
                title={attentionReason}
                className={`${styles.attentionIndicator} ${styles.eventTileAttention}`}
              />
            )}
            {!isSubSchedule && event.agendaEventId && (
              <div className={styles.eventTileBadges}>
                <span
                  role="img"
                  aria-label="Evento da Agenda Anual"
                  title="Evento da Agenda Anual"
                  className={styles.eventAgendaBadge}
                >
                  <CalendarDaysIcon />
                </span>
              </div>
            )}
          </div>

          <div
            className={`${styles.eventHeading} ${isSubSchedule ? styles.eventHeadingSub : ""}`}
          >
            {!isSubSchedule && (
              <h3 className={styles.eventTitle}>{event.title}</h3>
            )}
            <p
              className={`${styles.eventMeta} ${isSubSchedule ? styles.eventMetaSub : ""}`}
            >
              <span
                className={`${styles.eventMetaTime} ${isSubSchedule ? styles.eventMetaTimeSub : ""}`}
              >
                <ClockIcon />
                {event.time}
              </span>
              <span>{event.weekdayRangeLabel || event.weekdayFull}</span>
            </p>
            {(!isSubSchedule ||
              (isUserScheduled && isPublished) ||
              event.selfSignup) && (
              <div className={styles.eventChips}>
                {!isSubSchedule && (
                  <span className={styles.eventMinistryChip}>
                    <UsersIcon />
                    {event.ministryName}
                  </span>
                )}
                {isUserScheduled && isPublished && (
                  <span
                    className={`${styles.eventChip} ${styles.eventChipAccent}`}
                  >
                    Sua escala
                  </span>
                )}
                {!isSubSchedule && !isPublished && (
                  <span className={styles.eventChip}>{event.statusLabel}</span>
                )}
                {event.selfSignup && (
                  <span className={styles.eventChip}>
                    <UserPlusIcon />
                    Inscrição voluntária
                  </span>
                )}
              </div>
            )}
          </div>

          {(canDeleteSchedule || (canManageThis && isInEditableWindow)) && (
            <div className={styles.eventIconActions}>
              {canDeleteSchedule && (
                <button
                  type="button"
                  aria-label={`Excluir ${isSubSchedule ? `subescala de ${event.fullDateLabel}` : event.title}`}
                  title="Excluir"
                  className={`${styles.eventIconButton} ${styles.eventIconButtonDanger}`}
                  onClick={() => openConfirmModal({ type: "delete", event })}
                >
                  <TrashIcon />
                </button>
              )}
              {canManageThis && isInEditableWindow && (
                <button
                  type="button"
                  aria-label={`Editar ${isSubSchedule ? `subescala de ${event.fullDateLabel}` : event.title}`}
                  title="Editar"
                  className={styles.eventIconButton}
                  onClick={() => openEditScheduleDrawer(event)}
                >
                  <PencilIcon />
                </button>
              )}
            </div>
          )}
        </header>

        {event.details && (
          <div className={styles.eventDetailsNote}>
            <InfoCircleIcon className={styles.factIcon} />
            <span>{event.details}</span>
          </div>
        )}

        {event.assignments.length === 0 ? (
          <p className={styles.emptyAssignmentsHint}>
            <UsersIcon />
            <span>
              {event.selfSignup
                ? "Nenhuma inscrição voluntária ainda"
                : "Ninguém escalado ainda"}
            </span>
          </p>
        ) : (
          <ScheduleTeam
            members={event.assignments.map((person) => {
              const status = isPublished
                ? attendanceStatusOf(person)
                : DRAFT_STATUS;
              return {
                id: person.id,
                name: person.name,
                initials: person.initials,
                tone: status.tone,
                label: status.label,
                canReplace:
                  REPLACEABLE_STATUSES.has(person.changeStatus) &&
                  isUpcoming &&
                  canResolveDeclinesOf(event.ministryId),
                person,
              };
            })}
            isDraft={!isPublished}
            capacity={event.selfSignup ? event.volunteersNeeded || null : null}
            onReplace={(member) =>
              openWorkspaceDrawer("replace-declined", {
                event,
                person: member.person,
              })
            }
          />
        )}

        {renderEventSongsSection(event, { sectionId: event.id })}

        {myAttendance?.phase === ATTENDANCE_PHASE.CHECK_IN_OPEN &&
          myAttendance.requireCheckInQr !== false &&
          isMobileDevice === false && (
            <div className={styles.desktopCheckInNotice} role="status">
              <SmartphoneIcon className={styles.desktopCheckInIcon} />
              <span>
                Check-in indisponível no computador: acesse pelo celular para
                ler o QR Code da igreja com a câmera.
              </span>
            </div>
          )}

        {((receivedRequest && isUpcoming) ||
          (canSelfAct && !isUserScheduled && !event.signedUp && hasFreeSlots) ||
          myAttendanceActions ||
          (!isSubSchedule &&
            canManageThis &&
            isInEditableWindow &&
            !isPublished)) && (
          <div className={styles.eventActionsBar}>
            {receivedRequest && isUpcoming && (
              <button
                type="button"
                className={`${styles.cardActionButton} ${styles.cardSignupButton}`}
                onClick={() =>
                  openWorkspaceDrawer("substitution", {
                    request: receivedRequest,
                  })
                }
              >
                <SwapIcon />
                <span>Substituir</span>
              </button>
            )}
            {canSelfAct &&
              !isUserScheduled &&
              !event.signedUp &&
              hasFreeSlots && (
                <button
                  type="button"
                  className={`${styles.cardActionButton} ${styles.cardSignupButton}`}
                  onClick={() => openConfirmModal({ type: "sign-up", event })}
                >
                  <UserPlusIcon />
                  <span>Inscrever-me</span>
                </button>
              )}

            {myAttendanceActions}

            {!isSubSchedule &&
              canManageThis &&
              isInEditableWindow &&
              !isPublished && (
                <button
                  type="button"
                  className={`${styles.cardActionButton} ${styles.cardPublishButton}`}
                  onClick={() =>
                    openConfirmModal({ type: "publish-one", event })
                  }
                >
                  <SendIcon />
                  <span>Publicar</span>
                </button>
              )}
          </div>
        )}
      </article>
    );
  };

  const renderMultiDayCard = (topEvent, { isPast }) => {
    const isPublished = topEvent.statusTone === "published";
    const canManageThis = canManageScheduleOf(currentUser, topEvent.ministryId);
    const isInEditableWindow =
      !scheduleWindow ||
      isScheduleAtInsideWindow(topEvent.scheduleAt, scheduleWindow);
    const canDeleteParent =
      canManageThis &&
      (!topEvent.agendaEventId || isManagementOnly) &&
      (isInEditableWindow || isAtLeast(currentUser, ROLES.DEPARTMENT_MANAGER));
    const visibleSubs = filteredSubSchedulesByParentId.get(topEvent.id) || [];
    const parentHasUser =
      isPublished &&
      visibleSubs.some((sub) =>
        sub.assignments.some((p) => p.memberId === currentUser.id),
      );

    return (
      <article
        data-user-scheduled={parentHasUser ? "true" : undefined}
        className={`${styles.eventCard} ${
          !isPublished
            ? styles.eventCardDraft
            : parentHasUser
              ? styles.eventCardAssigned
              : ""
        } ${isPast ? styles.eventCardPast : ""}`}
      >
        <header className={styles.eventHeader}>
          <div className={styles.eventDateTile}>
            <span className={`${styles.eventDay} ${styles.eventDayRange}`}>
              {topEvent.dayLabel || topEvent.day}
            </span>
            <span className={styles.eventMonth}>{topEvent.monthShort}</span>
            <div className={styles.eventTileBadges}>
              {topEvent.agendaEventId && (
                <span
                  role="img"
                  aria-label="Evento da Agenda Anual"
                  title="Evento da Agenda Anual"
                  className={styles.eventAgendaBadge}
                >
                  <CalendarDaysIcon />
                </span>
              )}
              <span
                role="img"
                aria-label="Escala com subescalas"
                title="Escala com subescalas"
                className={styles.eventAgendaBadge}
              >
                <ListTreeIcon />
              </span>
            </div>
          </div>

          <div className={styles.eventHeading}>
            <h3 className={styles.eventTitle}>{topEvent.title}</h3>
            <p className={styles.eventMeta}>
              <span className={styles.eventMetaTime}>
                <ClockIcon />
                {topEvent.timeRangeLabel || topEvent.time}
              </span>
              <span>{topEvent.weekdayRangeLabel || topEvent.weekdayFull}</span>
            </p>
            <div className={styles.eventChips}>
              <span className={styles.eventMinistryChip}>
                <UsersIcon />
                {topEvent.ministryName}
              </span>
              {!isPublished && (
                <span className={styles.eventChip}>{topEvent.statusLabel}</span>
              )}
            </div>
          </div>

          {(canDeleteParent || (canManageThis && isInEditableWindow)) && (
            <div className={styles.eventIconActions}>
              {canDeleteParent && (
                <button
                  type="button"
                  aria-label={`Excluir ${topEvent.title}`}
                  title="Excluir"
                  className={`${styles.eventIconButton} ${styles.eventIconButtonDanger}`}
                  onClick={() =>
                    openConfirmModal({ type: "delete", event: topEvent })
                  }
                >
                  <TrashIcon />
                </button>
              )}
              {canManageThis && isInEditableWindow && (
                <button
                  type="button"
                  aria-label={`Editar ${topEvent.title}`}
                  title="Editar"
                  className={styles.eventIconButton}
                  onClick={() => openEditScheduleDrawer(topEvent)}
                >
                  <PencilIcon />
                </button>
              )}
            </div>
          )}
        </header>

        {topEvent.details && (
          <div className={styles.eventDetailsNote}>
            <InfoCircleIcon className={styles.factIcon} />
            <span>{topEvent.details}</span>
          </div>
        )}

        <section
          className={styles.multiDaySubSection}
          aria-label={`Subescalas de ${topEvent.title}`}
        >
          <div className={styles.multiDaySubHeader}>
            <span className={styles.multiDaySubTitle}>
              Subescalas ({visibleSubs.length})
            </span>
            {canManageThis && isInEditableWindow && (
              <div className={styles.eventActionsBar}>
                <button
                  type="button"
                  className={styles.addSubScheduleButton}
                  onClick={() => openCreateSubScheduleDrawer(topEvent)}
                >
                  <PlusIcon />
                  <span>Adicionar subescala</span>
                </button>
                {!isPublished && (
                  <button
                    type="button"
                    className={`${styles.cardActionButton} ${styles.cardPublishButton}`}
                    onClick={() =>
                      openConfirmModal({ type: "publish-one", event: topEvent })
                    }
                  >
                    <SendIcon />
                    <span>Publicar</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {visibleSubs.length === 0 ? (
            <p className={styles.multiDayEmpty}>
              Nenhuma subescala adicionada ainda.
              {canManageThis && isInEditableWindow
                ? " Clique em Adicionar subescala para escalar um dia."
                : ""}
            </p>
          ) : (
            <div className={styles.multiDaySubList}>
              {visibleSubs.map((sub) => {
                const subPast =
                  (sub.endsAt
                    ? Date.parse(sub.endsAt) <= nowMs
                    : hasEnded(sub.scheduleAt, nowMs)) &&
                  !isAwaitingMyAttendance(sub);
                return renderLeafCard(sub, {
                  isPastCard: subPast,
                  isSubSchedule: true,
                });
              })}
            </div>
          )}
        </section>
      </article>
    );
  };

  const confirmModalContent = describeConfirmModal(confirmModal);

  const heroAttendance = nextUserSchedule
    ? describeHeroAttendance(nextUserSchedule, nowMs, isMobileDevice)
    : null;

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || scopeFilter !== defaultScopeFilter;

  const handleResetFilters = () => {
    setSearchQuery("");
    setScopeFilter(defaultScopeFilter);
  };

  const exportableFilteredEvents = useMemo(
    () =>
      filteredEvents.flatMap((ev) =>
        ev.isMultiDay ? filteredSubSchedulesByParentId.get(ev.id) || [] : [ev],
      ),
    [filteredEvents, filteredSubSchedulesByParentId],
  );

  const resolveExportScopeTitle = () => {
    const findMinistryNameById = (id) =>
      departments.find((dept) => dept.id === id)?.name ||
      userManagedDepartments.find((dept) => dept.id === id)?.name ||
      "";

    const publishedFiltered = exportableFilteredEvents.filter((ev) =>
      Boolean(ev.published),
    );
    const uniqueExportMinistries = [
      ...new Set(
        publishedFiltered.map((ev) => ev.ministryName).filter(Boolean),
      ),
    ];

    if (scopeFilter.startsWith("dept:")) {
      const deptId = scopeFilter.slice(5);
      return (
        findMinistryNameById(deptId) ||
        uniqueExportMinistries[0] ||
        "Ministério"
      );
    }

    if (scopeFilter === "my-scales") {
      if (!activeMinistry?.isGlobal && activeMinistry?.name) {
        return `${activeMinistry.name} (Minhas escalas)`;
      }
      return "Minhas Escalas";
    }

    if (scopeFilter === "open-signup") {
      if (uniqueExportMinistries.length === 1) {
        return `${uniqueExportMinistries[0]} (Vagas abertas)`;
      }
      if (!activeMinistry?.isGlobal && activeMinistry?.name) {
        return `${activeMinistry.name} (Vagas abertas)`;
      }
      return "Vagas Abertas";
    }

    if (isGeneralManager) {
      return (
        activeMinistry?.name ||
        findMinistryNameById(activeMinistryId) ||
        uniqueExportMinistries[0] ||
        "Ministério"
      );
    }

    if (uniqueExportMinistries.length === 1) {
      return uniqueExportMinistries[0];
    }

    return userIsAdmin ? "Todos os Ministérios" : "Escala Geral";
  };

  const handleExportMonthlySchedule = async () => {
    if (isExportingSchedule) return;

    const payload = buildMonthlyExportPayload({
      events: exportableFilteredEvents,
      scopeTitle: resolveExportScopeTitle(),
      filterHint: searchQuery.trim(),
      lastDayIso: scheduleWindow?.lastEditableDay,
    });

    if (payload.totalSchedules === 0) {
      toast.error("Não há escalas publicadas no filtro selecionado.");
      return;
    }

    setIsExportingSchedule(true);
    try {
      await exportMonthlySchedulePng(payload);
      toast.success(
        `Escala exportada (${payload.totalSchedules} ${
          payload.totalSchedules === 1 ? "escala" : "escalas"
        }).`,
      );
    } catch (error) {
      toast.error(
        error?.message || "Não foi possível exportar a imagem da escala.",
      );
    } finally {
      setIsExportingSchedule(false);
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headerLead}>
          <h1 className={styles.pageTitle}>Escala do mês</h1>
          <p className={styles.pageSubtitle}>
            {canManageAny
              ? "Crie e publique as escalas, acompanhe as confirmações e resolva substituições."
              : "Veja suas escalas, confirme presença, faça check-in e inscreva-se em vagas abertas."}
          </p>
        </div>

        {(canManageAny || canExportSchedule) && (
          <QuickActions className={styles.headerActions}>
            {canManageAny && draftEvents.length > 0 && (
              <button
                type="button"
                className={styles.publishAllButton}
                onClick={() =>
                  openConfirmModal({
                    type: "publish-all",
                    count: draftEvents.length,
                  })
                }
              >
                <SendIcon />
                <span>Publicar pendentes</span>
                <span data-badge="" className={styles.publishAllCount}>
                  {draftEvents.length}
                </span>
              </button>
            )}

            {canManageAny && autoAssignableSchedules.length > 0 && (
              <button
                type="button"
                className={styles.autoAssignButton}
                onClick={() =>
                  openWorkspaceDrawer("auto-assign", {
                    schedules: autoAssignableSchedules,
                  })
                }
              >
                <UsersIcon />
                <span>Distribuição automática</span>
              </button>
            )}

            {canManageAny && (
              <button
                type="button"
                data-tone="primary"
                className={styles.newScheduleButton}
                onClick={openCreateScheduleDrawer}
              >
                <CalendarPlusIcon />
                <span>Nova escala</span>
              </button>
            )}

            {canExportSchedule && (
              <button
                type="button"
                disabled={isLoadingSchedules || isExportingSchedule}
                aria-busy={isExportingSchedule}
                className={styles.exportScheduleButton}
                onClick={handleExportMonthlySchedule}
              >
                <DownloadIcon />
                <span>
                  {isExportingSchedule ? "Exportando..." : "Exportar escala"}
                </span>
              </button>
            )}
          </QuickActions>
        )}
      </header>

      {pendingReceivedRequest && (
        <section
          className={styles.substitutionBanner}
          aria-label="Solicitação de substituição"
        >
          <div className={styles.substitutionMain}>
            <span className={styles.substitutionIconWrap} aria-hidden="true">
              <SwapIcon />
            </span>

            <div className={styles.substitutionBody}>
              <h2 className={styles.substitutionTitle}>
                {pendingReceivedRequest.credential?.name} indicou você para uma
                substituição
              </h2>
            </div>
          </div>

          <button
            type="button"
            className={styles.detailsButton}
            onClick={handleOpenSubstitutionDrawer}
          >
            <span>Mais detalhes</span>
            <ArrowRightIcon />
          </button>
        </section>
      )}

      {nextDeclineToResolve && (
        <section
          className={styles.substitutionBanner}
          aria-label="Voluntário precisa ser substituído"
        >
          <div className={styles.substitutionMain}>
            <span className={styles.substitutionIconWrap} aria-hidden="true">
              <SwapIcon />
            </span>

            <div className={styles.substitutionBody}>
              <h2 className={styles.substitutionTitle}>
                {nextDeclineToResolve.person.name} não pode participar de{" "}
                {nextDeclineToResolve.event.title} (
                {nextDeclineToResolve.event.fullDateLabel},{" "}
                {nextDeclineToResolve.event.time}) e não indicou ninguém
              </h2>
              {declinesToResolve.length > 1 && (
                <p className={styles.bannerNote}>
                  Mais {declinesToResolve.length - 1}{" "}
                  {declinesToResolve.length === 2
                    ? "pessoa aguarda"
                    : "pessoas aguardam"}{" "}
                  substituição.
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            className={styles.detailsButton}
            onClick={() =>
              openWorkspaceDrawer("replace-declined", nextDeclineToResolve)
            }
          >
            <SwapIcon />
            <span>Substituir</span>
          </button>
        </section>
      )}

      {rejectedRequest && (
        <section
          className={styles.substitutionBanner}
          aria-label="Substituição recusada"
        >
          <div className={styles.substitutionMain}>
            <span className={styles.substitutionIconWrap} aria-hidden="true">
              <SwapIcon />
            </span>

            <div className={styles.substitutionBody}>
              <h2 className={styles.substitutionTitle}>
                {rejectedRequest.substituteName} recusou assumir sua vaga em{" "}
                {rejectedRequest.target.title} (
                {rejectedRequest.target.fullDateLabel},{" "}
                {rejectedRequest.target.time})
              </h2>
            </div>
          </div>

          <div className={styles.bannerActions}>
            <button
              type="button"
              className={`${styles.cardActionButton} ${styles.cardWithdrawButton} ${styles.heroActionButton}`}
              onClick={() => handleOpenAbsenceModal(rejectedRequest.target)}
            >
              Indicar outra pessoa
            </button>
            <button
              type="button"
              className={styles.detailsButton}
              onClick={() =>
                openConfirmModal({
                  type: "confirm-presence",
                  attendance: rejectedRequest.target,
                })
              }
            >
              <CheckCircleIcon />
              <span>Vou participar</span>
            </button>
          </div>
        </section>
      )}

      {nextUserSchedule && (
        <section className={styles.heroCard} aria-label="Sua próxima escala">
          <div className={styles.heroDatePanel}>
            <span className={styles.heroDateLabel}>Sua próxima escala</span>
            <span className={styles.heroDay}>{nextUserSchedule.day}</span>
            <span className={styles.heroMonth}>
              {nextUserSchedule.monthShort}
            </span>
            <span className={styles.heroWeekday}>
              {nextUserSchedule.weekdayFull}
            </span>
          </div>

          <div className={styles.heroBody}>
            <div className={styles.heroTopRow}>
              <div>
                <p className={styles.ministryKicker}>
                  {nextUserSchedule.ministryName}
                </p>
                <h2 className={styles.heroTitle}>{nextUserSchedule.title}</h2>
              </div>

              <span
                className={`${styles.statusPill} ${
                  HERO_PILL_TONE[heroAttendance.pill.tone]
                }`}
              >
                {heroAttendance.pill.label}
              </span>
            </div>

            <div className={styles.heroFacts}>
              <span className={styles.factItem}>
                <CalendarIcon className={styles.factIcon} />
                <span>{nextUserSchedule.fullDateLabel}</span>
              </span>
              <span className={styles.factItem}>
                <ClockIcon className={styles.factIcon} />
                <span>{nextUserSchedule.time}</span>
              </span>
            </div>

            {nextUserSchedule.description && (
              <div className={styles.noticeBox}>
                <InfoCircleIcon className={styles.noticeIcon} />
                <p>{nextUserSchedule.description}</p>
              </div>
            )}

            {nextUserFullEvent &&
              renderEventSongsSection(nextUserFullEvent, {
                sectionId: `hero:${nextUserFullEvent.id}`,
              })}

            <div className={styles.heroFooterRow}>
              <span className={styles.checkInHint}>
                <ClockIcon className={styles.checkInIcon} />
                <span>{heroAttendance.hint}</span>
              </span>

              <div className={styles.heroActions}>
                {renderAttendanceActions(heroAttendance.target, "hero")}
              </div>
            </div>
          </div>
        </section>
      )}

      <search aria-label="Filtrar escalas do mês" className={styles.filterCard}>
        <div className={styles.searchFieldWrap}>
          <label htmlFor={searchInputId} className="visually-hidden">
            Pesquisar pelo nome do evento ou pessoa
          </label>
          <SearchIcon className={styles.searchIcon} />
          <input
            id={searchInputId}
            type="search"
            value={searchQuery}
            placeholder="Pesquisar pelo nome do evento ou pessoa..."
            autoCorrect="off"
            spellCheck={false}
            className={styles.searchInput}
            onChange={(event) => setSearchQuery(event.currentTarget.value)}
          />
        </div>

        <div className={styles.filterRightGroup}>
          <label htmlFor={scopeSelectId} className="visually-hidden">
            Filtrar visualização da escala
          </label>
          <select
            id={scopeSelectId}
            name="scheduleScope"
            value={scopeFilter}
            className={styles.scopeSelect}
            onChange={(event) => setScopeFilter(event.currentTarget.value)}
          >
            {!userIsAdmin && <option value="my-scales">Minhas escalas</option>}
            {!userIsAdmin && <option value="open-signup">Vagas abertas</option>}
            <option value="all-ministries">
              {userIsAdmin ? "Todos os ministérios" : "Escala geral"}
            </option>
            {userIsAdmin &&
              userManagedDepartments.map((dept) => (
                <option key={dept.id} value={`dept:${dept.id}`}>
                  {dept.name}
                </option>
              ))}
          </select>

          <span className={styles.eventCount}>
            {filteredEvents.length} evento(s)
          </span>
        </div>
      </search>

      <section
        className={styles.eventsList}
        aria-label="Lista de eventos do mês"
      >
        {isLoadingSchedules ? (
          <ScheduleSkeleton />
        ) : schedulesLoadError ? (
          <div className={styles.emptyState} role="alert">
            <p className={styles.emptyTitle}>{schedulesLoadError}</p>
            <button
              type="button"
              className={styles.emptyResetBtn}
              onClick={() => refreshSchedules()}
            >
              Tentar novamente
            </button>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className={styles.emptyState}>
            <span className={styles.emptyIconBadge} aria-hidden="true">
              <CalendarIcon />
            </span>
            {events.length > 0 &&
            !hasActiveFilters &&
            scopeFilter === "my-scales" ? (
              <>
                <p className={styles.emptyTitle}>
                  Você não está escalado em nenhum evento
                </p>
                <p className={styles.emptyDesc}>
                  Nenhuma das próximas escalas inclui você no momento. Altere o
                  filtro para visualizar as demais escalas.
                </p>
                <button
                  type="button"
                  className={styles.emptyResetBtn}
                  onClick={() => setScopeFilter("all-ministries")}
                >
                  Ver escala geral
                </button>
              </>
            ) : (
              <>
                <p className={styles.emptyTitle}>
                  {events.length === 0
                    ? "Nenhuma escala cadastrada ainda"
                    : "Nenhum evento encontrado"}
                </p>
                {hasActiveFilters ? (
                  <>
                    <p className={styles.emptyDesc}>
                      Tente ajustar os termos da busca ou mudar o filtro de
                      visualização.
                    </p>
                    <button
                      type="button"
                      className={styles.emptyResetBtn}
                      onClick={handleResetFilters}
                    >
                      Limpar filtros
                    </button>
                  </>
                ) : canManageAny ? (
                  <p className={styles.emptyDesc}>
                    Use o botão <strong>Nova escala</strong> acima para criar
                    uma escala avulsa ou gerar escalas a partir de um culto
                    modelo.
                  </p>
                ) : (
                  <p className={styles.emptyDesc}>
                    As próximas escalas publicadas dos seus ministérios
                    aparecerão aqui.
                  </p>
                )}
              </>
            )}
          </div>
        ) : (
          orderedEvents.map((topEvent, index) => {
            const isPast = index >= firstPastIndex;
            return (
              <Fragment key={topEvent.id}>
                {index === firstPastIndex && (
                  <h2 className={styles.pastDivider}>Escalas anteriores</h2>
                )}
                {topEvent.isMultiDay
                  ? renderMultiDayCard(topEvent, { isPast })
                  : renderLeafCard(topEvent, { isPastCard: isPast })}
              </Fragment>
            );
          })
        )}
      </section>

      <ActionDialog
        dialogRef={absenceDialogRef}
        className={styles.absenceDialog}
        tone={absenceModalContent.tone}
        icon={absenceModalContent.icon}
        title={absenceModalContent.title}
        subject={describeAbsenceSubject(absenceTargetSchedule)}
        facts={absenceModalContent.facts}
        error={absenceFormError}
        cancelLabel="Voltar"
        confirmLabel={absenceModalContent.action}
        confirmIcon={suggestedSubstituteId ? <SendIcon /> : null}
        isBusy={isSubmittingAbsence}
        confirmDisabled={absenceRequiresSubstitute && !suggestedSubstituteId}
        onConfirm={handleAbsenceSubmit}
        onClose={handleAbsenceDialogClose}
      >
        <fieldset
          className={`${styles.memberFieldset} ${styles.absencePicker}`}
        >
          <legend className={styles.fieldsetLegendRow}>
            <span>Indicar alguém</span>
            {absenceRequiresSubstitute ? (
              <span className={styles.requiredTag}>Obrigatório</span>
            ) : (
              <span className={styles.optionalTag}>Opcional</span>
            )}
          </legend>

          {substituteCandidates === null ? (
            <p className={styles.recurringEmptyNote}>Carregando pessoas...</p>
          ) : substituteCandidates.length === 0 ? (
            <p className={styles.recurringEmptyNote}>
              Ninguém do ministério está livre agora.
            </p>
          ) : (
            <div className={styles.absencePickerList}>
              {substituteCandidates.map((candidate) => (
                <MemberOptionCard
                  key={candidate.credential.id}
                  type="radio"
                  name="substitute"
                  value={candidate.credential.id}
                  initials={computeInitials(candidate.credential.name)}
                  displayName={candidate.credential.name}
                  handle={
                    candidate.credential.username
                      ? `@${candidate.credential.username}`
                      : ""
                  }
                  availability={candidate}
                  checked={suggestedSubstituteId === candidate.credential.id}
                  onChange={() =>
                    setSuggestedSubstituteId(candidate.credential.id)
                  }
                />
              ))}
            </div>
          )}

          {!absenceRequiresSubstitute && suggestedSubstituteId && (
            <button
              type="button"
              className={styles.substituteClearButton}
              onClick={() => setSuggestedSubstituteId("")}
            >
              Não indicar ninguém
            </button>
          )}
        </fieldset>
      </ActionDialog>

      <ActionDialog
        dialogRef={confirmDialogRef}
        cancelButtonRef={confirmCancelBtnRef}
        tone={confirmModalContent.tone}
        icon={confirmModalContent.icon}
        title={confirmModalContent.title}
        subject={confirmModalContent.subject}
        facts={confirmModalContent.facts}
        error={confirmError}
        confirmLabel={confirmModalContent.action}
        isBusy={isConfirmingAction}
        onConfirm={handleConfirmActionSubmit}
        onClose={handleConfirmDialogClose}
      >
        {confirmModal?.type === "confirm-presence" &&
          confirmModal.attendance && (
            <div className={styles.confirmSummary}>
              <AttendanceSummary
                title={confirmModal.attendance.title}
                ministryName={confirmModal.attendance.ministryName}
                scheduleAt={confirmModal.attendance.scheduleAt}
                checkInOpensAt={
                  confirmModal.attendance.checkIn &&
                  Date.parse(confirmModal.attendance.checkIn.opensAt) > nowMs
                    ? confirmModal.attendance.checkIn.opensAt
                    : undefined
                }
                checkInClosesAt={
                  confirmModal.attendance.checkIn &&
                  Date.parse(confirmModal.attendance.checkIn.opensAt) <= nowMs
                    ? confirmModal.attendance.checkIn.closesAt
                    : undefined
                }
              />
            </div>
          )}
        {confirmModal?.type === "sign-up" && confirmModal.event && (
          <div className={styles.confirmSummary}>
            <AttendanceSummary
              title={confirmModal.event.title}
              ministryName={confirmModal.event.ministryName}
              scheduleAt={confirmModal.event.scheduleAt}
              checkInOpensAt={checkInOpensAtOf(confirmModal.event.scheduleAt)}
            />
          </div>
        )}
      </ActionDialog>

      <CheckInScannerModal
        attendance={checkInModalTarget}
        onClose={() => setCheckInModalTarget(null)}
        onSuccess={handleCheckInSuccess}
      />
    </div>
  );
}
