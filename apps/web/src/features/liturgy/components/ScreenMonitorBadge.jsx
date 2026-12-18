import styles from "./ScreenMonitorBadge.module.css";

function describeConnections(count) {
  if (count === 0) return "Nenhuma tela conectada a este link agora";
  if (count === 1) return "1 tela conectada a este link agora";
  return `${count} telas conectadas a este link agora`;
}

export function ScreenMonitorBadge({ count = 0, isLive = false }) {
  const label = describeConnections(count);
  return (
    <span
      className={styles.monitor}
      data-live={isLive || undefined}
      role="img"
      aria-label={label}
      title={label}
    >
      <svg
        className={styles.monitorShape}
        viewBox="0 0 48 42"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="2"
          y="2"
          width="44"
          height="29"
          rx="5"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <path
          d="M24 31v6M15 39.5h18"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
      <span className={styles.count} aria-hidden="true">
        {count}
      </span>
    </span>
  );
}
