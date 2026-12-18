"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { RibbonBackdrop } from "@/components/ribbons/RibbonBackdrop";
import { openEventStream } from "@/lib/eventStream";
import {
  computeServerOffsetMs,
  formatClock,
  formatCountdown,
  useLiturgyTimer,
} from "../hooks/useLiturgyTimer";
import { getReturnScreenStreamUrl } from "../services/liturgyService";
import { describePeriod, formatTimeOfDay } from "../utils/programFormat";
import styles from "./ReturnScreenView.module.css";

const CURSOR_IDLE_MS = 3000;
const IDLE_SWAP_INTERVAL_MS = 7000;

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
  const isLive = Boolean(program) && program.status === "LIVE";
  const notice = program?.notice ?? null;
  const hasNotice = Boolean(notice);
  const [displayedNotice, setDisplayedNotice] = useState(notice?.text ?? "");
  if (notice?.text && notice.text !== displayedNotice) {
    setDisplayedNotice(notice.text);
  }
  const isOvertimeOrZero =
    isLive && Boolean(timer.activeBlock) && timer.remainingSeconds <= 0;
  const liveTone = isOvertimeOrZero
    ? "overtime"
    : isLive && timer.isWarning
      ? "warning"
      : "normal";

  const upcomingReservation =
    phase !== "ready" || isLive
      ? null
      : program && program.status === "RESERVED" && !program.finishedAt
        ? {
            name: program.name,
            startsAt: program.startsAt,
            endsAt: program.endsAt,
            from: null,
            isImminent: true,
          }
        : feed?.nextReservation
          ? {
              ...feed.nextReservation,
              isImminent: false,
            }
          : null;

  const idleTitle =
    phase === "missing"
      ? "Tela de retorno não encontrada"
      : phase === "loading"
        ? "Conectando..."
        : screenName;
  const idleSubtitle =
    phase === "missing" ? "Confira o link da tela de retorno." : "";

  return (
    <main
      className={styles.screen}
      data-live={isLive || undefined}
      data-tone={liveTone}
      data-notice={hasNotice || undefined}
      data-cursor-hidden={cursorHidden || undefined}
      onDoubleClick={toggleFullscreen}
      title="Clique duas vezes ou pressione F para tela cheia"
    >
      <div className={styles.idleBackdrop} aria-hidden="true">
        <RibbonBackdrop
          gradientId="return-screen-idle-ribbons"
          className={styles.idleRibbonsSvg}
          ribbonClassName={styles.idleRibbon}
        />
        <span className={styles.idleGlow} />
      </div>
      <span className={styles.liveBackdrop} aria-hidden="true" />
      {hasNotice && (
        <span
          key={notice.sentAt}
          className={styles.noticeFlash}
          aria-hidden="true"
        />
      )}
      <IdleState
        title={idleTitle}
        subtitle={idleSubtitle}
        clock={clock}
        upcoming={upcomingReservation}
        notice={notice}
        visible={!isLive}
      />
      {isLive && (
        <LiveState
          program={program}
          timer={timer}
          clock={clock}
          tone={liveTone}
          hasNotice={hasNotice}
          displayedNotice={displayedNotice}
        />
      )}
      {isOffline && (
        <p className={styles.offline} role="status">
          <span className={styles.offlineDot} aria-hidden="true" />
          Sem conexão · o tempo continua contando
        </p>
      )}
    </main>
  );
}

function IdleState({
  title,
  subtitle = "",
  clock,
  upcoming = null,
  notice = null,
  visible,
}) {
  const [activeSlide, setActiveSlide] = useState("clock");
  const hasUpcoming = visible && Boolean(upcoming) && !notice && !subtitle;
  const effectiveSlide = hasUpcoming ? activeSlide : "clock";

  useEffect(() => {
    if (!hasUpcoming) return undefined;
    const interval = window.setInterval(() => {
      setActiveSlide((current) =>
        current === "clock" ? "upcoming" : "clock",
      );
    }, IDLE_SWAP_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [hasUpcoming]);

  return (
    <section
      className={styles.idleLayer}
      data-visible={visible || undefined}
      aria-hidden={!visible || undefined}
    >
      <header className={styles.idleHeader}>
        <h1 className={styles.idleTitle}>{title}</h1>
      </header>

      <div className={styles.idleStage}>
        {notice ? (
          <p className={styles.idleNotice} role="alert">
            {notice.text}
          </p>
        ) : subtitle ? (
          <div className={styles.idleSlide} data-active>
            <p className={styles.idleClock}>{clock}</p>
            <p className={styles.idleSubtitle}>{subtitle}</p>
          </div>
        ) : (
          <>
            <div
              className={styles.idleSlide}
              data-active={effectiveSlide === "clock" || undefined}
              aria-hidden={effectiveSlide !== "clock" || undefined}
            >
              <p className={styles.idleClock}>{clock}</p>
            </div>
            {upcoming && (
              <div
                className={styles.idleSlide}
                data-active={effectiveSlide === "upcoming" || undefined}
                aria-hidden={effectiveSlide !== "upcoming" || undefined}
              >
                <div className={styles.upcomingCard}>
                  <span className={styles.upcomingLabel}>
                    {upcoming.isImminent
                      ? "A seguir nesta tela"
                      : "Próxima reserva"}
                  </span>
                  <span className={styles.upcomingName}>{upcoming.name}</span>
                  <span className={styles.upcomingWhen}>
                    {describePeriod(upcoming.startsAt, upcoming.endsAt)}
                  </span>
                  {upcoming.from &&
                    formatTimeOfDay(upcoming.from) !==
                      formatTimeOfDay(upcoming.startsAt) && (
                      <span className={styles.upcomingRelease}>
                        Tela liberada a partir das{" "}
                        {formatTimeOfDay(upcoming.from)}
                      </span>
                    )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {hasUpcoming && (
        <div className={styles.idleDots} aria-hidden="true">
          <span
            className={styles.idleDot}
            data-active={effectiveSlide === "clock" || undefined}
          />
          <span
            className={styles.idleDot}
            data-active={effectiveSlide === "upcoming" || undefined}
          />
        </div>
      )}
    </section>
  );
}

function LiveState({
  program,
  timer,
  clock,
  tone,
  hasNotice,
  displayedNotice,
}) {
  const { activeBlock, remainingSeconds } = timer;
  const focusClock = program.displayFocus === "CLOCK";
  const isPaused = program.timerStatus === "PAUSED";
  const countdown = activeBlock
    ? formatCountdown(Math.max(0, remainingSeconds))
    : "--:--";
  const timerSlot = hasNotice
    ? "bottom-left"
    : focusClock
      ? "bottom-center"
      : "hero";
  const clockSlot = hasNotice
    ? "bottom-right"
    : focusClock
      ? "hero"
      : "bottom-center";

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

      <div
        className={styles.noticeHero}
        data-visible={hasNotice || undefined}
        role={hasNotice ? "alert" : undefined}
        aria-hidden={!hasNotice || undefined}
      >
        {displayedNotice}
      </div>

      <p
        className={styles.readout}
        data-role="timer"
        data-slot={timerSlot}
        data-long={countdown.length >= 7 || undefined}
      >
        {countdown}
      </p>

      <p
        className={styles.readout}
        data-role="clock"
        data-slot={clockSlot}
        data-long={clock.length >= 7 || undefined}
      >
        {clock}
      </p>
    </section>
  );
}
