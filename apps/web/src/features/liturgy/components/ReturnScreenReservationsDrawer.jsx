"use client";

import { useRef } from "react";
import { formatWeekdayShortTitle } from "@/features/schedules/utils/scheduleDates";
import { PROGRAM_STATUS_LABELS, describeStart } from "../utils/programFormat";
import { LiturgyDrawerFrame } from "./LiturgyDrawerFrame";
import styles from "./LiturgyDrawer.module.css";

function badgeDatesOf(from, until) {
  const isSameDay = from.dateIso === until.dateIso;
  if (isSameDay) {
    return {
      top: from.display.weekdayShort,
      day: from.display.day,
      bottom: from.display.monthShort,
      isRange: false,
    };
  }
  const sameMonth = from.dateIso.slice(0, 7) === until.dateIso.slice(0, 7);
  return {
    top: sameMonth ? "" : from.display.monthShort,
    day: `${from.display.day}–${until.display.day}`,
    bottom: until.display.monthShort,
    isRange: true,
  };
}

function describeReservationPeriod(from, until) {
  if (from.dateIso === until.dateIso) {
    return `${from.time} às ${until.time}`;
  }
  const startDay = formatWeekdayShortTitle(from.display.weekdayFull);
  const endDay = formatWeekdayShortTitle(until.display.weekdayFull);
  return `${from.time} de ${startDay} até ${until.time} de ${endDay}`;
}

export function ReturnScreenReservationsDrawer({ screen, onClose }) {
  const dialogRef = useRef(null);
  const reservations = screen.reservations ?? [];

  return (
    <LiturgyDrawerFrame
      dialogRef={dialogRef}
      title="Reservas"
      subtitle={screen.name}
      cancelLabel="Fechar"
      onSubmit={(event) => event.preventDefault()}
      onClose={onClose}
    >
      <p className={styles.fieldHint}>
        Períodos em que a tela está reservada por uma programação.
      </p>

      {reservations.length === 0 ? (
        <p className={styles.emptyNote}>
          Nenhuma reserva atual ou futura para esta tela.
        </p>
      ) : (
        <ul className={styles.optionList}>
          {reservations.map((reservation) => {
            const from = describeStart(reservation.from);
            const until = describeStart(reservation.until);
            const badge = badgeDatesOf(from, until);

            return (
              <li key={reservation.programId} className={styles.reservationRow}>
                <span className={styles.dateBadge} aria-hidden="true">
                  {badge.top && (
                    <span className={styles.dateWeekday}>{badge.top}</span>
                  )}
                  <span
                    className={`${styles.dateDay} ${badge.isRange ? styles.dateDayRange : ""}`}
                  >
                    {badge.day}
                  </span>
                  <span className={styles.dateMonth}>{badge.bottom}</span>
                </span>
                <span className={styles.optionText}>
                  <span className={styles.optionTitle}>{reservation.name}</span>
                  <span className={styles.optionMeta}>
                    {describeReservationPeriod(from, until)}
                  </span>
                </span>
                {reservation.status === "LIVE" && (
                  <span className={styles.optionPill} data-status="LIVE">
                    {PROGRAM_STATUS_LABELS.LIVE}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </LiturgyDrawerFrame>
  );
}
