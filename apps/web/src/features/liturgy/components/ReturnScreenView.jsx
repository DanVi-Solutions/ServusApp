"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Image from "next/image";
import {
  BellIcon,
  CheckIcon,
  MonitorIcon,
  PauseIcon,
} from "@/components/ui/icons";
import { openEventStream } from "@/lib/eventStream";
import {
  computeServerOffsetMs,
  formatClock,
  formatCountdown,
  useLiturgyTimer,
} from "../hooks/useLiturgyTimer";
import { getReturnScreenStreamUrl } from "../services/liturgyService";
import { describeStart, formatShortDate } from "../utils/programFormat";
import { ScreenRibbons } from "./ScreenRibbons";
import styles from "./ReturnScreenView.module.css";

const CURSOR_IDLE_MS = 3000;
const IDLE_SWAP_INTERVAL_MS = 8000;
const FINALE_MS = 2400;
const RECONNECTED_MS = 2200;
const LONG_NOTICE_LENGTH = 90;
const ONE_MINUTE_MS = 60 * 1000;
const ONE_DAY_MS = 24 * 60 * ONE_MINUTE_MS;

const todayFormatter = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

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

function useExpiringState(durationMs) {
  const [value, setValue] = useState(null);
  useEffect(() => {
    if (!value) return undefined;
    const timeout = window.setTimeout(() => setValue(null), durationMs);
    return () => window.clearTimeout(timeout);
  }, [value, durationMs]);
  return [value, setValue];
}

function describeTimeUntil(startsAtMs, nowMs) {
  const remainingMs = startsAtMs - nowMs;
  if (!(remainingMs > 0) || remainingMs >= ONE_DAY_MS) return "";
  const totalMinutes = Math.ceil(remainingMs / ONE_MINUTE_MS);
  if (totalMinutes <= 1) return "instantes";
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

function describeReservationSchedule(startsAt, endsAt) {
  const start = describeStart(startsAt);
  const end = describeStart(endsAt);
  const sameDay = start.dateIso === end.dateIso;
  return {
    day: start.display.fullDateLabel,
    hours: sameDay
      ? `${start.time} – ${end.time}`
      : `${start.time} – ${formatShortDate(end.display)}, ${end.time}`,
  };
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
    let close = null;
    close = openEventStream(getReturnScreenStreamUrl(token), {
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
          close?.();
        }
      },
    });
    return () => close?.();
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
  const todayLabel = isClient ? todayFormatter.format(timer.serverNowMs) : "";
  const today = todayLabel.charAt(0).toUpperCase() + todayLabel.slice(1);

  const releaseAtMs = feed?.program?.screenReleaseAt
    ? Date.parse(feed.program.screenReleaseAt)
    : null;
  const program =
    releaseAtMs && timer.serverNowMs >= releaseAtMs
      ? null
      : (feed?.program ?? null);
  const isOffline = phase === "ready" && connection !== "open";
  const isLive = Boolean(program) && program.status === "LIVE";

  const [liveTrack, setLiveTrack] = useState({ isLive, name: "" });
  const [finale, setFinale] = useExpiringState(FINALE_MS);
  if (liveTrack.isLive !== isLive) {
    if (liveTrack.isLive && phase === "ready") {
      setFinale({ name: liveTrack.name });
    }
    setLiveTrack({ isLive, name: program?.name ?? "" });
  } else if (isLive && liveTrack.name !== program.name) {
    setLiveTrack({ isLive, name: program.name });
  }

  const [offlineTrack, setOfflineTrack] = useState(isOffline);
  const [reconnected, setReconnected] = useExpiringState(RECONNECTED_MS);
  if (offlineTrack !== isOffline) {
    if (offlineTrack && !isOffline)
      setReconnected({ id: (reconnected?.id ?? 0) + 1 });
    setOfflineTrack(isOffline);
  }

  const showIdle = !isLive && !finale;
  const notice = isLive ? (program.notice ?? null) : null;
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
            isImminent: true,
          }
        : feed?.nextReservation
          ? { ...feed.nextReservation, isImminent: false }
          : null;

  return (
    <main
      className={styles.screen}
      data-mode={isLive ? "live" : finale ? "finale" : "idle"}
      data-tone={liveTone}
      data-notice={Boolean(notice) || undefined}
      data-offline={isOffline || undefined}
      data-cursor-hidden={cursorHidden || undefined}
      onDoubleClick={toggleFullscreen}
      title="Clique duas vezes ou pressione F para tela cheia"
    >
      <div className={styles.backdrop} aria-hidden="true">
        <span className={styles.backdropGlow} />
        <span className={styles.backdropGrid} />
      </div>
      <ScreenRibbons active={showIdle} className={styles.ribbons} />
      <span className={styles.overtimeGlow} aria-hidden="true" />
      <span
        key={notice?.sentAt ?? "none"}
        className={styles.noticeEdge}
        aria-hidden="true"
      />

      <IdleState
        phase={phase}
        screenName={feed?.screen?.name ?? "Tela de retorno"}
        clock={clock}
        today={today}
        nowMs={timer.serverNowMs}
        upcoming={upcomingReservation}
        visible={showIdle}
      />

      {isLive && (
        <LiveState
          program={program}
          timer={timer}
          clock={clock}
          tone={liveTone}
          notice={notice}
        />
      )}

      {finale && (
        <section className={styles.finale} role="status">
          <span className={styles.finaleBadge}>
            <CheckIcon />
          </span>
          <p className={styles.finaleTitle}>Programação encerrada</p>
          {finale.name && <p className={styles.finaleName}>{finale.name}</p>}
        </section>
      )}

      <span className={styles.offlineFrame} aria-hidden="true" />
      <p className={styles.connectionText} role="status">
        {isOffline ? (
          <span className={styles.offlineText}>Perda de Conexão</span>
        ) : reconnected ? (
          <span key={reconnected.id} className={styles.reconnectedText}>
            Conexão restabelecida
          </span>
        ) : null}
      </p>
    </main>
  );
}

