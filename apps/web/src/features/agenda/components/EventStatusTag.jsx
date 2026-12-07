import { EVENT_STATUS } from "@/features/agenda/utils/eventStatus";
import styles from "./AgendaView.module.css";

export function EventStatusTag({ status }) {
  if (status === EVENT_STATUS.LIVE) {
    return (
      <span className={styles.liveTag}>
        <span className={styles.liveDot} aria-hidden="true" />
        Agora
      </span>
    );
  }
  if (status === EVENT_STATUS.SOON) {
    return <span className={styles.soonTag}>Em breve</span>;
  }
  return null;
}
