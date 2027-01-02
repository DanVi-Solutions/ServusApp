"use client";

import { useEffect, useId, useRef } from "react";
import { SaveButton, saveFooterClassName } from "@/components/ui/SaveButton";
import { CloseIcon } from "@/components/ui/icons";
import {
  clearRightDrawerAttrs,
  closeAnimatedRightDrawer,
  openRightDrawer,
  setupRightDrawerOutsideCollapse,
  shouldIgnoreRightDrawerClose,
} from "@/lib/rightDrawer";
import actionStyles from "@/components/ui/ActionDialog.module.css";
import formStyles from "@/components/ui/FormDrawer.module.css";
import styles from "./LiturgyDrawer.module.css";

export function LiturgyDrawerFrame({
  dialogRef,
  title,
  subtitle = "",
  isBusy = false,
  submitLabel,
  submitDisabled = false,
  cancelLabel = "Cancelar",
  allowCollapse = true,
  initialFocusRef,
  onSubmit,
  onClose,
  children,
}) {
  const titleId = useId();
  const isCleaningUpRef = useRef(false);
  const isBusyRef = useRef(isBusy);

  useEffect(() => {
    isBusyRef.current = isBusy;
  }, [isBusy]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    isCleaningUpRef.current = false;
    openRightDrawer(dialog, {
      allowCollapse,
      canDismiss: () => !isBusyRef.current,
    });
    const rafId = window.requestAnimationFrame(() => {
      initialFocusRef?.current?.focus({ preventScroll: true });
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      isCleaningUpRef.current = true;
      clearRightDrawerAttrs(dialog);
      dialog.removeAttribute("data-closing");
      if (dialog.open) dialog.close();
    };
  }, [dialogRef, initialFocusRef, allowCollapse]);

  useEffect(() => {
    return setupRightDrawerOutsideCollapse(dialogRef.current, {
      allowCollapse,
      canCollapse: () => !isBusyRef.current,
    });
  }, [dialogRef, allowCollapse]);

  const close = () => {
    if (!isBusy) closeAnimatedRightDrawer(dialogRef.current);
  };

  return (
    <dialog
      ref={dialogRef}
      data-side-drawer="right"
      aria-labelledby={titleId}
      className={styles.drawer}
      onCancel={(event) => {
        if (event.cancelable) {
          event.preventDefault();
          close();
        }
      }}
      onClose={() => {
        const dialog = dialogRef.current;
        if (
          !dialog ||
          isCleaningUpRef.current ||
          shouldIgnoreRightDrawerClose(dialog)
        ) {
          return;
        }
        dialog.returnValue = "";
        onClose?.();
      }}
    >
      <div className={formStyles.header}>
        <button
          type="button"
          aria-label="Fechar"
          className={actionStyles.closeButton}
          disabled={isBusy}
          onClick={close}
        >
          <CloseIcon />
        </button>
        <h2 id={titleId} className={actionStyles.title}>
          {title}
        </h2>
        {subtitle && <p className={formStyles.windowNote}>{subtitle}</p>}
      </div>

      <form className={styles.drawerForm} noValidate onSubmit={onSubmit}>
        <div className={styles.drawerBody}>{children}</div>

        <div
          className={`${formStyles.footer} ${submitLabel ? saveFooterClassName : ""}`}
        >
          <button
            type="button"
            className={actionStyles.cancelButton}
            disabled={isBusy}
            onClick={close}
          >
            {cancelLabel}
          </button>
          {submitLabel && (
            <SaveButton
              isSaving={isBusy}
              disabled={isBusy || submitDisabled}
              className={actionStyles.confirmButton}
            >
              {submitLabel}
            </SaveButton>
          )}
        </div>
      </form>
    </dialog>
  );
}
