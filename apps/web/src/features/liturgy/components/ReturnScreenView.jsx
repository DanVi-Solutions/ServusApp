"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { openEventStream } from "@/lib/eventStream";
import {
  computeServerOffsetMs,
  formatClock,
  formatCountdown,
  formatDuration,
  useLiturgyTimer,
} from "../hooks/useLiturgyTimer";
import { getReturnScreenStreamUrl } from "../services/liturgyService";
import { describeStart, formatTimeOfDay } from "../utils/programFormat";
import styles from "./ReturnScreenView.module.css";

const CURSOR_IDLE_MS = 3000;

const subscribeNoop = () => () => {};
const useIsClient = () =>
  useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

function useScreenWakeLock() {
  useEffect(() => {
    let lock = null;
    let released = false;
    const request = async () => {
      try {
        lock = await navigator.wakeLock?.request("screen");
      } catch {
        lock = null;
      }
    };
    const handleVisibility = () => {
      if (!released && document.visibilityState === "visible") request();
    };
    request();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      released = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      lock?.release?.().catch(() => {});
    };
  }, []);
}

export function ReturnScreenView({ token }) {
  const isClient = useIsClient();
  const [feed, setFeed] = useState(null);
  const [phase, setPhase] = useState("loading");
  const [connection, setConnection] = useState("connecting");
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [cursorHidden, setCursorHidden] = useState(false);
  const cursorTimerRef = useRef(null);

  useScreenWakeLock();

  useEffect(() => {
    return openEventStream(getReturnScreenStreamUrl(token), {
      onStatusChange: setConnection,
      onEvent: (event, data) => {
        if ((event === "snapshot" || event === "update") && data) {
          setFeed(data);
          setServerOffsetMs(computeServerOffsetMs(data.serverNow));
          setPhase("ready");
        } else if (
          event === "removed" ||
          (event === "http-error" && data?.status === 404)
        ) {
          setFeed(null);
          setPhase("missing");
        }
      },
    });
  }, [token]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "f" || event.key === "F") toggleFullscreen();
    };
    const handlePointerMove = () => {
      setCursorHidden(false);
      window.clearTimeout(cursorTimerRef.current);
      cursorTimerRef.current = window.setTimeout(
        () => setCursorHidden(true),
        CURSOR_IDLE_MS,
      );
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointermove", handlePointerMove);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.clearTimeout(cursorTimerRef.current);
    };
  }, [toggleFullscreen]);

  const timer = useLiturgyTimer(feed?.program ?? null, serverOffsetMs);
  const clock = isClient ? formatClock(timer.serverNowMs) : "";

  const releaseAtMs = feed?.program?.screenReleaseAt
    ? Date.parse(feed.program.screenReleaseAt)
    : null;
  const program =
    releaseAtMs && timer.serverNowMs >= releaseAtMs
      ? null
      : (feed?.program ?? null);
  const screenName = feed?.screen?.name ?? "Tela de retorno";
  const isOffline = phase === "ready" && connection !== "open";

  let content;
  if (phase === "missing") {
    content = (
      <IdleState
        title="Tela de retorno não encontrada"
        subtitle="Confira o link da tela de retorno."
        clock={clock}
      />
    );
  } else if (phase === "loading") {
    content = <IdleState title="Conectando..." clock={clock} />;
  } else if (!program) {
    content = (
      <IdleState
        title={screenName}
        subtitle="Aguardando programação"
        clock={clock}
        upcoming={feed?.nextReservation ?? null}
      />
    );
  } else if (program.status === "RESERVED" && !program.finishedAt) {
    const firstBlock = program.blocks[0];
    content = (
      <IdleState
        title={program.name}
        subtitle={`Início às ${formatTimeOfDay(program.startsAt)}${firstBlock ? ` · Primeiro bloco: ${firstBlock.title}` : ""}`}
        clock={clock}
      />
    );
  } else if (program.status !== "LIVE") {
    content = (
      <IdleState
        title={program.name}
        subtitle="Programação encerrada"
        clock={clock}
      />
    );
  } else {
    content = <LiveState program={program} timer={timer} clock={clock} />;
  }

  return (
    <main
      className={styles.screen}
      data-cursor-hidden={cursorHidden || undefined}
      onDoubleClick={toggleFullscreen}
      title="Clique duas vezes ou pressione F para tela cheia"
    >
      {program?.notice && (
        <div key={program.notice.sentAt} className={styles.notice} role="alert">
          {program.notice.text}
        </div>
      )}
      {content}
      {isOffline && (
        <p className={styles.offline} role="status">
          <span className={styles.offlineDot} aria-hidden="true" />
          Sem conexão · o tempo continua contando
        </p>
      )}
    </main>
  );
}

function describeUpcoming(reservation) {
  const from = describeStart(reservation.from);
  const startTime = formatTimeOfDay(reservation.startsAt);
  const startNote = startTime === from.time ? "" : ` · início às ${startTime}`;
  return `${from.display.fullDateLabel} · a partir das ${from.time}${startNote}`;
}

function IdleState({ title, subtitle, clock, upcoming = null }) {
  return (
    <section className={styles.idle}>
      <h1 className={styles.idleTitle}>{title}</h1>
      <p className={styles.idleClock}>{clock}</p>
      {subtitle && <p className={styles.idleSubtitle}>{subtitle}</p>}
      {upcoming && (
        <div className={styles.upcoming}>
          <span className={styles.upcomingLabel}>Próxima reserva</span>
          <span className={styles.upcomingName}>{upcoming.name}</span>
          <span className={styles.upcomingWhen}>
            {describeUpcoming(upcoming)}
          </span>
        </div>
      )}
    </section>
  );
}

function LiveState({ program, timer, clock }) {
  const {
    activeBlock,
    nextBlock,
    remainingSeconds,
    isOvertime,
    isWarning,
    progressPercent,
  } = timer;
  const focusClock = program.displayFocus === "CLOCK";
  const isPaused = program.timerStatus === "PAUSED";
  const countdown = activeBlock
    ? formatCountdown(Math.max(0, remainingSeconds))
    : "--:--";
  const tone = isOvertime ? "overtime" : isWarning ? "warning" : "normal";

  return (
    <section
      className={styles.live}
      data-tone={tone}
      data-paused={isPaused || undefined}
    >
      <h1 className={styles.blockTitle}>
        {activeBlock?.title ?? program.name}
        {isPaused && <span className={styles.pausedTag}>Pausado</span>}
      </h1>

      <p className={styles.main}>{focusClock ? clock : countdown}</p>

      <div className={styles.progress} aria-hidden="true">
        <span
          className={styles.progressFill}
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <footer className={styles.footer}>
        <p className={styles.next}>
          {nextBlock ? (
            <>
              <span className={styles.nextLabel}>A seguir</span>
              {nextBlock.title}
              <span className={styles.nextDuration}>
                {formatDuration(nextBlock.durationSeconds)}
              </span>
            </>
          ) : (
            <span className={styles.nextLabel}>Último bloco</span>
          )}
        </p>
        <p className={styles.secondary}>{focusClock ? countdown : clock}</p>
      </footer>
    </section>
  );
}
