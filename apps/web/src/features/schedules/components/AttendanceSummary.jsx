import { ClockIcon } from "@/components/ui/icons";
import { formatClock } from "@/features/schedules/utils/attendance";
import {
  APP_TIME_ZONE,
  extractDateAndTimeInZone,
  formatScheduleDateDisplay,
} from "@/features/schedules/utils/scheduleDates";
import styles from "./AttendanceSummary.module.css";

function describeMoment(isoDateTime) {
  const { dateIso } = extractDateAndTimeInZone(isoDateTime, APP_TIME_ZONE);
  const { fullDateLabel } = formatScheduleDateDisplay(dateIso);
  return { dateLabel: fullDateLabel, time: formatClock(isoDateTime) };
}

export function AttendanceSummary({
  title,
  ministryName,
  scheduleAt,
  checkInOpensAt,
  checkInClosesAt,
}) {
  const start = describeMoment(scheduleAt);
  const checkIn = checkInOpensAt ? describeMoment(checkInOpensAt) : null;
  const checkInDeadline = checkInClosesAt
    ? describeMoment(checkInClosesAt)
    : null;

  return (
    <div className={styles.summary}>
      <div className={styles.timeBlock}>
        <span className={styles.timeLabel}>
          <ClockIcon className={styles.timeIcon} />
          Horário
        </span>
        <strong className={styles.time}>{start.time}</strong>
      </div>
      <dl className={styles.details}>
        <div className={styles.row}>
          <dt>Evento</dt>
          <dd>
            {title}
            {ministryName && (
              <span className={styles.ministry}>{ministryName}</span>
            )}
          </dd>
        </div>
        <div className={styles.row}>
          <dt>Data</dt>
          <dd>{start.dateLabel}</dd>
        </div>
        {checkIn && (
          <div className={styles.row}>
            <dt>Liberação do check-in</dt>
            <dd>
              {checkIn.dateLabel === start.dateLabel
                ? `Às ${checkIn.time}`
                : `${checkIn.dateLabel}, às ${checkIn.time}`}
            </dd>
          </div>
        )}
        {checkInDeadline && (
          <div className={styles.row}>
            <dt>Check-in</dt>
            <dd>
              {checkInDeadline.dateLabel === start.dateLabel
                ? `Liberado ao confirmar, até as ${checkInDeadline.time}`
                : `Liberado ao confirmar, até ${checkInDeadline.dateLabel}, às ${checkInDeadline.time}`}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
