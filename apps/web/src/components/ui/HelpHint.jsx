"use client";

import { useId } from "react";
import { CloseIcon } from "@/components/ui/icons";
import styles from "./HelpHint.module.css";

export function HelpHint({ label, title, tone, children }) {
  const popoverId = useId();

  return (
    <>
      <button
        type="button"
        popoverTarget={popoverId}
        aria-label={label}
        className={`${styles.trigger} ${
          tone === "inverse" ? styles.triggerInverse : ""
        }`}
      >
        <span aria-hidden="true">?</span>
      </button>
      <div
        id={popoverId}
        popover="auto"
        role="tooltip"
        className={styles.popover}
      >
        <div className={styles.header}>
          <p className={styles.title}>{title}</p>
          <button
            type="button"
            popoverTarget={popoverId}
            popoverTargetAction="hide"
            aria-label="Fechar explicação"
            className={styles.close}
          >
            <CloseIcon />
          </button>
        </div>
        <p className={styles.body}>{children}</p>
      </div>
    </>
  );
}
