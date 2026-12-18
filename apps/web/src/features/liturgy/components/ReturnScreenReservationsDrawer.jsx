"use client";

import { useRef } from "react";
import { PROGRAM_STATUS_LABELS, describeStart } from "../utils/programFormat";
import { LiturgyDrawerFrame } from "./LiturgyDrawerFrame";
import styles from "./LiturgyDrawer.module.css";

function groupByDay(reservations) {
  const groups = [];
  for (const reservation of reservations) {
    const from = describeStart(reservation.from);
    const until = describeStart(reservation.until);
    const isMultiDay = from.dateIso !== until.dateIso;
    const key = isMultiDay ? `${from.dateIso}_${until.dateIso}` : from.dateIso;
    const label = isMultiDay
      ? `${from.display.fullDateLabel} – ${until.display.fullDateLabel}`
      : from.display.fullDateLabel;
    const current = groups.at(-1);
    if (current?.key === key) {
      current.items.push(reservation);
    } else {
      groups.push({
        key,
        label,
        items: [reservation],
      });
    }
  }
  return groups;
}

function describeReservationDetails(reservation) {
  const from = describeStart(reservation.from);
  return `Liberada a partir das ${from.time}`;
}

export function ReturnScreenReservationsDrawer({ screen, onClose }) {
  const dialogRef = useRef(null);
  const groups = groupByDay(screen.reservations ?? []);

  return (
    <LiturgyDrawerFrame
      dialogRef={dialogRef}
      title={`Reservas · ${screen.name}`}
      cancelLabel="Fechar"
      onSubmit={(event) => event.preventDefault()}
      onClose={onClose}
    >
      <p className={styles.fieldHint}>
        Períodos em que a tela está reservada por uma programação, já contando a
        antecedência escolhida.
      </p>

      {groups.length === 0 ? (
        <p className={styles.emptyNote}>
          Nenhuma reserva atual ou futura para esta tela.
        </p>
      ) : (
        groups.map((group) => (
          <section
            key={group.key}
            className={styles.reservationDay}
            aria-label={group.label}
          >
            <h3 className={styles.reservationDayTitle}>{group.label}</h3>
            <ul className={styles.optionList}>
              {group.items.map((reservation) => {
                const from = describeStart(reservation.from);
                const until = describeStart(reservation.until);

                return (
                  <li key={reservation.programId}>
                    <div className={styles.reservationRow}>
                      <span className={styles.reservationTime}>
                        <span className={styles.reservationTimeFrom}>
                          {from.time}
                        </span>
                        <span className={styles.reservationTimeUntil}>
                          até {until.time}
                        </span>
                      </span>
                      <span className={styles.optionText}>
                        <span className={styles.optionTitle}>
                          {reservation.name}
                        </span>
                        <span className={styles.optionMeta}>
                          {describeReservationDetails(reservation)}
                        </span>
                      </span>
                      {(reservation.inUse || reservation.status === "LIVE") && (
                        <span
                          className={styles.optionPill}
                          data-status={
                            reservation.status === "LIVE" ? "LIVE" : "FREE"
                          }
                        >
                          {reservation.status === "LIVE"
                            ? PROGRAM_STATUS_LABELS.LIVE
                            : "Em uso"}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </LiturgyDrawerFrame>
  );
}
