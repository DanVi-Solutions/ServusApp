"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  computeServerOffsetMs,
  formatCountdown,
  formatDuration,
  useLiturgyTimer,
} from "../hooks/useLiturgyTimer";
import {
  getPublicLiturgy,
  getPublicLiturgyStreamUrl,
  listPublicLiturgies,
} from "../services/liturgyService";
import styles from "./StageLiturgyView.module.css";

function formatClockTime(timestampMs) {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(timestampMs));
  } catch {
    return "--:--:--";
  }
}

export function StageLiturgyView() {
  const searchParams = useSearchParams();
  const requestedScheduleId = searchParams.get("culto") || "";

  const [scheduleId, setScheduleId] = useState(requestedScheduleId);
  const [liturgy, setLiturgy] = useState(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(null);

  useEffect(() => {
    const immediate = window.setTimeout(() => {
      setNowMs(Date.now());
    }, 0);
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => {
      window.clearTimeout(immediate);
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchInitial() {
      if (requestedScheduleId) {
        const res = await getPublicLiturgy(requestedScheduleId);
        if (!active) return;
        if (res.ok && res.data) {
          setScheduleId(res.data.schedule.id);
          setLiturgy(res.data.liturgy);
          setServerOffsetMs(computeServerOffsetMs(res.data.serverNow));
          return;
        }
      }

      const listRes = await listPublicLiturgies();
      if (!active || !listRes.ok || !listRes.data) return;

      setServerOffsetMs(computeServerOffsetMs(listRes.data.serverNow));
      const items = listRes.data.items ?? [];
      if (items.length === 0) {
        setScheduleId("");
        setLiturgy(null);
        return;
      }

      const running = items.find(
        (item) => item.liturgy?.timerStatus === "RUNNING"
      );
      const chosen = running ?? items[0];
      setScheduleId(chosen.schedule.id);
      setLiturgy(chosen.liturgy);
    }

    fetchInitial();

    return () => {
      active = false;
    };
  }, [requestedScheduleId]);

  useEffect(() => {
    if (!scheduleId) return undefined;

    const source = new EventSource(getPublicLiturgyStreamUrl(scheduleId));

    const handlePayload = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.serverNow) {
          setServerOffsetMs(computeServerOffsetMs(parsed.serverNow));
        }
        if (parsed.liturgy) {
          setLiturgy(parsed.liturgy);
        }
      } catch {
        // Ignore malformed SSE event
      }
    };

    const handleUnpublished = () => {
      setLiturgy(null);
    };

    source.addEventListener("snapshot", handlePayload);
    source.addEventListener("update", handlePayload);
    source.addEventListener("unpublished", handleUnpublished);

    return () => {
      source.close();
    };
  }, [scheduleId]);

  const toggleFullscreen = useCallback(() => {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "f" || event.key === "F") {
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleFullscreen]);

  const { blocks, activeBlock, remainingSeconds, isOvertime } = useLiturgyTimer(
    liturgy,
    serverOffsetMs
  );

  const status = liturgy?.timerStatus ?? "IDLE";
  const isPaused = status === "PAUSED";
  const isFinished = status === "FINISHED";
  const isWarning =
    Boolean(activeBlock) && !isOvertime && remainingSeconds <= 60;

  const blockLabel = activeBlock
    ? activeBlock.title
    : isFinished
      ? "Culto encerrado"
      : blocks[0]
        ? blocks[0].title
        : "Aguardando início";

  const timerText = activeBlock
    ? formatCountdown(remainingSeconds)
    : blocks[0]
      ? formatDuration(blocks[0].durationSeconds)
      : "00:00";

  const clockText =
    nowMs !== null ? formatClockTime(nowMs + serverOffsetMs) : "--:--:--";

  return (
    <main
      className={styles.stage}
      onDoubleClick={toggleFullscreen}
      title="Clique duas vezes ou pressione F para tela cheia"
    >
      <h1 className={styles.blockName}>{blockLabel}</h1>

      <div
        className={`${styles.timer} ${
          isOvertime
            ? styles.timerOvertime
            : isWarning
              ? styles.timerWarning
              : ""
        } ${isPaused ? styles.timerPaused : ""}`}
      >
        {timerText}
      </div>

      <time className={styles.clock}>{clockText}</time>
    </main>
  );
}
