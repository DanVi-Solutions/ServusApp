import { CalendarXIcon, CheckIcon, ChurchIcon } from "@/components/ui/icons";
import { describeScheduleConflict } from "@/features/schedules/utils/scheduleConflict";
import styles from "./MonthlyScheduleView.module.css";

const BOOKED_NEARBY_TAG = "Já escalado";

function availabilityTagOf(availability) {
  if (availability.available) {
    return { label: "Disponível", className: styles.memberAvailabilityOk };
  }
  if (availability.isUnavailable) {
    return {
      label: "Dia bloqueado",
      className: styles.memberAvailabilityDanger,
    };
  }
  return {
    label: "Sem disponibilidade",
    className: styles.memberAvailabilityWarn,
  };
}

export function MemberOptionCard({
  type = "checkbox",
  name,
  value,
  initials,
  displayName,
  handle,
  availability,
  checked,
  conflictTag = BOOKED_NEARBY_TAG,
  onChange,
}) {
  const conflict = availability?.scheduleConflict ?? null;
  const hasConflict = Boolean(conflict);
  const isBlocked = hasConflict && !checked;
  const isUnavailable =
    !hasConflict && Boolean(availability) && !availability.available;
  const missesWorship = !hasConflict && Boolean(availability?.worshipConflict);
  const availabilityTag =
    !hasConflict && availability ? availabilityTagOf(availability) : null;

  return (
    <label
      className={`${styles.memberCard} ${
        checked ? styles.memberCardSelected : ""
      } ${isBlocked ? styles.memberCardBlocked : ""}`}
      title={conflict ? describeScheduleConflict(conflict) : undefined}
    >
      <input
        type={type}
        name={name}
        value={value}
        checked={checked}
        disabled={isBlocked}
        className="visually-hidden"
        onChange={onChange}
      />
      <span className={styles.memberCardAvatar} aria-hidden="true">
        {initials}
      </span>
      <span className={styles.memberCardText}>
        <span className={styles.memberCardName}>
          <span className={styles.memberCardNameText}>{displayName}</span>
          {isUnavailable && (
            <CalendarXIcon className={styles.memberUnavailableIcon} />
          )}
          {missesWorship && <ChurchIcon className={styles.memberWorshipIcon} />}
        </span>
        <span className={styles.memberCardHandle}>
          {handle || "Primeiro acesso"}
        </span>
        {availabilityTag && (
          <span
            className={`${styles.memberAvailabilityTag} ${availabilityTag.className}`}
          >
            {availabilityTag.label}
          </span>
        )}
        {missesWorship && (
          <span className={styles.memberWorshipTag}>No horário do culto</span>
        )}
        {conflict && (
          <span className={styles.memberScheduleConflictTag}>
            {conflictTag}
          </span>
        )}
      </span>
      {checked && (
        <span className={styles.memberCardCheck} aria-hidden="true">
          <CheckIcon />
        </span>
      )}
    </label>
  );
}
