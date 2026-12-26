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
    const timeout = window.setTimeout(
      () => setPrevArmed(false),
      PREV_ARMED_MS,
    );
    return () => window.clearTimeout(timeout);
  }, [isPrevArmed]);

  const disarmAnd = (handler) => () => {
    setPrevArmed(false);
    handler?.();
  };

  const handlePreviousClick = () => {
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

    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleCancel);
    window.addEventListener("blur", handleCancel);
    session.detach = () => {
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleCancel);
      window.removeEventListener("blur", handleCancel);
    };

    holdRef.current = session;
    scheduleStep(INITIAL_HOLD_DELAY_MS);
  };

  const handleAdjustKeyboardClick = (direction, event) => {
    if (event.detail !== 0 || disabled || !hasActive) return;
    setPrevArmed(false);
    onAdjustCommit?.(direction * 60);
  };

  return (
    <div className={styles.padArea}>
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
        disabled={disabled}
        onClick={onToggleFocus}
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
          disabled={disabled || !canToggleAutoAdvance}
          onClick={disarmAnd(onToggleAutoAdvance)}
        >
          <SkipForwardIcon />
          <span>Auto Avanço</span>
        </button>

        <button
          type="button"
          className={styles.sideButton}
          aria-label="Zerar o tempo do bloco atual"
          title="Zerar o tempo do bloco"
          disabled={disabled || !hasActive}
          onClick={disarmAnd(onRestartBlock)}
        >
          <RefreshCwIcon />
          <span>Zerar</span>
        </button>
      </div>

      <div className={styles.pad} role="group" aria-label="Controle do timer">
        <button
          type="button"
          className={styles.padWedge}
          data-position="top"
          data-holding={holdState?.direction === 1 || undefined}
          aria-label="Adicionar 1 minuto ao bloco"
          disabled={disabled || !hasActive}
          onPointerDown={(event) => startAdjustHold(1, event)}
          onClick={(event) => handleAdjustKeyboardClick(1, event)}
          onContextMenu={(event) => event.preventDefault()}
        >
          <span className={styles.padWedgeContent}>
            <strong>
              {holdState?.direction === 1 ? `+${holdState.minutes}` : "+1"}
            </strong>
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
          disabled={disabled}
          onClick={disarmAnd(onNext)}
        >
          <span className={styles.padWedgeContent}>
            {isLastBlock ? <SquareIcon /> : <ChevronRightIcon />}
          </span>
        </button>
        <button
          type="button"
          className={styles.padWedge}
          data-position="bottom"
          data-holding={holdState?.direction === -1 || undefined}
          aria-label="Tirar 1 minuto do bloco"
          disabled={disabled || !hasActive}
          onPointerDown={(event) => startAdjustHold(-1, event)}
          onClick={(event) => handleAdjustKeyboardClick(-1, event)}
          onContextMenu={(event) => event.preventDefault()}
        >
          <span className={styles.padWedgeContent}>
            <strong>
              {holdState?.direction === -1 ? `−${holdState.minutes}` : "−1"}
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
          disabled={disabled || !hasPrevious}
          onClick={handlePreviousClick}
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
          disabled={disabled}
          onClick={disarmAnd(onPlayPause)}
        >
          {isRunning ? <PauseIcon /> : <PlayIcon />}
        </button>
      </div>
    </div>
  );
}
