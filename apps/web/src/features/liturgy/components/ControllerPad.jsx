"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  PauseIcon,
  PlayIcon,
  RefreshCwIcon,
  SkipForwardIcon,
  SquareIcon,
} from "@/components/ui/icons";
import { useTactilePress } from "../hooks/useTactilePress";
import styles from "./ProgramView.module.css";

const PREV_ARMED_MS = 3000;
const INITIAL_HOLD_DELAY_MS = 380;
const BASE_REPEAT_MS = 360;
const MIN_REPEAT_MS = 80;
const REPEAT_ACCEL_FACTOR = 0.82;
const MAX_ADJUST_MINUTES = 60;

function describeAutoAdvance({ isOn, isLastBlock, isTimeOver }) {
  if (isOn) return "Ligado: avança sozinho quando o timer chegar a zero";
  if (isLastBlock) return "Indisponível no último bloco";
  if (isTimeOver) return "O tempo deste bloco já acabou";
  return "Avançar sozinho quando o timer chegar a zero";
}

export function ControllerPad({
  isRunning,
  focus,
  disabled,
  hasPrevious,
  hasActive,
  isLastBlock,
  isTimeOver,
  isAutoAdvanceOn,
  onToggleFocus,
  onToggleAutoAdvance,
  onRestartBlock,
  onPlayPause,
  onPrevious,
  onNext,
  onAdjustPreview,
  onAdjustCommit,
}) {
  const [prevArmed, setPrevArmed] = useState(false);
  const [holdState, setHoldState] = useState(null);
  const holdRef = useRef(null);
  const { pressedKey, startPress, pulsePress, pressProps } = useTactilePress();
  const isPrevArmed = prevArmed && hasPrevious && !disabled;
  const showsClock = focus === "CLOCK";
  const canToggleAutoAdvance =
    isAutoAdvanceOn || (hasActive && !isLastBlock && !isTimeOver);

  const stopHoldSession = useCallback(() => {
    const session = holdRef.current;
    if (!session) return null;
    holdRef.current = null;
    window.clearTimeout(session.timerId);
    session.detach();
    setHoldState(null);
    return session;
  }, []);

  useEffect(() => stopHoldSession, [stopHoldSession]);

  useEffect(() => {
    if (!isPrevArmed) return undefined;
    const timeout = window.setTimeout(() => setPrevArmed(false), PREV_ARMED_MS);
    return () => window.clearTimeout(timeout);
  }, [isPrevArmed]);

  const disarmAnd = (handler) => () => {
    if (disabled) return;
    setPrevArmed(false);
    handler?.();
  };

  const handlePreviousClick = () => {
    if (disabled || !hasPrevious) return;
    if (!isPrevArmed) {
      setPrevArmed(true);
      return;
    }
    setPrevArmed(false);
    onPrevious?.();
  };

  const startAdjustHold = (direction, event) => {
    if (disabled || !hasActive) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    setPrevArmed(false);
    stopHoldSession();
    setHoldState({ direction, minutes: 0 });

    const session = {
      direction,
      minutes: 0,
      startedHold: false,
      timerId: null,
      detach: () => {},
    };

    const scheduleStep = (delayMs) => {
      session.timerId = window.setTimeout(() => {
        if (holdRef.current !== session) return;
        if (!session.startedHold) {
          session.startedHold = true;
          navigator.vibrate?.(10);
        }
        if (session.minutes < MAX_ADJUST_MINUTES) {
          session.minutes += 1;
          onAdjustPreview?.(session.direction * session.minutes * 60);
          setHoldState({
            direction: session.direction,
            minutes: session.minutes,
          });
        }
        const nextDelay = Math.max(
          MIN_REPEAT_MS,
          Math.round(
            BASE_REPEAT_MS * Math.pow(REPEAT_ACCEL_FACTOR, session.minutes),
          ),
        );
        scheduleStep(nextDelay);
      }, delayMs);
    };

    const finish = (commitSingleTap) => {
      const finished = stopHoldSession();
      if (!finished) return;
      if (finished.startedHold) {
        if (finished.minutes > 0) {
          onAdjustCommit?.(finished.direction * finished.minutes * 60);
        } else {
          onAdjustPreview?.(0);
        }
      } else if (commitSingleTap) {
        onAdjustCommit?.(finished.direction * 60);
      } else {
        onAdjustPreview?.(0);
      }
    };

    const handleUp = () => finish(true);
    const handleCancel = () => finish(false);

    window.addEventListener("pointerup", handleUp, true);
    window.addEventListener("touchend", handleUp, true);
    window.addEventListener("mouseup", handleUp, true);
    window.addEventListener("pointercancel", handleCancel, true);
    window.addEventListener("touchcancel", handleCancel, true);
    window.addEventListener("blur", handleCancel);
    document.addEventListener("visibilitychange", handleCancel);
    session.detach = () => {
      window.removeEventListener("pointerup", handleUp, true);
      window.removeEventListener("touchend", handleUp, true);
      window.removeEventListener("mouseup", handleUp, true);
      window.removeEventListener("pointercancel", handleCancel, true);
      window.removeEventListener("touchcancel", handleCancel, true);
      window.removeEventListener("blur", handleCancel);
      document.removeEventListener("visibilitychange", handleCancel);
    };

    holdRef.current = session;
    scheduleStep(INITIAL_HOLD_DELAY_MS);
  };

  const handleAdjustKeyboardClick = (direction, event) => {
    if (event.detail !== 0 || disabled || !hasActive) return;
    setPrevArmed(false);
    onAdjustCommit?.(direction * 60);
  };

  const isTopHeld = holdState?.direction === 1;
  const isBottomHeld = holdState?.direction === -1;
  const isTopRepeating = isTopHeld && holdState.minutes > 0;
  const isBottomRepeating = isBottomHeld && holdState.minutes > 0;
  const tiltPosition = isTopHeld
    ? "top"
    : isBottomHeld
      ? "bottom"
      : pressedKey === "top" ||
          pressedKey === "bottom" ||
          pressedKey === "left" ||
          pressedKey === "right"
        ? pressedKey
        : null;

  return (
    <div className={styles.padArea} aria-busy={disabled || undefined}>
      <button
        type="button"
        className={`${styles.sideButton} ${styles.sideButtonStart}`}
        aria-pressed={showsClock}
        aria-label={
          showsClock
            ? "Destacar o timer nas telas"
            : "Destacar o relógio nas telas"
        }
        title={showsClock ? "Destacar o timer" : "Destacar o relógio"}
        {...pressProps("focus", {
          disabled,
          onClick: () => {
            if (!disabled) onToggleFocus?.();
          },
        })}
      >
        <ClockIcon />
        <span>{showsClock ? "Relógio" : "Timer"}</span>
      </button>

      <div className={styles.sideStack}>
        <button
          type="button"
          className={`${styles.sideButton} ${styles.autoAdvanceButton}`}
          aria-pressed={isAutoAdvanceOn}
          title={describeAutoAdvance({
            isOn: isAutoAdvanceOn,
            isLastBlock,
            isTimeOver,
          })}
          disabled={!canToggleAutoAdvance}
          {...pressProps("autoAdvance", {
            disabled: disabled || !canToggleAutoAdvance,
            onClick: disarmAnd(onToggleAutoAdvance),
          })}
        >
          <SkipForwardIcon />
          <span>Auto Avanço</span>
        </button>

        <button
          type="button"
          className={styles.sideButton}
          aria-label="Zerar o tempo do bloco atual"
          title="Zerar o tempo do bloco"
          disabled={!hasActive}
          {...pressProps("restart", {
            disabled: disabled || !hasActive,
            onClick: disarmAnd(onRestartBlock),
          })}
        >
          <RefreshCwIcon />
          <span>Zerar</span>
        </button>
      </div>

      <div
        className={styles.pad}
        role="group"
        aria-label="Controle do timer"
        data-tilt={tiltPosition || undefined}
      >
        <button
          type="button"
          className={styles.padWedge}
          data-position="top"
          data-holding={isTopRepeating || undefined}
          aria-label="Adicionar 1 minuto ao bloco"
          disabled={!hasActive}
          onContextMenu={(event) => event.preventDefault()}
          data-pressed={pressedKey === "top" || isTopHeld || undefined}
          onPointerDown={(event) => {
            if (!disabled && hasActive) startPress("top", event);
            startAdjustHold(1, event);
          }}
          onClick={(event) => {
            if (!disabled && hasActive && event.detail === 0) pulsePress("top");
            handleAdjustKeyboardClick(1, event);
          }}
        >
          <span className={styles.padWedgeContent}>
            <strong>{isTopRepeating ? `+${holdState.minutes}` : "+1"}</strong>
            <small>min</small>
          </span>
        </button>
        <button
          type="button"
          className={styles.padWedge}
          data-position="right"
          data-finish={isLastBlock || undefined}
          aria-label={
            isLastBlock
              ? "Encerrar a programação"
              : "Avançar para o próximo bloco"
          }
          {...pressProps("right", { disabled, onClick: disarmAnd(onNext) })}
        >
          <span className={styles.padWedgeContent}>
            {isLastBlock ? <SquareIcon /> : <ChevronRightIcon />}
          </span>
        </button>
        <button
          type="button"
          className={styles.padWedge}
          data-position="bottom"
          data-holding={isBottomRepeating || undefined}
          aria-label="Tirar 1 minuto do bloco"
          disabled={!hasActive}
          onContextMenu={(event) => event.preventDefault()}
          data-pressed={pressedKey === "bottom" || isBottomHeld || undefined}
          onPointerDown={(event) => {
            if (!disabled && hasActive) startPress("bottom", event);
            startAdjustHold(-1, event);
          }}
          onClick={(event) => {
            if (!disabled && hasActive && event.detail === 0) {
              pulsePress("bottom");
            }
            handleAdjustKeyboardClick(-1, event);
          }}
        >
          <span className={styles.padWedgeContent}>
            <strong>
              {isBottomRepeating ? `−${holdState.minutes}` : "−1"}
            </strong>
            <small>min</small>
          </span>
        </button>
        <button
          type="button"
          className={styles.padWedge}
          data-position="left"
          data-armed={isPrevArmed || undefined}
          aria-pressed={isPrevArmed}
          aria-label={
            isPrevArmed
              ? "Toque novamente para confirmar a volta ao bloco anterior"
              : "Voltar ao bloco anterior"
          }
          disabled={!hasPrevious}
          {...pressProps("left", {
            disabled: disabled || !hasPrevious,
            onClick: handlePreviousClick,
          })}
        >
          <span className={styles.padWedgeContent}>
            <ChevronLeftIcon />
            {isPrevArmed && (
              <small className={styles.padArmedHint}>Voltar?</small>
            )}
          </span>
        </button>
        <span className={styles.padDividers} aria-hidden="true" />
        <button
          type="button"
          className={styles.padCenter}
          data-running={isRunning || undefined}
          aria-label={isRunning ? "Pausar" : "Retomar"}
          {...pressProps("center", {
            disabled,
            onClick: disarmAnd(onPlayPause),
          })}
        >
          {isRunning ? <PauseIcon /> : <PlayIcon />}
        </button>
      </div>
    </div>
  );
}
