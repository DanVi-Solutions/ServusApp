"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDaysIcon,
  ClockIcon,
  CloseIcon,
  MapPinIcon,
  MusicIcon,
  PencilIcon,
} from "@/components/ui/icons";
import {
  formatAgendaEventForUi,
  getAgendaEvent,
} from "@/features/agenda/services/agendaService";
import {
  PERSON_STATUS_LABEL,
  STAFFING,
  STAFFING_LABEL,
  hasStaffing,
} from "@/features/agenda/utils/staffing";
import {
  APP_TIME_ZONE,
  getTodayIsoInZone,
} from "@/features/schedules/utils/scheduleDates";
import { SongSetList } from "@/features/songs/components/SongSetList";
import {
  clearRightDrawerAttrs,
  closeAnimatedRightDrawer,
  openRightDrawer,
  setupRightDrawerOutsideCollapse,
  shouldIgnoreRightDrawerClose,
} from "@/lib/rightDrawer";
import actionStyles from "@/components/ui/ActionDialog.module.css";
import formStyles from "@/components/ui/FormDrawer.module.css";
import { StaffingChip } from "./StaffingChip";
import styles from "./AgendaEventDetailDrawer.module.css";

const EMPTY_SLOT_NOTE = {
  [STAFFING.DRAFT]: "Escala ainda não publicada.",
  [STAFFING.EMPTY]: "Publicada, mas ninguém foi escalado.",
};

function PersonRow({ person }) {
  return (
    <li className={styles.personRow}>
      <span className={styles.personName}>{person.name}</span>
      <span className={styles.personStatus} data-status={person.status}>
        {PERSON_STATUS_LABEL[person.status]}
      </span>
      {person.indicated && (
        <span className={styles.personNote}>
          Indicou {person.indicated.name} para substituir
        </span>
      )}
    </li>
  );
}

function StaffingSlot({ slot, showTime }) {
  return (
    <div className={styles.slot}>
      {showTime && (
        <p className={styles.slotTime}>
          <ClockIcon />
          {slot.time}
        </p>
      )}
      {slot.people.length === 0 ? (
        <p className={styles.emptyNote}>{EMPTY_SLOT_NOTE[slot.status]}</p>
      ) : (
        <ul className={styles.people}>
          {slot.people.map((person) => (
            <PersonRow key={person.id} person={person} />
          ))}
        </ul>
      )}
    </div>
  );
}

