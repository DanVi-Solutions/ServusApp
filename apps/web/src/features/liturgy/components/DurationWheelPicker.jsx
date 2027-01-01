"use client";

import { useCallback, useEffect, useRef } from "react";
import styles from "./DurationWheelPicker.module.css";

const ITEM_HEIGHT = 36;
const MINUTE_VALUES = Array.from({ length: 241 }, (_, index) => index);
const SECOND_VALUES = Array.from({ length: 60 }, (_, index) => index);
const TYPEAHEAD_TIMEOUT_MS = 800;
const DRAG_THRESHOLD_PX = 3;
const PROGRAMMATIC_SCROLL_TIMEOUT_MS = 450;

const padTwo = (number) => String(number).padStart(2, "0");

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function WheelColumn({
  label,
  unitSingular,
  unitPlural,
  values,
  value,
  disabled,
  onChange,
}) {
  const columnRef = useRef(null);
  const valueRef = useRef(value);
  const isDraggingRef = useRef(false);
  const movedDuringDragRef = useRef(false);
  const dragStartYRef = useRef(0);
  const dragStartScrollTopRef = useRef(0);
  const programmaticTargetRef = useRef(null);
  const programmaticTimerRef = useRef(null);
  const typeaheadBufferRef = useRef("");
  const typeaheadTimerRef = useRef(null);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const maxIndex = values.length - 1;

  const clampIndex = useCallback(
    (index) => Math.min(maxIndex, Math.max(0, index)),
    [maxIndex],
  );

  const clearProgrammaticTarget = useCallback(() => {
    programmaticTargetRef.current = null;
    if (programmaticTimerRef.current !== null) {
      window.clearTimeout(programmaticTimerRef.current);
      programmaticTimerRef.current = null;
    }
  }, []);

  const alignToIndex = useCallback(
    (index, { smooth = false } = {}) => {
      const column = columnRef.current;
      if (!column || column.clientHeight === 0) return;

      const targetIndex = clampIndex(index);
      const targetTop = targetIndex * ITEM_HEIGHT;

      if (Math.abs(column.scrollTop - targetTop) < 1) {
        clearProgrammaticTarget();
        return;
      }

      if (!smooth || prefersReducedMotion()) {
        clearProgrammaticTarget();
        column.scrollTop = targetTop;
        return;
      }

      programmaticTargetRef.current = targetIndex;
      if (programmaticTimerRef.current !== null) {
        window.clearTimeout(programmaticTimerRef.current);
      }
      programmaticTimerRef.current = window.setTimeout(
        clearProgrammaticTarget,
        PROGRAMMATIC_SCROLL_TIMEOUT_MS,
      );
      column.scrollTo({ top: targetTop, behavior: "smooth" });
    },
    [clampIndex, clearProgrammaticTarget],
  );

  const commitValue = useCallback(
    (nextIndex, { smooth = false } = {}) => {
      const clamped = clampIndex(nextIndex);
      if (clamped !== valueRef.current) {
        valueRef.current = clamped;
        onChange(values[clamped]);
      }
      alignToIndex(clamped, { smooth });
    },
    [alignToIndex, clampIndex, onChange, values],
  );

  useEffect(() => {
    const column = columnRef.current;
    if (!column) return undefined;

    const syncPosition = () => {
      if (isDraggingRef.current || programmaticTargetRef.current !== null) {
        return;
      }
      alignToIndex(valueRef.current, { smooth: false });
    };

    const rafId = window.requestAnimationFrame(syncPosition);
    let observer = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(syncPosition);
      observer.observe(column);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [alignToIndex]);

  useEffect(() => {
    if (isDraggingRef.current || programmaticTargetRef.current !== null) return;
    alignToIndex(value, { smooth: false });
  }, [alignToIndex, value]);

  useEffect(() => {
    return () => {
      clearProgrammaticTarget();
      if (typeaheadTimerRef.current !== null) {
        window.clearTimeout(typeaheadTimerRef.current);
      }
    };
  }, [clearProgrammaticTarget]);

  const handleScroll = () => {
    const column = columnRef.current;
    if (!column || isDraggingRef.current) return;

    const index = clampIndex(Math.round(column.scrollTop / ITEM_HEIGHT));

    if (programmaticTargetRef.current !== null) {
      if (index === programmaticTargetRef.current) {
        clearProgrammaticTarget();
      }
      return;
    }

    if (index !== valueRef.current) {
      valueRef.current = index;
      onChange(values[index]);
    }
  };

  const handlePointerDown = (event) => {
    if (disabled || event.pointerType !== "mouse" || event.button !== 0) return;
    const column = columnRef.current;
    if (!column) return;

    clearProgrammaticTarget();
    isDraggingRef.current = true;
    movedDuringDragRef.current = false;
    dragStartYRef.current = event.clientY;
    dragStartScrollTopRef.current = column.scrollTop;
    column.setAttribute("data-dragging", "true");
    column.setPointerCapture?.(event.pointerId);
    column.focus({ preventScroll: true });
  };

  const handlePointerMove = (event) => {
    if (!isDraggingRef.current) return;
    const column = columnRef.current;
    if (!column) return;

    const deltaY = event.clientY - dragStartYRef.current;
    if (Math.abs(deltaY) > DRAG_THRESHOLD_PX) {
      movedDuringDragRef.current = true;
    }
    column.scrollTop = dragStartScrollTopRef.current - deltaY;
  };

  const finishMouseDrag = (event) => {
    if (!isDraggingRef.current) return;
    const column = columnRef.current;
    isDraggingRef.current = false;
    if (!column) return;

    column.removeAttribute("data-dragging");
    if (column.hasPointerCapture?.(event.pointerId)) {
      column.releasePointerCapture(event.pointerId);
    }

    if (movedDuringDragRef.current) {
      const snapped = clampIndex(Math.round(column.scrollTop / ITEM_HEIGHT));
      commitValue(snapped, { smooth: true });
    }
  };

  const handleItemClick = (index) => {
    if (disabled) return;
    if (movedDuringDragRef.current) {
      movedDuringDragRef.current = false;
      return;
    }
    columnRef.current?.focus({ preventScroll: true });
    commitValue(index, { smooth: true });
  };

  const handleKeyDown = (event) => {
    if (disabled) return;

    if (event.key === "ArrowUp") {
      event.preventDefault();
      commitValue(valueRef.current - 1, { smooth: true });
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      commitValue(valueRef.current + 1, { smooth: true });
      return;
    }
    if (event.key === "PageUp") {
      event.preventDefault();
      commitValue(valueRef.current - 5, { smooth: true });
      return;
    }
    if (event.key === "PageDown") {
      event.preventDefault();
      commitValue(valueRef.current + 5, { smooth: true });
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      commitValue(0, { smooth: true });
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      commitValue(maxIndex, { smooth: true });
      return;
    }

    if (/^\d$/.test(event.key) && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      const nextBuffer = `${typeaheadBufferRef.current}${event.key}`.slice(-3);
      typeaheadBufferRef.current = nextBuffer;
      if (typeaheadTimerRef.current !== null) {
        window.clearTimeout(typeaheadTimerRef.current);
      }
      typeaheadTimerRef.current = window.setTimeout(() => {
        typeaheadBufferRef.current = "";
        typeaheadTimerRef.current = null;
      }, TYPEAHEAD_TIMEOUT_MS);

      const numeric = Number(nextBuffer);
      if (numeric <= maxIndex) {
        commitValue(numeric, { smooth: true });
      } else {
        const single = Number(event.key);
        typeaheadBufferRef.current = event.key;
        commitValue(single, { smooth: true });
      }
    }
  };

  const unitLabel = value === 1 ? unitSingular : unitPlural;

  return (
    <div
      ref={columnRef}
      role="spinbutton"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={maxIndex}
      aria-valuenow={value}
      aria-valuetext={`${value} ${unitLabel}`}
      aria-disabled={disabled || undefined}
      className={styles.column}
      onScroll={handleScroll}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishMouseDrag}
      onPointerCancel={finishMouseDrag}
      onKeyDown={handleKeyDown}
    >
      {values.map((item, index) => (
        <button
          key={item}
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          disabled={disabled}
          data-distance={Math.min(2, Math.abs(index - value))}
          className={styles.item}
          onClick={() => handleItemClick(index)}
        >
          {padTwo(item)}
        </button>
      ))}
    </div>
  );
}

export function DurationWheelPicker({
  minutes,
  seconds,
  disabled = false,
  invalid = false,
  onMinutesChange,
  onSecondsChange,
}) {
  return (
    <div
      className={styles.picker}
      data-invalid={invalid || undefined}
      data-disabled={disabled || undefined}
    >
      <div className={styles.headers} aria-hidden="true">
        <span className={styles.headerLabel}>min</span>
        <span className={styles.headerSpacer} />
        <span className={styles.headerLabel}>seg</span>
      </div>

      <div className={styles.drums}>
        <span className={styles.selectionBand} aria-hidden="true" />

        <WheelColumn
          label="Minutos"
          unitSingular="minuto"
          unitPlural="minutos"
          values={MINUTE_VALUES}
          value={minutes}
          disabled={disabled}
          onChange={onMinutesChange}
        />

        <span className={styles.colon} aria-hidden="true">
          :
        </span>

        <WheelColumn
          label="Segundos"
          unitSingular="segundo"
          unitPlural="segundos"
          values={SECOND_VALUES}
          value={seconds}
          disabled={disabled}
          onChange={onSecondsChange}
        />
      </div>
    </div>
  );
}
