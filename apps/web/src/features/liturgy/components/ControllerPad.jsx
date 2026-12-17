"use client";

import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  PauseIcon,
  PlayIcon,
  RefreshCwIcon,
  SquareIcon,
} from "@/components/ui/icons";
import styles from "./ProgramView.module.css";

export function ControllerPad({
  isRunning,
  focus,
  disabled,
  hasPrevious,
  hasActive,
  isLastBlock,
  onToggleFocus,
  onRestartBlock,
  onPlayPause,
  onPrevious,
  onNext,
  onAddMinute,
  onRemoveMinute,
}) {
  const showsClock = focus === "CLOCK";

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

      <button
        type="button"
        className={`${styles.sideButton} ${styles.sideButtonEnd}`}
        aria-label="Zerar o tempo do bloco atual"
        title="Zerar o tempo do bloco"
        disabled={disabled || !hasActive}
        onClick={onRestartBlock}
      >
        <RefreshCwIcon />
        <span>Zerar</span>
      </button>

      <div className={styles.pad} role="group" aria-label="Controle do timer">
        <button
          type="button"
          className={styles.padWedge}
          data-position="top"
          aria-label="Adicionar 1 minuto ao bloco"
          disabled={disabled || !hasActive}
          onClick={onAddMinute}
        >
          <span className={styles.padWedgeContent}>
            <strong>+1</strong>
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
          onClick={onNext}
        >
          <span className={styles.padWedgeContent}>
            {isLastBlock ? <SquareIcon /> : <ChevronRightIcon />}
          </span>
        </button>
        <button
          type="button"
          className={styles.padWedge}
          data-position="bottom"
          aria-label="Tirar 1 minuto do bloco"
          disabled={disabled || !hasActive}
          onClick={onRemoveMinute}
        >
          <span className={styles.padWedgeContent}>
            <strong>−1</strong>
            <small>min</small>
          </span>
        </button>
        <button
          type="button"
          className={styles.padWedge}
          data-position="left"
          aria-label="Voltar ao bloco anterior"
          disabled={disabled || !hasPrevious}
          onClick={onPrevious}
        >
          <span className={styles.padWedgeContent}>
            <ChevronLeftIcon />
          </span>
        </button>
        <span className={styles.padDividers} aria-hidden="true" />
        <button
          type="button"
          className={styles.padCenter}
          data-running={isRunning || undefined}
          aria-label={isRunning ? "Pausar" : "Retomar"}
          disabled={disabled}
          onClick={onPlayPause}
        >
          {isRunning ? <PauseIcon /> : <PlayIcon />}
        </button>
      </div>
    </div>
  );
}
