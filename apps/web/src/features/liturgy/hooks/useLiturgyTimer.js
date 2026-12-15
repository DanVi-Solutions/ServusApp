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

export function useLiturgyTimer(liturgy, serverOffsetMs = 0) {
  const [tick, setTick] = useState(null);
  const isRunning = liturgy?.timerStatus === "RUNNING";

  useEffect(() => {
    if (!isRunning) return undefined;
    const immediate = window.setTimeout(() => {
      setTick(Date.now());
    }, 0);
    const interval = window.setInterval(() => {
      setTick(Date.now());
    }, 250);
    return () => {
      window.clearTimeout(immediate);
      window.clearInterval(interval);
    };
  }, [isRunning]);

  return useMemo(() => {
    const blocks = Array.isArray(liturgy?.blocks) ? liturgy.blocks : [];
    const totalPlannedSeconds = blocks.reduce(
      (sum, block) => sum + (Number(block.durationSeconds) || 0),
      0
    );

    const activeIndex = liturgy?.activeBlockId
      ? blocks.findIndex((b) => b.id === liturgy.activeBlockId)
      : -1;
    const activeBlock = activeIndex >= 0 ? blocks[activeIndex] : null;

    let elapsedSeconds = Number(liturgy?.blockElapsedSeconds) || 0;
    if (isRunning && liturgy?.blockStartedAt && tick !== null) {
      const startedMs = Date.parse(liturgy.blockStartedAt);
      if (!Number.isNaN(startedMs)) {
        const estimatedServerNowMs = tick + serverOffsetMs;
        const deltaSeconds = Math.max(
          0,
          Math.floor((estimatedServerNowMs - startedMs) / 1000)
        );
        elapsedSeconds += deltaSeconds;
      }
    }

    const activeDuration = activeBlock
      ? Number(activeBlock.durationSeconds) || 0
      : 0;
    const remainingSeconds = activeBlock ? activeDuration - elapsedSeconds : 0;
    const isOvertime = Boolean(activeBlock) && remainingSeconds < 0;
    const progressPercent =
      activeBlock && activeDuration > 0
        ? Math.min(100, Math.max(0, (elapsedSeconds / activeDuration) * 100))
        : 0;

    return {
      blocks,
      activeBlock,
      activeIndex,
      elapsedSeconds,
      remainingSeconds,
      isOvertime,
      progressPercent,
      totalPlannedSeconds,
    };
  }, [liturgy, isRunning, tick, serverOffsetMs]);
}
