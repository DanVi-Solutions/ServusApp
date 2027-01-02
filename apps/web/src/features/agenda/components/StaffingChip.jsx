import { LoopIcon } from "@/components/ui/icons";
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

function StatusDot({ hollow = false, className }) {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" className={className}>
      {hollow ? (
        <circle
          cx="6"
          cy="6"
          r="4.25"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
      ) : (
        <circle cx="6" cy="6" r="5" fill="currentColor" />
      )}
    </svg>
  );
}

export function StaffingChip({ status, children, showDot = true }) {
  const label = STAFFING_LABEL[status];
  const statusText =
    children === label ? null : (
      <span className="visually-hidden">: {label}</span>
    );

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
      {showDot && (
        <StatusDot hollow={status === STAFFING.DRAFT} className={styles.dot} />
      )}
      {children}
      {statusText}
    </span>
  );
}

export function StaffingLegend() {
  return (
    <aside
      className={styles.legend}
      aria-label="Legenda da situação das escalas"
    >
      <span className={styles.legendTitle}>Situação das escalas</span>
      <ul className={styles.legendList}>
        {STAFFING_LEGEND.map((status) => (
          <li key={status} className={styles.legendItem} data-status={status}>
            {status === STAFFING.AWAITING_SUBSTITUTION ? (
              <LoopIcon className={styles.legendIcon} aria-hidden="true" />
            ) : (
              <StatusDot
                hollow={status === STAFFING.DRAFT}
                className={styles.legendSwatch}
              />
            )}
            <span>{STAFFING_LABEL[status]}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
