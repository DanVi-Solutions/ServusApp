import { CheckIcon } from "./icons";
import styles from "./FloatingSaveButton.module.css";

export function FloatingSaveButton({
  isSaving = false,
  disabled = false,
  tone = "primary",
  label = "Salvar alterações",
  savingLabel = "Salvando...",
  type = "button",
  className = "",
  ...buttonProps
}) {
  return (
    <button
      {...buttonProps}
      type={type}
      disabled={disabled || isSaving}
      aria-busy={isSaving}
      data-tone={tone}
      data-floating-save=""
      className={`${styles.floatingSave} ${className}`}
    >
      <CheckIcon />
      <span>{isSaving ? savingLabel : label}</span>
    </button>
  );
}