function ClockFace({ clock, className }) {
  return (
    <p className={className}>
      <span>{clock.slice(0, 5)}</span>
      <span className={styles.clockSeconds}>{clock.slice(5)}</span>
    </p>
  );
}

function IdleState({
  phase,
  screenName,
  clock,
  today,
  nowMs,
  upcoming,
  visible,
}) {
  const [activeSlide, setActiveSlide] = useState("clock");
  const hasUpcoming = visible && phase === "ready" && Boolean(upcoming);
  const effectiveSlide = hasUpcoming ? activeSlide : "clock";

  useEffect(() => {
    if (!hasUpcoming) return undefined;
    const interval = window.setInterval(() => {
      setActiveSlide((current) => (current === "clock" ? "upcoming" : "clock"));
    }, IDLE_SWAP_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [hasUpcoming]);

  const title =
    phase === "missing"
      ? "Tela de retorno não encontrada"
      : phase === "loading"
        ? "Conectando..."
        : screenName;
  const timeUntil = upcoming
    ? describeTimeUntil(Date.parse(upcoming.startsAt), nowMs)
    : "";
  const schedule = upcoming
    ? describeReservationSchedule(upcoming.startsAt, upcoming.endsAt)
    : null;

  return (
    <section
      className={styles.idleLayer}
      data-visible={visible || undefined}
      aria-hidden={!visible || undefined}
    >
      <h1 className={styles.idleTitle}>
        <MonitorIcon className={styles.idleTitleIcon} />
        <span>{title}</span>
      </h1>

      <div className={styles.idleStage}>
        <div
          className={styles.idleSlide}
          data-active={effectiveSlide === "clock" || undefined}
          aria-hidden={effectiveSlide !== "clock" || undefined}
        >
          <ClockFace clock={clock} className={styles.idleClock} />
          <p className={styles.idleDate}>
            {phase === "missing" ? "Confira o link da tela de retorno." : today}
          </p>
        </div>
        {upcoming && (
          <div
            className={styles.idleSlide}
            data-active={effectiveSlide === "upcoming" || undefined}
            aria-hidden={effectiveSlide !== "upcoming" || undefined}
          >
            <div className={styles.upcoming}>
              <span className={styles.upcomingName}>{upcoming.name}</span>
              <span className={styles.upcomingStatus}>
                {upcoming.isImminent
                  ? "A seguir nesta tela"
                  : "Próxima reserva"}
              </span>
              <dl className={styles.upcomingFacts}>
                <div className={styles.upcomingFact}>
                  <dt>Dia</dt>
                  <dd>{schedule.day}</dd>
                </div>
                <div className={styles.upcomingFact}>
                  <dt>Horário</dt>
                  <dd className={styles.upcomingMono}>{schedule.hours}</dd>
                </div>
                {timeUntil && (
                  <div className={styles.upcomingFact} data-accent>
                    <dt>Começa em</dt>
                    <dd>{timeUntil}</dd>
                  </div>
                )}
              </dl>
            </div>
          </div>
        )}
      </div>

      <Image
        src="/brand/servusLogo.svg"
        alt="Servus"
        width={539}
        height={120}
        className={styles.idleLogo}
      />
    </section>
  );
}

function useBlockChange(blockId, index, title) {
  const [track, setTrack] = useState({
    blockId,
    index,
    title,
    changeId: 0,
    direction: null,
    leaving: null,
  });
  if (track.blockId !== blockId) {
    const isStep =
      track.blockId !== null &&
      blockId !== null &&
      track.index >= 0 &&
      index >= 0 &&
      index !== track.index;
    const direction = isStep
      ? index < track.index
        ? "backward"
        : "forward"
      : null;
    setTrack({
      blockId,
      index,
      title,
      changeId: track.changeId + 1,
      direction,
      leaving: direction ? { title: track.title, id: track.changeId } : null,
    });
  } else if (track.title !== title || track.index !== index) {
    setTrack({ ...track, title, index });
  }
  const clearLeaving = useCallback(
    () => setTrack((current) => ({ ...current, leaving: null })),
    [],
  );
  return [track, clearLeaving];
}

function LiveState({ program, timer, clock, tone, notice }) {
  const { activeBlock, activeIndex, remainingSeconds } = timer;
  const focusClock = program.displayFocus === "CLOCK";
  const isPaused = program.timerStatus === "PAUSED";
  const hasNotice = Boolean(notice);
  const countdown = activeBlock
    ? formatCountdown(Math.max(0, remainingSeconds))
    : "--:--";

  const [block, clearLeaving] = useBlockChange(
    activeBlock?.id ?? null,
    activeIndex,
    activeBlock?.title ?? program.name,
  );
  const [shown, setShown] = useState({ notice, ring: 0 });
  if (
    notice &&
    (notice.sentAt !== shown.notice?.sentAt ||
      notice.text !== shown.notice?.text)
  ) {
    setShown({ notice, ring: shown.ring + 1 });
  }
  const shownNotice = shown.notice;
  const noticeText = shownNotice?.text ?? "";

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
  const status = isPaused ? "paused" : tone === "overtime" ? "overtime" : null;

  return (
    <section
      className={styles.live}
      data-tone={tone}
      data-paused={isPaused || undefined}
    >
      <header className={styles.blockHeader}>
        {block.leaving && (
          <span
            key={`leaving-${block.leaving.id}`}
            className={styles.blockTitle}
            data-leaving={block.direction}
            aria-hidden="true"
            onAnimationEnd={clearLeaving}
          >
            {block.leaving.title}
          </span>
        )}
        <h1
          key={`title-${block.changeId}`}
          className={styles.blockTitle}
          data-entering={block.direction ?? undefined}
        >
          {block.title}
        </h1>
      </header>

      <div
        className={styles.noticePanel}
        data-visible={hasNotice || undefined}
        data-ring={shown.ring % 2 ? "odd" : "even"}
        data-long={noticeText.length > LONG_NOTICE_LENGTH || undefined}
        role={hasNotice ? "alert" : undefined}
        aria-hidden={!hasNotice || undefined}
      >
        <span
          key={shownNotice?.sentAt ?? "none"}
          className={styles.noticeBell}
          aria-hidden="true"
        >
          <BellIcon />
        </span>
        <p className={styles.noticeText}>{noticeText}</p>
      </div>

      <div
        className={styles.readout}
        data-role="timer"
        data-slot={timerSlot}
        data-status={status ?? undefined}
        data-long={countdown.length >= 7 || undefined}
      >
        <span
          key={`digits-${block.changeId}`}
          className={styles.readoutDigits}
          data-entering={block.direction ?? undefined}
        >
          {countdown}
        </span>
        <span
          className={styles.statusTag}
          data-kind={status ?? undefined}
          aria-hidden={!status || undefined}
        >
          {status === "paused" && <PauseIcon />}
          {status === "paused"
            ? "Pausado"
            : status === "overtime"
              ? "Tempo esgotado"
              : ""}
        </span>
      </div>

      <p
        className={styles.readout}
        data-role="clock"
        data-slot={clockSlot}
        data-long={clock.length >= 7 || undefined}
      >
        <span className={styles.readoutDigits}>{clock}</span>
      </p>
    </section>
  );
}
