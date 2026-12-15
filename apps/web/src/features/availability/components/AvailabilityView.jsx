"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { usePrivateWorkspace } from "@/components/layout/PrivateShell";
import { ActionDialog } from "@/components/ui/ActionDialog";
import { FloatingSaveButton } from "@/components/ui/FloatingSaveButton";
import { QuickActions } from "@/components/ui/QuickActions";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CalendarCheckIcon,
  CalendarXIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  PencilIcon,
  RefreshCwIcon,
  TrashIcon,
} from "@/components/ui/icons";
import {
  DAY_SLOTS,
  deleteUnavailability,
  EMPTY_WEEKLY_AVAILABILITY,
  formatUnavailabilityForUi,
  getMyWeeklyAvailability,
  getMyWorshipService,
  listMyUnavailabilities,
  mapApiWeekToUi,
  mapUiWeekToApiDays,
  replaceMyWeeklyAvailability,
  saveMyWorshipService,
  sortUnavailabilities,
  WEEK_DAYS,
} from "@/features/availability/services/availabilityService";
import { formatDateTimePtBrInZone } from "@/features/availability/utils/calendarDates";
import {
  formatScheduleDateDisplay,
  MONTH_FULL_PT,
} from "@/features/schedules/utils/scheduleDates";
import { isAdmin } from "@/lib/roles";
import { WORSHIP_SERVICE_OPTIONS } from "@/lib/worshipServices";
import { AvailabilitySkeleton } from "./AvailabilitySkeleton";
import styles from "./AvailabilityView.module.css";

const SHIFT_IDS = ["morning", "afternoon", "evening"];
const SHIFTS = DAY_SLOTS.filter((slot) => SHIFT_IDS.includes(slot.id));

function shiftsOf(slots = []) {
  if (slots.includes("allDay")) return SHIFT_IDS;
  return SHIFT_IDS.filter((id) => slots.includes(id));
}

function toggleShift(slots, shiftId) {
  const current = shiftsOf(slots);
  const next = current.includes(shiftId)
    ? current.filter((id) => id !== shiftId)
    : [...current, shiftId];
  if (next.length === SHIFT_IDS.length) return ["allDay"];
  if (next.length === 0) return ["unavailable"];
  return SHIFT_IDS.filter((id) => next.includes(id));
}

function blockTileOf(item) {
  const start = formatScheduleDateDisplay(item.startDate);
  if (item.startDate === item.endDate) {
    return { isRange: false, day: start.day, month: start.monthShort };
  }
  const end = formatScheduleDateDisplay(item.endDate);
  const sameMonth = item.startDate.slice(0, 7) === item.endDate.slice(0, 7);
  return {
    isRange: true,
    day: `${start.day}–${end.day}`,
    month: sameMonth
      ? start.monthShort
      : `${start.monthShort}–${end.monthShort}`,
  };
}

const shortDate = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function dayMonthOf(iso) {
  const day = Number(iso.slice(8, 10));
  const month = MONTH_FULL_PT[Number(iso.slice(5, 7)) - 1].toLowerCase();
  return { day, month };
}

function blockTitleOf(item) {
  const start = dayMonthOf(item.startDate);
  if (item.startDate === item.endDate) {
    return `${start.day} de ${start.month}`;
  }
  const end = dayMonthOf(item.endDate);
  if (
    start.month === end.month &&
    item.startDate.slice(0, 4) === item.endDate.slice(0, 4)
  ) {
    return `${start.day} a ${end.day} de ${end.month}`;
  }
  return `${start.day} de ${start.month} a ${end.day} de ${end.month}`;
}

function blockTimeOf(item) {
  if (item.isFullDay) return "Dia inteiro";
  if (item.startDate === item.endDate) {
    return `${item.startTime} – ${item.endTime}`;
  }
  return `${shortDate(item.startDate)} ${item.startTime} – ${shortDate(item.endDate)} ${item.endTime}`;
}

async function fetchAvailabilityData() {
  const [weekRes, unavailRes, worshipRes] = await Promise.all([
    getMyWeeklyAvailability(),
    listMyUnavailabilities(),
    getMyWorshipService(),
  ]);

  if (!weekRes.ok || !unavailRes.ok || !worshipRes.ok) {
    return {
      ok: false,
      error:
        weekRes.error ||
        unavailRes.error ||
        worshipRes.error ||
        "Não foi possível carregar sua disponibilidade.",
    };
  }

  return {
    ok: true,
    mappedWeek: mapApiWeekToUi(weekRes.data),
    mappedExceptions: sortUnavailabilities(
      (Array.isArray(unavailRes.data) ? unavailRes.data : [])
        .map(formatUnavailabilityForUi)
        .filter(Boolean),
    ),
    worshipService: worshipRes.data?.worshipService ?? "",
  };
}

