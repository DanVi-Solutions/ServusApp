"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { SaveButton, saveFooterClassName } from "@/components/ui/SaveButton";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CloseIcon,
} from "@/components/ui/icons";
import {
  clearRightDrawerAttrs,
  closeAnimatedRightDrawer,
  openRightDrawer,
  setupRightDrawerOutsideCollapse,
  shouldIgnoreRightDrawerClose,
} from "@/lib/rightDrawer";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import actionStyles from "@/components/ui/ActionDialog.module.css";
import formStyles from "@/components/ui/FormDrawer.module.css";
import drawerStyles from "./MonthlyScheduleView.module.css";
import styles from "./PublishBatchDrawer.module.css";

const PUBLISH_CONCURRENCY = 2;

async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function consume() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex++;
      results[currentIndex] = await worker(items[currentIndex], currentIndex);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => consume()),
  );
  return results;
}

const COPY = {
  schedule: {
    countOf: (count) => (count === 1 ? "1 escala" : `${count} escalas`),
    selected: (count, total) => `${count} de ${total} selecionada(s)`,
    noneSelected: "Nenhuma escala selecionada",
    pickOne: "Selecione ao menos uma escala.",
    intro:
      "Marque as escalas em rascunho que a equipe já pode ver. Quem estiver escalado recebe o aviso para confirmar presença.",
    empty: "Não há escalas em rascunho no período liberado.",
    closeLabel: "Fechar publicação de escalas",
    doneLabel: (count) => (count === 1 ? "Publicada" : `${count} publicadas`),
    partial: (count) =>
      count === 1 ? "1 escala publicada. " : `${count} escalas publicadas. `,
  },
  event: {
    countOf: (count) => (count === 1 ? "1 evento" : `${count} eventos`),
    selected: (count, total) => `${count} de ${total} selecionado(s)`,
    noneSelected: "Nenhum evento selecionado",
    pickOne: "Selecione ao menos um evento.",
    intro:
      "Marque os eventos em rascunho que já podem aparecer na agenda. Os responsáveis dos ministérios indicados recebem o aviso.",
    empty: "Não há eventos em rascunho para publicar.",
    closeLabel: "Fechar publicação de eventos",
    doneLabel: (count) => (count === 1 ? "Publicado" : `${count} publicados`),
    partial: (count) =>
      count === 1 ? "1 evento publicado. " : `${count} eventos publicados. `,
  },
};

