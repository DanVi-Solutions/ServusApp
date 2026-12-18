"use client";

import { useEffect, useState } from "react";
import { GripVerticalIcon, PencilIcon, TrashIcon } from "@/components/ui/icons";
import { formatDuration } from "../hooks/useLiturgyTimer";
import { useSortableList } from "../hooks/useSortableList";
import { MarqueeText } from "./MarqueeText";
import styles from "./ProgramView.module.css";

const ARMED_TIMEOUT_MS = 6000;

function describeVariance(seconds) {
  const amount = formatDuration(Math.abs(seconds));
  return seconds > 0 ? `${amount} de atraso` : `${amount} adiantado`;
}
const CONFIRMING_TIMEOUT_MS = 2000;

function describeSelection(block, { isActive, isArmed }) {
  if (isActive) return `${block.title}, bloco atual`;
  if (isArmed) return `Confirmar a troca para o bloco ${block.title}`;
  return `Selecionar o bloco ${block.title}`;
}

export function ProgramBlockList({
  blocks,
  activeIndex = -1,
  canManage = false,
  canJump = false,
  dragByHandle = false,
  disabled = false,
  emptyMessage = "",
  onReorder,
  onEdit,
  onDelete,
  onJump,
}) {
  const lockedCount = activeIndex + 1;
  const hasReorderableBlocks = blocks.length - lockedCount > 1;
  const {
    listRef,
    draggingId,
    holdingId,
    getItemStyle,
    getItemProps,
    getKeyboardHandleProps,
    isClickSuppressed,
  } = useSortableList(blocks, {
    onReorder,
    disabled: !canManage || disabled,
    lockedCount,
  });
  const [armedId, setArmedId] = useState(null);
  const [confirmingId, setConfirmingId] = useState(null);

  useEffect(() => {
    if (!armedId) return undefined;
    const timeout = window.setTimeout(() => setArmedId(null), ARMED_TIMEOUT_MS);
    return () => window.clearTimeout(timeout);
  }, [armedId]);

  useEffect(() => {
    if (!confirmingId) return undefined;
    const timeout = window.setTimeout(
      () => setConfirmingId(null),
      CONFIRMING_TIMEOUT_MS,
    );
    return () => window.clearTimeout(timeout);
  }, [confirmingId]);

  if (blocks.length === 0) {
    return (
      <p className={styles.emptyBlocks}>
        {emptyMessage ||
          (canManage
            ? "Nenhum bloco ainda. Crie os blocos do culto na ordem em que vão acontecer."
            : "A programação deste culto ainda não tem blocos.")}
      </p>
    );
  }

  const canSelect = canManage && canJump;

  const handleSelect = (block, isActive) => {
    if (isClickSuppressed()) return;
    if (isActive) {
      setArmedId(null);
      return;
    }
    if (armedId !== block.id) {
      setArmedId(block.id);
      return;
    }
    setArmedId(null);
    setConfirmingId(block.id);
    onJump?.(block);
  };

  return (
    <ol
      ref={listRef}
      className={styles.blockList}
      data-sortable={canManage || undefined}
    >
      {blocks.map((block, index) => {
        const isActive = index === activeIndex;
        const isDone = activeIndex >= 0 && index < activeIndex;
        const isReorderable = hasReorderableBlocks && index >= lockedCount;
        const dragProps = canManage ? getItemProps(block.id) : {};
        const isArmed = canSelect && armedId === block.id && !isActive;
        const isConfirming = confirmingId === block.id && !isActive;
        const content = (
          <>
            <span className={styles.blockIndex} aria-hidden="true">
              {index + 1}
            </span>
            <span className={styles.blockInfo}>
              <MarqueeText className={styles.blockTitle}>
                {block.title}
              </MarqueeText>
              {isArmed ? (
                <span className={styles.blockArmedHint}>Toque de novo</span>
              ) : (
                (block.responsible || block.notes) && (
                  <span className={styles.blockDetails}>
                    {[block.responsible, block.notes]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                )
              )}
            </span>
            <span className={styles.blockTimes}>
              <span className={styles.durationChip}>
                {formatDuration(block.durationSeconds)}
              </span>
              {Number.isFinite(block.varianceSeconds) &&
                block.varianceSeconds !== 0 && (
                  <span
                    className={styles.varianceChip}
                    data-variance={block.varianceSeconds > 0 ? "late" : "early"}
                    title={describeVariance(block.varianceSeconds)}
                    aria-label={describeVariance(block.varianceSeconds)}
                  >
                    {formatDuration(Math.abs(block.varianceSeconds))}
                  </span>
                )}
            </span>
          </>
        );
        return (
          <li
            key={block.id}
            data-sortable-id={block.id}
            data-active={isActive || isConfirming || undefined}
            data-armed={isArmed || undefined}
            data-done={(isDone && !isArmed && !isConfirming) || undefined}
            data-holding={holdingId === block.id || undefined}
            data-dragging={draggingId === block.id || undefined}
            className={styles.blockRow}
            style={getItemStyle(index)}
            {...(dragByHandle ? {} : dragProps)}
          >
            {canManage &&
              (isReorderable ? (
                <button
                  className={styles.dragHandle}
                  {...(dragByHandle ? dragProps : {})}
                  {...getKeyboardHandleProps(
                    block.id,
                    `Reordenar o bloco ${block.title}. Segure e arraste, ou use as setas.`,
                  )}
                >
                  <GripVerticalIcon />
                </button>
              ) : (
                <span className={styles.dragHandleSlot} aria-hidden="true" />
              ))}
            {canSelect ? (
              <button
                type="button"
                className={styles.blockSelect}
                aria-label={describeSelection(block, { isActive, isArmed })}
                aria-pressed={isArmed}
                aria-current={isActive ? "step" : undefined}
                disabled={disabled}
                onClick={() => handleSelect(block, isActive)}
              >
                {content}
              </button>
            ) : (
              <span className={styles.blockContent}>{content}</span>
            )}
            {canManage && (
              <span className={styles.blockActions} data-sortable-ignore>
                <button
                  type="button"
                  className={styles.blockIconButton}
                  aria-label={`Editar o bloco ${block.title}`}
                  title="Editar bloco"
                  disabled={disabled}
                  onClick={() => onEdit?.(block)}
                >
                  <PencilIcon />
                </button>
                <button
                  type="button"
                  className={`${styles.blockIconButton} ${styles.blockIconButtonDanger}`}
                  aria-label={`Excluir o bloco ${block.title}`}
                  title="Excluir bloco"
                  disabled={disabled}
                  onClick={() => onDelete?.(block)}
                >
                  <TrashIcon />
                </button>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