export function AvailabilityView() {
  const {
    currentUser,
    syncVersion,
    notifySchedulesChanged,
    openWorkspaceDrawer,
    setUnsavedChangesNotice,
  } = usePrivateWorkspace();
  const toast = useToast();
  const isAvailabilityRestricted = isAdmin(currentUser);

  const weeklyHeadingId = useId();
  const worshipHeadingId = useId();
  const blockedHeadingId = useId();

  const deleteDialogRef = useRef(null);
  const hasLoadedRef = useRef(false);
  const fetchSeqRef = useRef(0);
  const hasUnsavedWeeklyRef = useRef(false);
  const hasUnsavedWorshipRef = useRef(false);
  const isSavingWeeklyRef = useRef(false);

  const [isLoading, setIsLoading] = useState(() => !isAvailabilityRestricted);
  const [loadError, setLoadError] = useState("");
  const [weeklyAvailability, setWeeklyAvailability] = useState(() => ({
    ...EMPTY_WEEKLY_AVAILABILITY,
  }));
  const [savedWeeklySnapshot, setSavedWeeklySnapshot] = useState(null);
  const [worshipService, setWorshipService] = useState("");
  const [savedWorshipService, setSavedWorshipService] = useState("");
  const [isSavingWeekly, setIsSavingWeekly] = useState(false);
  const [exceptions, setExceptions] = useState([]);
  const [conflictNotice, setConflictNotice] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const applyLoadedData = useCallback((result) => {
    hasLoadedRef.current = true;
    setLoadError("");
    setWeeklyAvailability(result.mappedWeek);
    setSavedWeeklySnapshot(
      JSON.stringify(mapUiWeekToApiDays(result.mappedWeek)),
    );
    setExceptions(result.mappedExceptions);
    setWorshipService(result.worshipService);
    setSavedWorshipService(result.worshipService);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (isAvailabilityRestricted) return undefined;
    let active = true;
    const seq = ++fetchSeqRef.current;

    fetchAvailabilityData().then((result) => {
      if (!active || seq !== fetchSeqRef.current) return;
      if (!result.ok) {
        setLoadError(result.error);
        setIsLoading(false);
        return;
      }
      applyLoadedData(result);
    });

    return () => {
      active = false;
    };
  }, [isAvailabilityRestricted, applyLoadedData]);

  useEffect(() => {
    if (
      isAvailabilityRestricted ||
      syncVersion === 0 ||
      !hasLoadedRef.current
    ) {
      return undefined;
    }

    let active = true;
    const seq = ++fetchSeqRef.current;

    fetchAvailabilityData().then((result) => {
      if (!active || seq !== fetchSeqRef.current || !result.ok) return;

      if (!hasUnsavedWeeklyRef.current && !isSavingWeeklyRef.current) {
        setWeeklyAvailability(result.mappedWeek);
        setSavedWeeklySnapshot(
          JSON.stringify(mapUiWeekToApiDays(result.mappedWeek)),
        );
      }
      if (!hasUnsavedWorshipRef.current && !isSavingWeeklyRef.current) {
        setWorshipService(result.worshipService);
        setSavedWorshipService(result.worshipService);
      }
      setExceptions(result.mappedExceptions);
    });

    return () => {
      active = false;
    };
  }, [isAvailabilityRestricted, syncVersion]);

  const handleRetryLoad = async () => {
    if (isAvailabilityRestricted) return;
    const seq = ++fetchSeqRef.current;
    setIsLoading(true);
    setLoadError("");

    const result = await fetchAvailabilityData();
    if (seq !== fetchSeqRef.current) return;
    if (!result.ok) {
      setLoadError(result.error);
      setIsLoading(false);
      return;
    }
    applyLoadedData(result);
  };

  const hasUnsavedWeeklyChanges = useMemo(() => {
    if (savedWeeklySnapshot === null) return false;
    return (
      JSON.stringify(mapUiWeekToApiDays(weeklyAvailability)) !==
      savedWeeklySnapshot
    );
  }, [weeklyAvailability, savedWeeklySnapshot]);

  const hasUnsavedWorshipChanges = worshipService !== savedWorshipService;
  const hasUnsavedChanges = hasUnsavedWeeklyChanges || hasUnsavedWorshipChanges;

  useEffect(() => {
    setUnsavedChangesNotice(
      !isAvailabilityRestricted && !isLoading && !loadError && hasUnsavedChanges
        ? {
            title: "Alterações não salvas.",
            description: 'Clique em "Salvar alterações" para aplicar.',
          }
        : null,
    );
    return () => setUnsavedChangesNotice(null);
  }, [
    hasUnsavedChanges,
    isAvailabilityRestricted,
    isLoading,
    loadError,
    setUnsavedChangesNotice,
  ]);

  useEffect(() => {
    hasUnsavedWeeklyRef.current = hasUnsavedWeeklyChanges;
    hasUnsavedWorshipRef.current = hasUnsavedWorshipChanges;
    isSavingWeeklyRef.current = isSavingWeekly;
  }, [hasUnsavedWeeklyChanges, hasUnsavedWorshipChanges, isSavingWeekly]);

  const handleBlockSaved = useCallback(
    (savedData) => {
      const formatted = formatUnavailabilityForUi(savedData);
      if (formatted) {
        setExceptions((prev) =>
          sortUnavailabilities([
            ...prev.filter((entry) => entry.id !== formatted.id),
            formatted,
          ]),
        );
      }

      const conflicts = Array.isArray(savedData?.conflictingAssignments)
        ? savedData.conflictingAssignments
        : [];
      setConflictNotice((prev) => {
        if (conflicts.length > 0) {
          return { unavailabilityId: savedData.id, conflicts };
        }
        return prev?.unavailabilityId === savedData?.id ? null : prev;
      });
      if (conflicts.length > 0) {
        toast.error(
          `Você já está escalado em ${conflicts.length} ${
            conflicts.length === 1 ? "evento" : "eventos"
          } nessas datas. Peça troca na página de Escala.`,
        );
      }
    },
    [toast],
  );

  const openBlockDrawer = (unavailability) => {
    openWorkspaceDrawer("unavailability-form", {
      unavailability,
      existing: exceptions,
      onSaved: handleBlockSaved,
    });
  };

  const openDeleteDialog = (item) => {
    const dialog = deleteDialogRef.current;
    if (!dialog || dialog.open || !item) return;
    setPendingDelete(item);
    setDeleteError("");
    setIsDeleting(false);
    dialog.returnValue = "";
    dialog.showModal();
  };

  const handleDeleteDialogClose = () => {
    setPendingDelete(null);
    setDeleteError("");
    setIsDeleting(false);
  };

  const handleDeleteConfirm = async (event) => {
    event.preventDefault();
    if (isDeleting || !pendingDelete) return;

    const target = pendingDelete;
    setDeleteError("");
    setIsDeleting(true);
    const result = await deleteUnavailability(target.id);
    setIsDeleting(false);

    if (!result.ok) {
      setDeleteError(
        result.error || "Não foi possível desbloquear essas datas.",
      );
      return;
    }

    deleteDialogRef.current?.close("confirm");
    setExceptions((prev) => prev.filter((entry) => entry.id !== target.id));
    setConflictNotice((prev) =>
      prev?.unavailabilityId === target.id ? null : prev,
    );
    notifySchedulesChanged();
    toast.success("Datas desbloqueadas.");
  };

  const handleToggleShift = (dayId, shiftId) => {
    setWeeklyAvailability((prev) => ({
      ...prev,
      [dayId]: toggleShift(prev[dayId] ?? [], shiftId),
    }));
  };

  const handleSaveChanges = async () => {
    if (
      isSavingWeekly ||
      isLoading ||
      Boolean(loadError) ||
      !hasUnsavedChanges
    ) {
      return;
    }

    setIsSavingWeekly(true);
    const [result, worshipResult] = await Promise.all([
      replaceMyWeeklyAvailability(mapUiWeekToApiDays(weeklyAvailability)),
      hasUnsavedWorshipChanges
        ? saveMyWorshipService(worshipService)
        : Promise.resolve({ ok: true, data: { worshipService } }),
    ]);
    setIsSavingWeekly(false);

    if (!worshipResult.ok) {
      toast.error(
        worshipResult.error || "Não foi possível salvar seu culto de domingo.",
      );
    } else {
      setSavedWorshipService(worshipResult.data?.worshipService ?? "");
    }

    if (!result.ok) {
      toast.error(
        result.error || "Não foi possível salvar sua rotina semanal.",
      );
      return;
    }
    if (!worshipResult.ok) return;

    const mappedWeek = mapApiWeekToUi(result.data);
    setWeeklyAvailability(mappedWeek);
    setSavedWeeklySnapshot(JSON.stringify(mapUiWeekToApiDays(mappedWeek)));
    notifySchedulesChanged();
    toast.success("Disponibilidade salva.");
  };

  if (isAvailabilityRestricted) {
    return (
      <div className={styles.page}>
        <header className={styles.pageHeader}>
          <div className={styles.headerLead}>
            <h1 className={styles.pageTitle}>Disponibilidade</h1>
          </div>
        </header>

        <div className={styles.restrictedCard}>
          <p className={styles.restrictedTitle}>
            A página de disponibilidade é destinada a membros voluntários,
            responsáveis das escalas, gerentes de ministério e líderes gerais.
            Contas de Administrador e Desenvolvedor são exclusivas para gestão e
            não entram na escala.
          </p>
          <div className={styles.restrictedActions}>
            <Link href="/ministries" className={styles.restrictedPrimaryLink}>
              Ir para Ministérios
            </Link>
            <Link href="/schedule" className={styles.restrictedSecondaryLink}>
              Voltar à escala
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isReady = !isLoading && !loadError;

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headerLead}>
          <h1 className={styles.pageTitle}>Minha disponibilidade</h1>
          <p className={styles.pageSubtitle}>
            Conte quando você pode servir e bloqueie os dias em que não vai
            poder.
          </p>
        </div>

        {isReady && (
          <div className={styles.headerActions}>
            <QuickActions>
              <button
                type="button"
                data-tone="primary"
                className={styles.createButton}
                onClick={() => openBlockDrawer(null)}
              >
                <CalendarXIcon />
                <span>Bloquear dias</span>
              </button>
            </QuickActions>
            <FloatingSaveButton
              tone="secondary"
              isSaving={isSavingWeekly}
              disabled={!hasUnsavedChanges}
              onClick={handleSaveChanges}
            />
          </div>
        )}
      </header>

      {isLoading ? (
        <AvailabilitySkeleton />
      ) : loadError ? (
        <div className={styles.restrictedCard} role="alert">
          <AlertCircleIcon />
          <p className={styles.restrictedTitle}>{loadError}</p>
          <button
            type="button"
            className={styles.retryButton}
            onClick={handleRetryLoad}
          >
            <RefreshCwIcon />
            <span>Tentar novamente</span>
          </button>
        </div>
      ) : (
        <>
          <section className={styles.card} aria-labelledby={weeklyHeadingId}>
            <div>
              <h2 id={weeklyHeadingId} className={styles.sectionTitle}>
                Rotina semanal
              </h2>
              <p className={styles.sectionSubtitle}>
                Toque nos turnos em que você costuma poder servir.
              </p>
            </div>

            <ul className={styles.weekGrid}>
              {WEEK_DAYS.map((day) => {
                const activeShifts = shiftsOf(weeklyAvailability[day.id]);
                return (
                  <li key={day.id} className={styles.dayCard}>
                    <div className={styles.dayHead}>
                      <span className={styles.dayName}>{day.label}</span>
                    </div>
                    <div
                      className={styles.shiftList}
                      role="group"
                      aria-label={`Turnos de ${day.label}`}
                    >
                      {SHIFTS.map((shift) => {
                        const isActive = activeShifts.includes(shift.id);
                        return (
                          <button
                            key={shift.id}
                            type="button"
                            aria-pressed={isActive}
                            disabled={isSavingWeekly}
                            className={styles.shiftButton}
                            onClick={() => handleToggleShift(day.id, shift.id)}
                          >
                            {isActive && <CheckIcon />}
                            {shift.label}
                          </button>
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className={styles.card} aria-labelledby={worshipHeadingId}>
            <div>
              <h2 id={worshipHeadingId} className={styles.sectionTitle}>
                Seu culto de domingo
              </h2>
              <p className={styles.sectionSubtitle}>
                Evitamos escalar você nesse horário para que não perca o seu
                culto.
              </p>
            </div>

            <div
              role="radiogroup"
              aria-labelledby={worshipHeadingId}
              className={styles.worshipOptions}
            >
              {WORSHIP_SERVICE_OPTIONS.map((option) => {
                const isSelected = worshipService === option.value;
                return (
                  <label
                    key={option.value}
                    className={`${styles.worshipOption} ${
                      isSelected ? styles.worshipOptionSelected : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="worshipService"
                      value={option.value}
                      checked={isSelected}
                      disabled={isSavingWeekly}
                      className="visually-hidden"
                      onChange={() => setWorshipService(option.value)}
                    />
                    <span className={styles.worshipOptionDay}>Domingo</span>
                    <span className={styles.worshipOptionTime}>
                      {option.label}
                    </span>
                    {isSelected && (
                      <span
                        className={styles.worshipOptionCheck}
                        aria-hidden="true"
                      >
                        <CheckIcon />
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </section>

          <section
            className={styles.blockedSection}
            aria-labelledby={blockedHeadingId}
          >
            <div className={styles.sectionHeader}>
              <div>
                <h2 id={blockedHeadingId} className={styles.sectionTitle}>
                  Dias bloqueados
                </h2>
                <p className={styles.sectionSubtitle}>
                  Você não será escalado nessas datas.
                </p>
              </div>
            </div>

            {conflictNotice?.conflicts?.length > 0 && (
              <div className={styles.conflictBanner} role="alert">
                <div className={styles.conflictHeader}>
                  <AlertTriangleIcon className={styles.conflictIcon} />
                  <div className={styles.conflictText}>
                    <p className={styles.conflictTitle}>
                      Você já está escalado nessas datas
                    </p>
                    <p className={styles.conflictDesc}>
                      O bloqueio não tira você das escalas abaixo. Peça uma
                      troca:
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Dispensar aviso"
                    className={styles.conflictDismiss}
                    onClick={() => setConflictNotice(null)}
                  >
                    <CloseIcon />
                  </button>
                </div>
                <ul className={styles.conflictList}>
                  {conflictNotice.conflicts.map((conflict) => {
                    const schedule = conflict.schedule || {};
                    const deptName = schedule.department?.name;
                    return (
                      <li key={conflict.id}>
                        <strong>{schedule.name || "Escala"}</strong>
                        {deptName ? ` · ${deptName}` : ""}
                        {schedule.scheduleAt
                          ? ` · ${formatDateTimePtBrInZone(schedule.scheduleAt)}`
                          : ""}
                      </li>
                    );
                  })}
                </ul>
                <Link href="/schedule" className={styles.conflictLink}>
                  Ver escalas e pedir troca
                </Link>
              </div>
            )}

            {exceptions.length === 0 ? (
              <div className={styles.emptyCard}>
                <span className={styles.emptyIcon} aria-hidden="true">
                  <CalendarCheckIcon />
                </span>
                <p className={styles.emptyTitle}>Nenhum dia bloqueado</p>
                <p className={styles.emptyDesc}>
                  Vai viajar ou tem um compromisso? Use &quot;Bloquear
                  dias&quot; para não ser escalado.
                </p>
              </div>
            ) : (
              <ul className={styles.blockedList}>
                {exceptions.map((item) => {
                  const tile = blockTileOf(item);
                  const title = blockTitleOf(item);
                  return (
                    <li key={item.id} className={styles.blockCard}>
                      <div className={styles.blockTile} aria-hidden="true">
                        <span
                          className={`${styles.blockTileDay} ${
                            tile.isRange ? styles.blockTileDayRange : ""
                          }`}
                        >
                          {tile.day}
                        </span>
                        <span className={styles.blockTileMonth}>
                          {tile.month}
                        </span>
                      </div>

                      <div className={styles.blockBody}>
                        <p className={styles.blockTitle}>{title}</p>
                        <p className={styles.blockMeta}>
                          <ClockIcon />
                          {blockTimeOf(item)}
                        </p>
                        {item.reason && (
                          <p className={styles.blockReason}>{item.reason}</p>
                        )}
                      </div>

                      <div className={styles.blockActions}>
                        <button
                          type="button"
                          aria-label={`Editar bloqueio de ${title}`}
                          title="Editar"
                          className={styles.iconAction}
                          onClick={() => openBlockDrawer(item)}
                        >
                          <PencilIcon />
                        </button>
                        <button
                          type="button"
                          aria-label={`Desbloquear ${title}`}
                          title="Desbloquear"
                          className={styles.iconActionDanger}
                          onClick={() => openDeleteDialog(item)}
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      <ActionDialog
        dialogRef={deleteDialogRef}
        tone="danger"
        icon={<TrashIcon />}
        title="Desbloquear essas datas?"
        subject={pendingDelete ? blockTitleOf(pendingDelete) : ""}
        facts={[
          {
            icon: <CalendarCheckIcon />,
            tone: "success",
            text: "Você volta a poder ser escalado nelas",
          },
        ]}
        error={deleteError}
        confirmLabel="Desbloquear"
        isBusy={isDeleting}
        onConfirm={handleDeleteConfirm}
        onClose={handleDeleteDialogClose}
      />
    </div>
  );
}
