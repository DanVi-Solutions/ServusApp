import styles from "./ActionNotice.module.css";

export function ActionNotice({
  icon,
  title,
  detail,
  tag,
  label,
  tone = "warning",
  children,
}) {
  return (
    <section className={styles.notice} data-tone={tone} aria-label={label}>
      <div className={styles.main}>
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
        <div className={styles.body}>
          <div className={styles.heading}>
            <h2 className={styles.title}>{title}</h2>
            {tag && <span className={styles.tag}>{tag}</span>}
          </div>
          {detail && <p className={styles.detail}>{detail}</p>}
        </div>
      </div>
      {children && <div className={styles.actions}>{children}</div>}
    </section>
  );
}