function groupItems(items) {
  const groups = new Map();
  for (const item of items) {
    const key = item.groupId ?? "";
    const group = groups.get(key) ?? {
      id: key,
      name: item.groupName ?? "",
      items: [],
    };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export function PublishBatchDrawer({
  kind = "schedule",
  items = [],
  publishItem,
  onPublished,
  onClose,
}) {
  const copy = COPY[kind] ?? COPY.schedule;

  const titleId = useId();
  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const isCleaningUpRef = useRef(false);

  const [publishedIds, setPublishedIds] = useState(() => new Set());
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [isBusy, setIsBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const pending = useMemo(
    () => items.filter((item) => !publishedIds.has(item.id)),
    [items, publishedIds],
  );
  const groups = useMemo(() => groupItems(pending), [pending]);
  const showGroupHeadings = groups.length > 1;
  const selectedCount = pending.filter((item) =>
    selectedIds.has(item.id),
  ).length;
  const allSelected = pending.length > 0 && selectedCount === pending.length;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    isCleaningUpRef.current = false;
    openRightDrawer(dialog);
    const rafId = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      isCleaningUpRef.current = true;
      clearRightDrawerAttrs(dialog);
      dialog.removeAttribute("data-closing");
      if (dialog.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    return setupRightDrawerOutsideCollapse(dialogRef.current, {
      canCollapse: () => !isBusy,
    });
  }, [isBusy]);

  const handleDialogClose = () => {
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
  };

  const closeDrawer = () => closeAnimatedRightDrawer(dialogRef.current);

  const toggleItem = (itemId) => {
    setFormError("");
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const toggleAll = () => {
    setFormError("");
    setSelectedIds(
      allSelected ? new Set() : new Set(pending.map((item) => item.id)),
    );
  };

  const handlePublish = async () => {
    const chosen = pending.filter((item) => selectedIds.has(item.id));
    if (chosen.length === 0) {
      setFormError(copy.pickOne);
      return;
    }

    setIsBusy(true);
    setFormError("");
    const outcomes = await runWithConcurrency(
      chosen,
      PUBLISH_CONCURRENCY,
      async (item) => ({
        item,
        result: await publishItem(item.id),
      }),
    );

    const succeeded = outcomes.filter((entry) => entry.result.ok);
    const failed = outcomes.filter((entry) => !entry.result.ok);

    if (succeeded.length > 0) await onPublished?.();

    if (failed.length === 0) {
      await closeDrawerAfterSave(dialogRef.current, {
        label: copy.doneLabel(succeeded.length),
      });
      return;
    }

    setIsBusy(false);
    setPublishedIds((prev) => {
      const next = new Set(prev);
      for (const entry of succeeded) next.add(entry.item.id);
      return next;
    });
    setSelectedIds(new Set(failed.map((entry) => entry.item.id)));
    const failedNames = failed.map((entry) => entry.item.title).join(", ");
    setFormError(
      `${succeeded.length > 0 ? copy.partial(succeeded.length) : ""}Não foi possível publicar ${failedNames}. ${
        failed[0].result.error || "Tente novamente."
      }`,
    );
  };

  return (
    <dialog
      ref={dialogRef}
      data-side-drawer="right"
      aria-labelledby={titleId}
      className={drawerStyles.scheduleDrawer}
      onCancel={(event) => {
        if (event.cancelable) {
          event.preventDefault();
          if (!isBusy) closeDrawer();
        }
      }}
      onClose={handleDialogClose}
    >
      <div className={formStyles.header}>
        <button
          ref={closeBtnRef}
          type="button"
          aria-label={copy.closeLabel}
          disabled={isBusy}
          className={actionStyles.closeButton}
          onClick={closeDrawer}
        >
          <CloseIcon />
        </button>

        <h2 id={titleId} className={actionStyles.title}>
          Publicar em lote
        </h2>
        {pending.length > 0 && (
          <p className={formStyles.windowNote}>
            {copy.countOf(pending.length)} em rascunho
          </p>
        )}
      </div>

      <div className={drawerStyles.scheduleDrawerForm}>
        <div className={`${drawerStyles.scheduleDrawerBody} ${styles.body}`}>
          {pending.length === 0 ? (
            <p className={drawerStyles.recurringEmptyNote}>{copy.empty}</p>
          ) : (
            <>
              <div className={styles.toolbar}>
                <span className={styles.selectionCount} aria-live="polite">
                  {selectedCount === 0
                    ? copy.noneSelected
                    : copy.selected(selectedCount, pending.length)}
                </span>
                <button
                  type="button"
                  disabled={isBusy}
                  className={styles.textButton}
                  onClick={toggleAll}
                >
                  {allSelected ? "Limpar seleção" : "Selecionar todos"}
                </button>
              </div>

              <p className={styles.intro}>{copy.intro}</p>

              {groups.map((group) => (
                <section
                  key={group.id}
                  aria-label={group.name || undefined}
                  className={styles.group}
                >
                  {showGroupHeadings && group.name && (
                    <h3 className={styles.groupTitle}>{group.name}</h3>
                  )}
                  <ul className={styles.itemList}>
                    {group.items.map((item) => {
                      const isSelected = selectedIds.has(item.id);
                      const [firstDetail, ...otherDetails] = item.details;
                      const details =
                        !showGroupHeadings && item.groupName
                          ? [
                              `${firstDetail} • ${item.groupName}`,
                              ...otherDetails,
                            ]
                          : item.details;
                      return (
                        <li key={item.id}>
                          <label
                            className={`${styles.itemRow} ${
                              isSelected ? styles.itemRowSelected : ""
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              disabled={isBusy}
                              className={styles.checkbox}
                              onChange={() => toggleItem(item.id)}
                            />
                            <span className={styles.itemText}>
                              <span className={styles.itemName}>
                                {item.title}
                              </span>
                              {details.map((detail) => (
                                <span key={detail} className={styles.itemMeta}>
                                  {detail}
                                </span>
                              ))}
                              {item.warning && (
                                <span className={styles.itemWarning}>
                                  <AlertTriangleIcon
                                    className={styles.itemWarningIcon}
                                  />
                                  {item.warning}
                                </span>
                              )}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </>
          )}

          {formError && (
            <div className={drawerStyles.formBannerError} role="alert">
              <AlertCircleIcon className={drawerStyles.fieldErrorIcon} />
              <span>{formError}</span>
            </div>
          )}
        </div>

        <div className={`${formStyles.footer} ${saveFooterClassName}`}>
          <button
            type="button"
            disabled={isBusy}
            className={actionStyles.cancelButton}
            onClick={closeDrawer}
          >
            Cancelar
          </button>
          <SaveButton
            type="button"
            isSaving={isBusy}
            disabled={isBusy || selectedCount === 0}
            className={actionStyles.confirmButton}
            onClick={handlePublish}
          >
            <span>
              {selectedCount === 0
                ? "Publicar"
                : `Publicar ${copy.countOf(selectedCount)}`}
            </span>
          </SaveButton>
        </div>
      </div>
    </dialog>
  );
}
