import { LoopIcon } from "@/components/ui/icons";
import styles from "./SubstitutionTag.module.css";

export function SubstitutionTag({ children, className = "" }) {
  return (
    <span className={`${styles.tag} ${className}`.trim()}>
      <svg className={styles.outline} aria-hidden="true">
        <rect className={styles.track} />
      </svg>
      <LoopIcon className={styles.icon} />
      <span className={styles.label}>{children}</span>
    </span>
  );
}