function StaffingOverview({ event }) {
  const departments = event.departments.filter(
    (department) => department.staffing,
  );
  const headingId = useId();

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.sectionLabel}>
        Situação das escalas
      </h3>
      <ul className={styles.staffingList}>
        {departments.map((department) => {
          const showTime =
            department.staffing.slots.length > 1 ||
            department.staffing.slots.some(
              (slot) =>
                Boolean(slot.time) &&
                (slot.time.includes("·") ||
                  (slot.status !== STAFFING.DRAFT &&
                    slot.time !== event.startTime)),
            );
          return (
            <li key={department.id} className={styles.staffingCard}>
              <div className={styles.staffingHeader}>
                <span className={styles.staffingName}>{department.name}</span>
                <StaffingChip status={department.staffing.status}>
                  {STAFFING_LABEL[department.staffing.status]}
                </StaffingChip>
              </div>
              {department.staffing.slots.length === 0 ? (
                <p className={styles.emptyNote}>
                  {department.staffing.status === STAFFING.EMPTY
                    ? "Nenhuma subescala criada ainda."
                    : EMPTY_SLOT_NOTE[department.staffing.status]}
                </p>
              ) : (
                department.staffing.slots.map((slot) => (
                  <StaffingSlot
                    key={slot.scheduleId || slot.time}
                    slot={slot}
                    showTime={showTime}
                  />
                ))
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function AgendaEventDetailDrawer({
  event: initialEvent,
  onEdit,
  onClose,
}) {
  const router = useRouter();
  const drawerTitleId = useId();
  const ministriesHeadingId = useId();
  const songsHeadingId = useId();
  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const isCleaningUpRef = useRef(false);
  const [detail, setDetail] = useState({ event: initialEvent, songSets: null });
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    isCleaningUpRef.current = false;
    openRightDrawer(dialog);
    const rafId = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus({ preventScroll: true });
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
      canCollapse: () => true,
    });
  }, []);

  useEffect(() => {
    let isCurrent = true;
    const timer = window.setTimeout(async () => {
      const result = await getAgendaEvent(initialEvent.id);
      if (!isCurrent) return;
      if (!result.ok || !result.data) {
        setLoadError(result.error || "Não foi possível carregar os detalhes.");
        return;
      }
      setDetail({
        event: formatAgendaEventForUi(result.data),
        songSets: result.data.songSets ?? [],
      });
    }, 0);
    return () => {
      isCurrent = false;
      window.clearTimeout(timer);
    };
  }, [initialEvent.id]);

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

  const handleEdit = async () => {
    await closeAnimatedRightDrawer(dialogRef.current);
    onEdit?.(initialEvent);
  };

  const handleOpenSongs = async (scheduleId) => {
    await closeAnimatedRightDrawer(dialogRef.current);
    router.push(`/songs?schedule=${encodeURIComponent(scheduleId)}`);
  };

  const { event, songSets } = detail;
  const canEdit = Boolean(onEdit) && !event.isPast;
  const songsPageListsEvent =
    (event.endDateIso || event.dateIso) >= getTodayIsoInZone(APP_TIME_ZONE);

  const renderSongsLink = (set) => (
    <button
      type="button"
      className={styles.songsDetailButton}
      onClick={() => handleOpenSongs(set.scheduleId)}
    >
      <MusicIcon />
      Detalhes das músicas
    </button>
  );

  return (
    <dialog
      ref={dialogRef}
      data-side-drawer="right"
      aria-labelledby={drawerTitleId}
      className={styles.drawer}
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
          ref={closeBtnRef}
          type="button"
          aria-label="Fechar detalhes"
          className={actionStyles.closeButton}
          onClick={() => closeAnimatedRightDrawer(dialogRef.current)}
        >
          <CloseIcon />
        </button>

        <h2 id={drawerTitleId} className={actionStyles.title}>
          {event.name}
        </h2>
        <div className={styles.headerTags}>
          <span className={formStyles.windowNote}>Agenda Anual</span>
          {event.isPast && <span className={styles.pastTag}>Realizado</span>}
          {!event.published && (
            <span className={styles.draftTag}>Rascunho</span>
          )}
        </div>
      </div>

      <div className={styles.drawerBody}>
        <section className={styles.summary}>
          <dl className={styles.facts}>
            <div className={styles.fact}>
              <dt>
                <CalendarDaysIcon />
                <span className="visually-hidden">Data</span>
              </dt>
              <dd>{event.fullDateLabel}</dd>
            </div>
            <div className={styles.fact}>
              <dt>
                <ClockIcon />
                <span className="visually-hidden">Horários</span>
              </dt>
              <dd>{event.timesLabel}</dd>
            </div>
            {event.location && (
              <div className={styles.fact}>
                <dt>
                  <MapPinIcon />
                  <span className="visually-hidden">Local</span>
                </dt>
                <dd>{event.location}</dd>
              </div>
            )}
          </dl>
          {event.description && (
            <p className={styles.description}>{event.description}</p>
          )}
        </section>

        <section
          className={styles.section}
          aria-labelledby={ministriesHeadingId}
        >
          <h3 id={ministriesHeadingId} className={styles.sectionLabel}>
            Ministérios
          </h3>
          {event.departments.length === 0 ? (
            <p className={styles.emptyNote}>Nenhum ministério indicado.</p>
          ) : (
            <ul className={styles.ministries}>
              {event.departments.map((department) => (
                <li key={department.id}>
                  {department.staffing ? (
                    <StaffingChip
                      status={department.staffing.status}
                      showDot={false}
                    >
                      {department.name}
                    </StaffingChip>
                  ) : (
                    <span className={styles.ministryChip}>
                      {department.name}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={styles.section} aria-labelledby={songsHeadingId}>
          <h3 id={songsHeadingId} className={styles.sectionLabel}>
            Músicas
          </h3>
          {loadError ? (
            <p className={styles.errorNote} role="alert">
              {loadError}
            </p>
          ) : songSets === null ? (
            <p className={styles.emptyNote} role="status">
              Carregando músicas...
            </p>
          ) : songSets.length === 0 ? (
            <p className={styles.emptyNote}>
              Nenhuma música escolhida para este evento.
            </p>
          ) : (
            <SongSetList
              songSets={songSets}
              renderSetFooter={
                songsPageListsEvent ? renderSongsLink : undefined
              }
            />
          )}
        </section>

        {hasStaffing(event) && <StaffingOverview event={event} />}
      </div>

      <div className={formStyles.footer}>
        <button
          type="button"
          className={
            canEdit ? actionStyles.cancelButton : actionStyles.confirmButton
          }
          onClick={() => closeAnimatedRightDrawer(dialogRef.current)}
        >
          Fechar
        </button>
        {canEdit && (
          <button
            type="button"
            className={actionStyles.confirmButton}
            onClick={handleEdit}
          >
            <PencilIcon />
            Editar
          </button>
        )}
      </div>
    </dialog>
  );
}
