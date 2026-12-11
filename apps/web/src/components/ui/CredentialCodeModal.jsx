"use client";

import { Fragment, useEffect, useId, useRef, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  CopyIcon,
  KeyIcon,
  MessageCircleIcon,
  UserPlusIcon,
} from "@/components/ui/icons";
import { buildCredentialInviteMessage } from "@/lib/credentialInviteMessage";
import { copyTextToClipboard, CREDENTIAL_STATUS } from "@/lib/roles";
import actionStyles from "./ActionDialog.module.css";
import styles from "./CredentialCodeModal.module.css";

const COPIED_FEEDBACK_MS = 2200;

function setupClosedByFallback(dialog, allowBackdropDismiss, onDismiss) {
  if (!dialog || !allowBackdropDismiss || "closedBy" in HTMLDialogElement.prototype) {
    return undefined;
  }

  const isOutside = (event) => {
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };

  let pressedOutside = false;
  const handlePointerDown = (event) => {
    pressedOutside = isOutside(event);
  };
  const handlePointerUp = (event) => {
    if (pressedOutside && isOutside(event)) {
      onDismiss();
    }
    pressedOutside = false;
  };

  dialog.addEventListener("pointerdown", handlePointerDown);
  dialog.addEventListener("pointerup", handlePointerUp);

  return () => {
    dialog.removeEventListener("pointerdown", handlePointerDown);
    dialog.removeEventListener("pointerup", handlePointerUp);
  };
}

function WhatsAppFormattedText({ text }) {
  return text.split(/(\*[^*\n]+\*)/).map((part, index) =>
    part.startsWith("*") && part.endsWith("*") && part.length > 2 ? (
      <strong key={index}>{part.slice(1, -1)}</strong>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    )
  );
}

function statusLabelOf(status, isHashedSelf) {
  if (isHashedSelf) return "Código pessoal";
  if (status === CREDENTIAL_STATUS.RECOVERING) return "Recuperação";
  if (status === CREDENTIAL_STATUS.PENDING) return "Primeiro acesso";
  return "Ativo";
}

