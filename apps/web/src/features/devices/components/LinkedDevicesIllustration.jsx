import styles from "./LinkedDevicesIllustration.module.css";

export function LinkedDevicesIllustration({ className = "" }) {
  return (
    <svg
      className={`${styles.illustration} ${className}`}
      viewBox="0 0 240 144"
      aria-hidden="true"
      focusable="false"
    >
      <ellipse className={styles.blob} cx="128" cy="80" rx="108" ry="58" />

      <rect
        className={styles.frame}
        x="92"
        y="20"
        width="120"
        height="80"
        rx="9"
      />
      <rect
        className={styles.screen}
        x="100"
        y="28"
        width="104"
        height="64"
        rx="4"
      />
      <rect
        className={styles.mark}
        x="139"
        y="46"
        width="11"
        height="9"
        rx="3"
      />
      <rect
        className={styles.mark}
        x="154"
        y="46"
        width="11"
        height="9"
        rx="3"
      />
      <rect
        className={styles.mark}
        x="139"
        y="58"
        width="11"
        height="16"
        rx="3"
      />
      <rect
        className={styles.mark}
        x="154"
        y="58"
        width="11"
        height="16"
        rx="3"
      />
      <rect
        className={styles.frame}
        x="78"
        y="100"
        width="148"
        height="9"
        rx="4.5"
      />
      <rect
        className={styles.notch}
        x="138"
        y="100"
        width="28"
        height="3.5"
        rx="1.75"
      />

      <rect
        className={styles.frame}
        x="30"
        y="40"
        width="62"
        height="98"
        rx="12"
      />
      <rect
        className={styles.phoneScreen}
        x="37"
        y="51"
        width="48"
        height="78"
        rx="6"
      />
      <rect
        className={styles.notch}
        x="53"
        y="45"
        width="16"
        height="2.5"
        rx="1.25"
      />
      <path
        className={styles.bracket}
        d="M48 79v-6h6M68 73h6v6M48 97v6h6M74 97v6h-6"
      />
      <rect
        className={styles.scanLine}
        x="48"
        y="87"
        width="26"
        height="2.5"
        rx="1.25"
      />

      <circle className={styles.badge} cx="92" cy="40" r="12" />
      <path className={styles.badgeCheck} d="M86.5 40.2l3.6 3.6 6.8-7.4" />
    </svg>
  );
}
