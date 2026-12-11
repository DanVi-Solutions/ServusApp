import styles from "./SaveButton.module.css";

export const saveFooterClassName = styles.saveFooter;

export function SaveButton({
  isSaving = false,
  className = "",
  children,
  type = "submit",
  ...buttonProps
}) {
  return (
    <button
      {...buttonProps}
      type={type}
      aria-busy={isSaving}
      data-save-button=""
      data-save-state={isSaving ? "saving" : "idle"}
      className={`${className} ${styles.saveButton}`}
    >
      <span className={styles.saveLabel}>{children}</span>
      <span className={styles.saveDots} aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    </button>
  );
}
