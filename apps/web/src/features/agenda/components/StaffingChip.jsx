import { SubstitutionTag } from "@/components/ui/SubstitutionTag";
import {
  STAFFING,
  STAFFING_LABEL,
  STAFFING_LEGEND,
} from "@/features/agenda/utils/staffing";
import styles from "./StaffingChip.module.css";

const TONE_CLASS = {
  [STAFFING.DRAFT]: styles.draft,
  [STAFFING.EMPTY]: styles.empty,
  [STAFFING.AWAITING_CONFIRMATION]: styles.awaiting,
  [STAFFING.CONFIRMED]: styles.confirmed,
};

export function StaffingChip({ status, children, showDot = true }) {
  const label = STAFFING_LABEL[status];
  const statusText = <span className="visually-hidden">: {label}</span>;

  if (status === STAFFING.AWAITING_SUBSTITUTION) {
    return (
      <span title={label} className={styles.swapWrap}>
        <SubstitutionTag className={styles.swap}>
          {children}
          {statusText}
        </SubstitutionTag>
      </span>
    );
  }

  return (
    <span title={label} className={`${styles.chip} ${TONE_CLASS[status]}`}>
      {showDot && <span className={styles.dot} aria-hidden="true" />}
      {children}
      {statusText}
    </span>
  );
}

export function StaffingLegend() {
  return (
    <div className={styles.legend}>
      <span className={styles.legendTitle}>Situação das escalas</span>
      <ul className={styles.legendList}>
        {STAFFING_LEGEND.map((status) => (
          <li key={status}>
            <StaffingChip status={status}>
              {STAFFING_LABEL[status]}
            </StaffingChip>
          </li>
        ))}
      </ul>
    </div>
  );
}
