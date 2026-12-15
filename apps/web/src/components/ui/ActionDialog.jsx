import { useId } from "react";
import { AlertCircleIcon, CloseIcon } from "./icons";
import { SaveButton, saveFooterClassName } from "./SaveButton";
import styles from "./ActionDialog.module.css";

export function ActionDialog({
  dialogRef,
  tone = "primary",
  icon,
  title,
  subject,
  facts = [],
  error = "",
  children,
  cancelLabel = "Cancelar",
  confirmLabel,
  confirmIcon,
  isBusy = false,
  confirmDisabled = false,
  onConfirm,
  onClose,
  cancelButtonRef,
  className = "",
}) {
  const titleId = useId();
  const factsId = useId();
  const closeDialog = () => dialogRef.current?.close("cancel");

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      aria-describedby={facts.length > 0 ? factsId : undefined}
      data-tone={tone}
      className={`${styles.dialog} ${className}`}
      onCancel={(event) => {
        if (isBusy) event.preventDefault();
      }}
      onClose={onClose}
    >
      <form className={styles.form} noValidate onSubmit={onConfirm}>
        <button
          type="button"
          aria-label="Fechar"
          disabled={isBusy}
          className={styles.closeButton}
          onClick={closeDialog}
        >
          <CloseIcon />
        </button>

        <div className={styles.hero} aria-hidden="true">
          <span className={styles.orbit} />
          <span className={styles.spark} />
          <span className={styles.spark} />
          <span className={styles.spark} />
          <span className={styles.heroIcon}>{icon}</span>
        </div>

        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>

        {subject && <p className={styles.subject}>{subject}</p>}

        {facts.length > 0 && (
          <ul id={factsId} className={styles.facts}>
            {facts.map((fact, index) => (
              <li key={index} className={styles.fact} data-tone={fact.tone}>
                <span className={styles.factIcon} aria-hidden="true">
                  {fact.icon}
                </span>
                <span>{fact.text}</span>
              </li>
            ))}
          </ul>
        )}

        {children}

        {error && (
          <div className={styles.error} role="alert">
            <AlertCircleIcon className={styles.errorIcon} />
            <span>{error}</span>
          </div>
        )}

        <div className={`${styles.actions} ${saveFooterClassName}`}>
          <button
            ref={cancelButtonRef}
            type="button"
            autoFocus
            disabled={isBusy}
            className={styles.cancelButton}
            onClick={closeDialog}
          >
            {cancelLabel}
          </button>
          <SaveButton
            isSaving={isBusy}
            disabled={isBusy || confirmDisabled}
            className={styles.confirmButton}
          >
            {confirmIcon}
            <span>{confirmLabel}</span>
          </SaveButton>
        </div>
      </form>
    </dialog>
  );
}
