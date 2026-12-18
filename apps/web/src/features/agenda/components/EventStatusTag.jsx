import { EVENT_STATUS } from "@/features/agenda/utils/eventStatus";
import styles from "./AgendaView.module.css";

export function EventStatusTag({ status }) {
  if (status === EVENT_STATUS.CONTROLLED_LIVE) {
    return (
      <span className={styles.controlledLiveTag}>
        <span className={styles.controlledLiveDot} aria-hidden="true" />
        Ao vivo
      </span>
    );
  }
  if (status === EVENT_STATUS.LIVE) {
    return <span className={styles.liveTag}>Agora</span>;
  }
  if (status === EVENT_STATUS.SOON) {
    return <span className={styles.soonTag}>Em breve</span>;
  }
  return null;
}
