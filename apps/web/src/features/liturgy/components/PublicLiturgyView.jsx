"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
import styles from "./PublicLiturgyView.module.css";

function formatServiceDate(iso) {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function PublicLiturgyView() {
  const searchParams = useSearchParams();
  const requestedScheduleId = searchParams.get("culto") || "";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState(requestedScheduleId);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [connected, setConnected] = useState(false);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError("");
    const res = await listPublicLiturgies();
    setLoading(false);

    if (!res.ok || !res.data) {
      setError(res.error || "Não foi possível carregar a liturgia.");
      return;
    }

    const list = res.data.items ?? [];
    setItems(list);
    setServerOffsetMs(computeServerOffsetMs(res.data.serverNow));

    if (requestedScheduleId) {
      const existsInList = list.some(
        (item) => item.schedule.id === requestedScheduleId
      );
      if (existsInList) {
        setSelectedId(requestedScheduleId);
      } else {
        const single = await getPublicLiturgy(requestedScheduleId);
        if (single.ok && single.data) {
          setItems([
            { schedule: single.data.schedule, liturgy: single.data.liturgy },
            ...list,
          ]);
          setSelectedId(requestedScheduleId);
          setServerOffsetMs(computeServerOffsetMs(single.data.serverNow));
          return;
        }
        setSelectedId(list[0]?.schedule?.id ?? "");
      }
    } else {
      setSelectedId((prev) =>
        prev && list.some((item) => item.schedule.id === prev)
          ? prev
          : list[0]?.schedule?.id ?? ""
      );
    }
  }, [requestedScheduleId]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!selectedId) {
      setConnected(false);
      return undefined;
    }

    const source = new EventSource(getPublicLiturgyStreamUrl(selectedId));

    const handlePayload = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.serverNow) {
          setServerOffsetMs(computeServerOffsetMs(parsed.serverNow));
        }
        if (parsed.schedule?.id && parsed.liturgy) {
          setItems((prev) => {
            const exists = prev.some(
              (item) => item.schedule.id === parsed.schedule.id
            );
            if (!exists) {
              return [
                { schedule: parsed.schedule, liturgy: parsed.liturgy },
                ...prev,
              ];
            }
            return prev.map((item) =>
              item.schedule.id === parsed.schedule.id
                ? { schedule: parsed.schedule, liturgy: parsed.liturgy }
                : item
            );
          });
        }
      } catch {
        // Ignore malformed SSE event
      }
    };

    const handleUnpublished = () => {
      setItems((prev) => prev.filter((item) => item.schedule.id !== selectedId));
      setConnected(false);
    };

    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.addEventListener("snapshot", handlePayload);
    source.addEventListener("update", handlePayload);
    source.addEventListener("unpublished", handleUnpublished);

    return () => {
      setConnected(false);
      source.close();
    };
  }, [selectedId]);

  const current = useMemo(
    () => items.find((item) => item.schedule.id === selectedId) ?? null,
    [items, selectedId]
  );

  const liturgy = current?.liturgy ?? null;
  const {
    blocks,
    activeBlock,
    activeIndex,
    remainingSeconds,
    isOvertime,
    progressPercent,
    totalPlannedSeconds,
  } = useLiturgyTimer(liturgy, serverOffsetMs);

  const status = liturgy?.timerStatus ?? "IDLE";
  const isRunning = status === "RUNNING";
  const isPaused = status === "PAUSED";
  const isFinished = status === "FINISHED";

  return (
    <div className={styles.shell}>
      <div className={styles.container}>
        <header className={styles.topBar}>
          <div className={styles.brandGroup}>
            <h1 className={styles.title}>Liturgia ao Vivo</h1>
            <p className={styles.subtitle}>
              Acompanhamento em tempo real dos blocos do culto
            </p>
          </div>
          <Link href="/" className={styles.backLink}>
            Entrar no Servus
          </Link>
        </header>

        {items.length > 1 && (
          <div className={styles.selectorRow}>
            {items.map((item) => (
              <button
                key={item.schedule.id}
                type="button"
                className={`${styles.serviceChip} ${
                  item.schedule.id === selectedId ? styles.serviceChipActive : ""
                }`}
                onClick={() => setSelectedId(item.schedule.id)}
              >
                {item.schedule.name}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className={styles.emptyCard}>Carregando liturgia...</div>
        ) : error ? (
          <div className={styles.emptyCard}>{error}</div>
        ) : !current ? (
          <div className={styles.emptyCard}>
            Nenhuma liturgia publicada no momento.
          </div>
        ) : (
          <>
            <section className={styles.heroCard}>
              <span
                className={`${styles.liveBadge} ${
                  isRunning ? styles.liveBadgeActive : ""
                }`}
              >
                {isRunning
                  ? "AO VIVO"
                  : isPaused
                    ? "PAUSADO"
                    : isFinished
                      ? "ENCERRADO"
                      : "AGUARDANDO INÍCIO"}
                {connected ? " · Tempo real" : ""}
              </span>

              <div className={styles.blockSub}>
                {current.schedule.name} ·{" "}
                {formatServiceDate(current.schedule.scheduleAt)}
              </div>

              <h2 className={styles.blockHeading}>
                {activeBlock
                  ? activeBlock.title
                  : isFinished
                    ? "Culto encerrado"
                    : blocks[0]
                      ? `Próximo: ${blocks[0].title}`
                      : "Sem blocos"}
              </h2>

              {activeBlock && (activeBlock.responsible || activeBlock.notes) && (
                <p className={styles.blockSub}>
                  {[activeBlock.responsible, activeBlock.notes]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}

              <div
                className={`${styles.timerClock} ${
                  isOvertime ? styles.timerOvertime : ""
                }`}
              >
                {activeBlock
                  ? formatCountdown(remainingSeconds)
                  : blocks[0]
                    ? formatDuration(blocks[0].durationSeconds)
                    : "00:00"}
              </div>

              {activeBlock && (
                <div className={styles.progressTrack}>
                  <div
                    className={`${styles.progressFill} ${
                      isOvertime ? styles.progressFillOvertime : ""
                    }`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              )}
            </section>

            <section className={styles.listCard}>
              <h3 className={styles.listTitle}>
                Ordem do culto · Total {formatDuration(totalPlannedSeconds)}
              </h3>
              {blocks.map((block, index) => {
                const isActive = block.id === liturgy?.activeBlockId;
                const isDone =
                  isFinished || (activeIndex >= 0 && index < activeIndex);
                return (
                  <div
                    key={block.id}
                    className={`${styles.row} ${
                      isActive ? styles.rowActive : ""
                    } ${isDone ? styles.rowDone : ""}`}
                  >
                    <div className={styles.rowLeft}>
                      <span className={styles.rowNum}>{index + 1}</span>
                      <div>
                        <div className={styles.rowTitle}>{block.title}</div>
                        {(block.responsible || block.notes) && (
                          <div className={styles.rowMeta}>
                            {[block.responsible, block.notes]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className={styles.rowDuration}>
                      {formatDuration(block.durationSeconds)}
                    </span>
                  </div>
                );
              })}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
