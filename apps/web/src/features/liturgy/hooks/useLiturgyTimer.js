"use client";

import { useEffect, useMemo, useState } from "react";

export function formatDuration(totalSeconds) {
  const safe = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatCountdown(remainingSeconds) {
  const safe = Math.round(Number(remainingSeconds) || 0);
  const isOvertime = safe < 0;
  const abs = Math.abs(safe);
  const hours = Math.floor(abs / 3600);
  const minutes = Math.floor((abs % 3600) / 60);
  const seconds = abs % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  const formatted = hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
  return isOvertime ? `-${formatted}` : formatted;
}

export function computeServerOffsetMs(serverNow) {
  if (!serverNow) return 0;
  const parsed = Date.parse(serverNow);
  if (Number.isNaN(parsed)) return 0;
  return parsed - Date.now();
}

const WARNING_SECONDS = 60;

export function formatClock(ms) {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(ms));
}

export function useLiturgyTimer(liturgy, serverOffsetMs = 0) {
  const [tick, setTick] = useState(() => Date.now());
  const isRunning = liturgy?.timerStatus === "RUNNING";

  useEffect(() => {
    const interval = window.setInterval(
      () => setTick(Date.now()),
      isRunning ? 250 : 1000,
    );
    return () => window.clearInterval(interval);
  }, [isRunning]);

  return useMemo(() => {
    const blocks = Array.isArray(liturgy?.blocks) ? liturgy.blocks : [];
    const totalPlannedSeconds = blocks.reduce(
      (sum, block) => sum + (Number(block.durationSeconds) || 0),
      0,
    );
    const serverNowMs = tick + serverOffsetMs;

    const activeIndex = liturgy?.activeBlockId
      ? blocks.findIndex((b) => b.id === liturgy.activeBlockId)
      : -1;
    const activeBlock = activeIndex >= 0 ? blocks[activeIndex] : null;
    const nextBlock =
      activeIndex >= 0
        ? (blocks[activeIndex + 1] ?? null)
        : liturgy?.timerStatus === "FINISHED"
          ? null
          : (blocks[0] ?? null);

    const baseElapsedSeconds = Number(liturgy?.blockElapsedSeconds) || 0;
    const startedMs =
      isRunning && liturgy?.blockStartedAt
        ? Date.parse(liturgy.blockStartedAt)
        : Number.NaN;
    const hasValidStart = !Number.isNaN(startedMs);

    let elapsedSeconds = baseElapsedSeconds;
    if (hasValidStart) {
      elapsedSeconds += Math.max(
        0,
        Math.floor((serverNowMs - startedMs) / 1000),
      );
    }

    const activeDuration = activeBlock
      ? Number(activeBlock.durationSeconds) || 0
      : 0;
    const remainingSeconds = activeBlock ? activeDuration - elapsedSeconds : 0;
    const subsequentSeconds =
      activeIndex >= 0
        ? blocks
            .slice(activeIndex + 1)
            .reduce(
              (sum, block) => sum + (Number(block.durationSeconds) || 0),
              0,
            )
        : totalPlannedSeconds;

    let projectedEndMs = null;
    if (blocks.length > 0) {
      const activeEndMs = activeBlock
        ? hasValidStart
          ? Math.max(
              serverNowMs,
              startedMs + (activeDuration - baseElapsedSeconds) * 1000,
            )
          : serverNowMs + Math.max(0, remainingSeconds) * 1000
        : serverNowMs;
      projectedEndMs = activeEndMs + subsequentSeconds * 1000;
    }

    const isOvertime = Boolean(activeBlock) && remainingSeconds < 0;
    const isWarning =
      Boolean(activeBlock) &&
      !isOvertime &&
      remainingSeconds <= WARNING_SECONDS;
    const progressPercent =
      activeBlock && activeDuration > 0
        ? Math.min(100, Math.max(0, (elapsedSeconds / activeDuration) * 100))
        : 0;

    return {
      blocks,
      activeBlock,
      activeIndex,
      nextBlock,
      elapsedSeconds,
      remainingSeconds,
      isOvertime,
      isWarning,
      progressPercent,
      totalPlannedSeconds,
      projectedEndMs,
      serverNowMs,
    };
  }, [liturgy, isRunning, tick, serverOffsetMs]);
}