function CredentialCodeModalContent({
  modalState,
  titleId,
  isHashedSelf,
  primaryButtonRef,
  confirmCheckboxRef,
  cancelGuardNotice,
  onClearCancelGuard,
  onRequestDismiss,
}) {
  const toast = useToast();
  const confirmCheckboxId = useId();
  const confirmErrorId = useId();
  const guardNoticeId = useId();
  const messageLabelId = useId();

  const copyTimerRef = useRef(null);
  const [copiedTarget, setCopiedTarget] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [confirmError, setConfirmError] = useState("");

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const code = modalState.credentialNumber;
  const inviteMessage = isHashedSelf
    ? ""
    : buildCredentialInviteMessage({
        name: modalState.personName,
        status: modalState.status,
        credentialNumber: code,
      });

  const copy = async (target) => {
    const didCopy = await copyTextToClipboard(target === "message" ? inviteMessage : code);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }

    if (!didCopy) {
      toast.error(`Não foi possível copiar automaticamente. Código: ${code}`);
      return;
    }

    setCopiedTarget(target);
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedTarget(null);
    }, COPIED_FEEDBACK_MS);
  };

  const handleFinish = () => {
    if (isHashedSelf && !confirmed) {
      setConfirmError("Confirme que copiou ou anotou o novo código antes de fechar.");
      confirmCheckboxRef.current?.focus();
      return;
    }

    onRequestDismiss("done");
  };

  const isCodeCopied = copiedTarget === "code";
  const isMessageCopied = copiedTarget === "message";
  const HeroIcon =
    isHashedSelf || modalState.status === CREDENTIAL_STATUS.RECOVERING
      ? KeyIcon
      : UserPlusIcon;

  return (
    <div className={actionStyles.form}>
      {!isHashedSelf && (
        <button
          type="button"
          aria-label="Fechar janela"
          className={actionStyles.closeButton}
          onClick={() => onRequestDismiss("cancel")}
        >
          <CloseIcon />
        </button>
      )}

      <div className={actionStyles.hero} aria-hidden="true">
        <span className={actionStyles.orbit} />
        <span className={actionStyles.spark} />
        <span className={actionStyles.spark} />
        <span className={actionStyles.spark} />
        <span className={actionStyles.heroIcon}>
          <HeroIcon />
        </span>
      </div>

      <h2 id={titleId} className={actionStyles.title}>
        {modalState.title || "Código de acesso gerado"}
      </h2>

      {modalState.subtitle && <p className={styles.subtitle}>{modalState.subtitle}</p>}

      {modalState.personName && (
        <p className={actionStyles.subject}>
          <strong>{modalState.personName}</strong> ·{" "}
          {statusLabelOf(modalState.status, isHashedSelf)}
        </p>
      )}

      <div className={styles.ticket}>
        <span className={styles.ticketLabel}>
          <KeyIcon />
          Código de acesso
        </span>
        <button
          ref={isHashedSelf ? primaryButtonRef : undefined}
          type="button"
          className={styles.ticketCopy}
          data-copied={isCodeCopied || undefined}
          onClick={() => copy("code")}
        >
          {isCodeCopied ? <CheckIcon /> : <CopyIcon />}
          <span aria-live="polite">{isCodeCopied ? "Copiado" : "Copiar"}</span>
        </button>
        <p className={styles.ticketCode}>{code}</p>
        {!isHashedSelf && (
          <p className={styles.ticketNote}>
            <ClockIcon />
            Válido por 7 dias
          </p>
        )}
      </div>

      {!isHashedSelf && (
        <section className={styles.message} aria-labelledby={messageLabelId}>
          <span id={messageLabelId} className={styles.messageLabel}>
            <MessageCircleIcon />
            Mensagem pronta para o WhatsApp
          </span>
          <p className={styles.messageBubble} tabIndex={0}>
            <WhatsAppFormattedText text={inviteMessage} />
          </p>
        </section>
      )}

      {isHashedSelf && (
        <div className={styles.warning}>
          <AlertTriangleIcon />
          <p>
            Somente você saberá este código: ele não poderá ser visualizado novamente, nem
            por administradores. Todos os outros dispositivos conectados foram encerrados.
          </p>
        </div>
      )}

      {isHashedSelf && (
        <div className={styles.confirmBox}>
          <div className={styles.checkboxRow}>
            <input
              ref={confirmCheckboxRef}
              id={confirmCheckboxId}
              type="checkbox"
              checked={confirmed}
              aria-invalid={confirmError ? "true" : "false"}
              aria-describedby={
                [confirmError ? confirmErrorId : "", cancelGuardNotice ? guardNoticeId : ""]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
              className={styles.checkbox}
              onChange={(event) => {
                setConfirmed(event.currentTarget.checked);
                if (event.currentTarget.checked) {
                  setConfirmError("");
                  onClearCancelGuard();
                }
              }}
            />
            <label htmlFor={confirmCheckboxId} className={styles.checkboxLabel}>
              Confirmo que copiei ou anotei meu novo código de acesso.
            </label>
          </div>

          {confirmError && (
            <div id={confirmErrorId} className={styles.errorMsg}>
              <AlertCircleIcon className={styles.errorIcon} />
              <span>{confirmError}</span>
            </div>
          )}

          <p
            id={guardNoticeId}
            className={`${styles.guardNotice} ${
              cancelGuardNotice ? styles.guardNoticeVisible : ""
            }`}
            aria-live="polite"
          >
            {cancelGuardNotice || "Confirme que anotou o código antes de fechar."}
          </p>
        </div>
      )}

      <div className={actionStyles.actions}>
        {isHashedSelf ? (
          <button type="button" className={actionStyles.confirmButton} onClick={handleFinish}>
            <CheckIcon />
            <span>Concluir</span>
          </button>
        ) : (
          <>
            <button type="button" className={actionStyles.cancelButton} onClick={handleFinish}>
              Concluir
            </button>
            <button
              ref={primaryButtonRef}
              type="button"
              className={`${actionStyles.confirmButton} ${styles.copyMessageButton}`}
              data-copied={isMessageCopied || undefined}
              onClick={() => copy("message")}
            >
              {isMessageCopied ? <CheckIcon /> : <CopyIcon />}
              <span aria-live="polite">
                {isMessageCopied ? "Mensagem copiada" : "Copiar mensagem"}
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function CredentialCodeModal({ modalState, onClose }) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const primaryButtonRef = useRef(null);
  const confirmCheckboxRef = useRef(null);
  const [cancelGuardNotice, setCancelGuardNotice] = useState("");

  const isOpen = Boolean(modalState?.credentialNumber);
  const isHashedSelf = modalState?.variant === "hashed-self";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
        window.requestAnimationFrame(() => {
          primaryButtonRef.current?.focus();
        });
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen, modalState?.credentialNumber]);

  useEffect(() => {
    return setupClosedByFallback(dialogRef.current, !isHashedSelf, () => {
      dialogRef.current?.close("dismiss");
    });
  }, [isHashedSelf]);

  const handleCancel = (event) => {
    if (isHashedSelf) {
      event.preventDefault();
      setCancelGuardNotice("Copie seu novo código e marque a confirmação antes de fechar.");
      confirmCheckboxRef.current?.focus();
    }
  };

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = "";
    }
    setCancelGuardNotice("");
    onClose?.();
  };

  return (
    <dialog
      ref={dialogRef}
      closedby={isHashedSelf ? "none" : "any"}
      aria-labelledby={titleId}
      className={actionStyles.dialog}
      onCancel={handleCancel}
      onClose={handleClose}
    >
      {isOpen && (
        <CredentialCodeModalContent
          key={modalState.credentialNumber}
          modalState={modalState}
          titleId={titleId}
          isHashedSelf={isHashedSelf}
          primaryButtonRef={primaryButtonRef}
          confirmCheckboxRef={confirmCheckboxRef}
          cancelGuardNotice={cancelGuardNotice}
          onClearCancelGuard={() => setCancelGuardNotice("")}
          onRequestDismiss={(reason) => dialogRef.current?.close(reason)}
        />
      )}
    </dialog>
  );
}
