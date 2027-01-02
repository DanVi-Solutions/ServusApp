"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePrivateWorkspace } from "@/components/layout/PrivateWorkspaceContext";
import { ActionDialog } from "@/components/ui/ActionDialog";
import { useToast } from "@/components/ui/ToastProvider";
import {
  ArrowRightIcon,
  BellIcon,
  ChevronLeftIcon,
  ClockIcon,
  CloseIcon,
  CopyIcon,
  ListIcon,
  MegaphoneIcon,
  MonitorIcon,
  PlayIcon,
  PlusIcon,
  RefreshCwIcon,
  SettingsIcon,
  SquareIcon,
  TrashIcon,
  UsersIcon,
  EyePlusIcon,
  HistoryIcon,
} from "@/components/ui/icons";
import {
  formatClock,
  formatCountdown,
  formatDuration,
  useLiturgyTimer,
} from "../hooks/useLiturgyTimer";
import { useProgramLive } from "../hooks/useProgramLive";
import { useTactilePress } from "../hooks/useTactilePress";
import {
  CONTROL_REVISION_CHANGED,
  clearProgramNotice,
  controlProgramTimer,
  deleteProgramBlock,
  getProgram,
  reorderProgramBlocks,
  sendProgramNotice,
  updateProgram,
} from "../services/liturgyService";
import {
  PROGRAM_STATUS_LABELS,
  describeMoment,
  describePeriod,
  formatTimeOfDay,
  programHistoryHref,
  programTagOf,
} from "../utils/programFormat";
import { ControllerPad } from "./ControllerPad";
import { MarqueeText } from "./MarqueeText";
import { ProgramBlockList } from "./ProgramBlockList";
import styles from "./ProgramView.module.css";

const CONNECTION_LABELS = {
  connecting: "Conectando...",
  reconnecting: "Reconectando...",
  unauthorized: "Sessão expirada",
};

const UNAVAILABLE_MESSAGES = {
  missing: "Esta programação não existe mais.",
  removed: "Esta programação foi excluída.",
  forbidden: "Você não tem acesso a esta programação.",
};

const SHEET_DRAG_THRESHOLD_PX = 36;
const SHEET_DRAG_START_PX = 4;
const SHEET_FLICK_VELOCITY = 0.35;
const SHEET_GAP_BELOW_DISPLAY_PX = 12;
const SHEET_MIN_EXPANDED_PX = 260;
const SHEET_MAX_VIEWPORT_SHARE = 0.88;

function measureExpandedSheet(displayElement) {
  if (!displayElement) return null;
  const displayBottom = displayElement.getBoundingClientRect().bottom;
  const available =
    window.innerHeight - displayBottom - SHEET_GAP_BELOW_DISPLAY_PX;
  const ceiling = window.innerHeight * SHEET_MAX_VIEWPORT_SHARE;
  return Math.round(
    Math.min(ceiling, Math.max(SHEET_MIN_EXPANDED_PX, available)),
  );
}

function describeScreen(program) {
  const screen = program.returnScreen;
  if (!screen) return "Sem tela de retorno";
  if (screen.inUse || !screen.reservation) return screen.name;
  return `${screen.name} · a partir das ${formatTimeOfDay(screen.reservation.from)}`;
}

function describeHistory(runCount) {
  if (!runCount) return "Histórico de programações";
  return `Histórico de programações: ${runCount === 1 ? "1 feita" : `${runCount} feitas`}`;
}

function describeActiveControllers(count) {
  if (!count) return "Pessoas no controle";
  return `Pessoas no controle: ${count === 1 ? "1 pessoa agora" : `${count} pessoas agora`}`;
}

function withPendingAdjust(program, pendingAdjust) {
  if (!program || !pendingAdjust) return program;
  const isAlreadyApplied =
    pendingAdjust.sentAtRevision !== undefined &&
    pendingAdjust.sentAtRevision !== program.controlRevision;
  if (isAlreadyApplied) return program;
  return {
    ...program,
    blockElapsedSeconds:
      (program.blockElapsedSeconds ?? 0) - pendingAdjust.seconds,
  };
}

export function ProgramView({ programId }) {
  const toast = useToast();
  const {
    openWorkspaceDrawer,
    closeWorkspaceDrawer,
    broadcastWorkspaceSync,
    mobileTopbarHidden,
    setMobileTopbarHidden,
  } = usePrivateWorkspace();
  const ephemeralDrawerKeyRef = useRef(null);

  useEffect(() => {
    return () => {
      if (ephemeralDrawerKeyRef.current !== null) {
        closeWorkspaceDrawer(ephemeralDrawerKeyRef.current);
      }
    };
  }, [closeWorkspaceDrawer]);
  const {
    phase,
    program,
    canManage,
    activeControllers,
    presenceStore,
    serverOffsetMs,
    connection,
    apply,
    applyLocal,
  } = useProgramLive(programId);
  const [busyAction, setBusyAction] = useState("");
  const [pendingAdjust, setPendingAdjust] = useState(null);
  const previewProgram = withPendingAdjust(program, pendingAdjust);
  const timer = useLiturgyTimer(previewProgram, serverOffsetMs);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [sheetHeight, setSheetHeight] = useState(null);
  const [sheetDragHeight, setSheetDragHeight] = useState(null);
  const [sheetDragProgress, setSheetDragProgress] = useState(0);
  const displayRef = useRef(null);
  const sheetRef = useRef(null);
  const sheetHandleRef = useRef(null);
  const collapsedHeightRef = useRef(166);
  const sheetDragRef = useRef(null);
  const [pendingBlockDelete, setPendingBlockDelete] = useState(null);
  const [blockDeleteError, setBlockDeleteError] = useState("");
  const [finishError, setFinishError] = useState("");
  const [flashCooldownSec, setFlashCooldownSec] = useState(0);
  const blockDeleteDialogRef = useRef(null);
  const finishDialogRef = useRef(null);
  const restartDialogRef = useRef(null);

  useEffect(() => {
    if (flashCooldownSec <= 0) return undefined;
    const timeout = window.setTimeout(
      () => setFlashCooldownSec((current) => Math.max(0, current - 1)),
      1000,
    );
    return () => window.clearTimeout(timeout);
  }, [flashCooldownSec]);

  useEffect(() => {
    if (!sheetExpanded) return undefined;
    const handleResize = () =>
      setSheetHeight(measureExpandedSheet(displayRef.current));
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [sheetExpanded]);

  const isProgramLive = phase === "ready" && program?.status === "LIVE";

  useEffect(() => {
    setMobileTopbarHidden(isProgramLive);
    return () => setMobileTopbarHidden(false);
  }, [isProgramLive, setMobileTopbarHidden]);

  if (phase !== "ready" || !program) {
    const message = UNAVAILABLE_MESSAGES[phase];
    return (
      <div className={styles.page}>
        <Link href="/liturgy" className={styles.backLink}>
          <ChevronLeftIcon />
          Programação
        </Link>
        {message ? (
          <div className={styles.messageCard} role="alert">
            <p>{message}</p>
            <Link href="/liturgy" className={styles.primaryButton}>
              Ver programações
            </Link>
          </div>
        ) : (
          <div className={styles.loadingCard} aria-busy="true">
            Carregando programação...
          </div>
        )}
      </div>
    );
  }

  const isBusy = Boolean(busyAction);
  const status = program.status;
  const isLive = status === "LIVE";
  const isFinished = status === "FINISHED";
  const isPaused = program.timerStatus === "PAUSED";
  const connectionLabel = CONNECTION_LABELS[connection];
  const reservationFromMs = program.returnScreen?.reservation
    ? Date.parse(program.returnScreen.reservation.from)
    : null;
  const isBeforeReservation =
    reservationFromMs !== null && timer.serverNowMs < reservationFromMs;
  const { blocks, activeBlock, activeIndex, nextBlock } = timer;
  const tag = programTagOf(program, timer.serverNowMs);
  const isBeforePlannedEnd = timer.serverNowMs < Date.parse(program.endsAt);
  const startHint =
    blocks.length === 0
      ? "Crie ao menos um bloco"
      : isBeforeReservation
        ? `Liberado ${describeMoment(reservationFromMs, timer.serverNowMs)}`
        : "";
  const releaseAtMs =
    program.returnScreen && program.screenReleaseAt
      ? Date.parse(program.screenReleaseAt)
      : null;
  const isAwaitingRelease =
    isFinished && releaseAtMs !== null && timer.serverNowMs < releaseAtMs;
  const isEnded = tag === "FINISHED";
  const canEdit = canManage && !isEnded;
  const showPlanToolbar =
    canManage && !isLive && (!isEnded || isAwaitingRelease);

  const reload = async () => {
    const latest = await getProgram(programId);
    if (latest.ok) apply(latest.data);
  };

  const run = async (key, request) => {
    setBusyAction(key);
    const res = await request();
    setBusyAction("");
    if (!res.ok) {
      toast.error(res.error || "Não foi possível concluir a ação.");
      if (res.details?.reason === CONTROL_REVISION_CHANGED) await reload();
      return false;
    }
    if (res.data) apply(res.data);
    return true;
  };

  const control = async (action, extra = {}) => {
    const ok = await run(action, () =>
      controlProgramTimer(programId, {
        action,
        ...extra,
        expectedRevision: program.controlRevision,
      }),
    );
    if (
      ok &&
      (action === "START" || action === "FINISH" || action === "NEXT")
    ) {
      broadcastWorkspaceSync();
    }
    return ok;
  };

  const handleReorder = async (blockIds) => {
    applyLocal((current) => ({
      ...current,
      blocks: blockIds.map((id) =>
        current.blocks.find((block) => block.id === id),
      ),
    }));
    const saved = await run("reorder", () =>
      reorderProgramBlocks(programId, blockIds),
    );
    if (!saved) await reload();
  };

  const openBlockForm = (block = null) =>
    openWorkspaceDrawer("program-block-form", {
      programId,
      block,
      onSaved: apply,
    });

  const openNotice = () =>
    openWorkspaceDrawer("program-notice", {
      program,
      onSaved: (data) => {
        apply(data);
        setSheetOpen(false);
      },
    });

  const handleFlashNotice = async () => {
    if (!program?.notice?.text || isBusy || flashCooldownSec > 0) return;
    setFlashCooldownSec(3);
    await run("flash-notice", () =>
      sendProgramNotice(programId, program.notice.text),
    );
  };

  const handleClearNotice = async () => {
    setFlashCooldownSec(0);
    await run("notice", () => clearProgramNotice(programId));
  };

  const previewAdjust = (seconds) =>
    setPendingAdjust(seconds ? { seconds } : null);

  const handleAdjustCommit = async (deltaSeconds) => {
    setPendingAdjust({
      seconds: deltaSeconds,
      sentAtRevision: program.controlRevision,
    });
    try {
      await control("ADJUST", { deltaSeconds });
    } finally {
      setPendingAdjust(null);
    }
  };

  const openViewers = () =>
    openWorkspaceDrawer("liturgy-viewers", {
      program,
      onChanged: (viewerCount) =>
        applyLocal((current) => ({ ...current, viewerCount })),
    });

  const openActiveControllers = () => {
    ephemeralDrawerKeyRef.current = openWorkspaceDrawer("program-controllers", {
      program,
      presenceStore,
    });
  };

  const openSettings = () => {
    ephemeralDrawerKeyRef.current = openWorkspaceDrawer("program-settings", {
      program,
      onSaved: apply,
    });
  };

  const openImportBlocks = () =>
    openWorkspaceDrawer("program-copy-blocks", {
      targetProgram: program,
      onCopied: apply,
    });

  const setSheetOpen = (open) => {
    if (open) setSheetHeight(measureExpandedSheet(displayRef.current));
    setSheetExpanded(open);
  };

  const handleSheetPointerDown = (event) => {
    if (typeof window === "undefined") return;
    if (!window.matchMedia("(max-width: 959px)").matches) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    const target = event.target;
    if (!(target instanceof Element)) return;

    const inHeader = Boolean(target.closest(`.${styles.sheetHeader}`));
    const inCollapsedSummary =
      !sheetExpanded && Boolean(target.closest(`.${styles.sheetSummary}`));
    if (!inHeader && !inCollapsedSummary) return;

    const control = target.closest("button, a, input");
    if (control && control !== sheetHandleRef.current) return;

    const sheetEl = sheetRef.current;
    if (!sheetEl) return;

    const currentHeight = sheetEl.getBoundingClientRect().height;
    if (!sheetExpanded) {
      collapsedHeightRef.current = currentHeight;
    }
    const collapsedHeight = collapsedHeightRef.current;
    const expandedHeight = Math.max(
      collapsedHeight + 1,
      measureExpandedSheet(displayRef.current) ??
        Math.round(window.innerHeight * 0.72),
    );

    event.currentTarget.setPointerCapture?.(event.pointerId);
    sheetDragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastTime: performance.now(),
      velocityY: 0,
      startHeight: currentHeight,
      collapsedHeight,
      expandedHeight,
      moved: false,
      startedInHeader: inHeader,
    };
  };

  const handleSheetPointerMove = (event) => {
    const drag = sheetDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const deltaY = event.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.abs(deltaY) < SHEET_DRAG_START_PX) return;
      drag.moved = true;
    }

    const now = performance.now();
    const dt = Math.max(1, now - drag.lastTime);
    drag.velocityY = (event.clientY - drag.lastY) / dt;
    drag.lastY = event.clientY;
    drag.lastTime = now;

    const nextHeight = Math.round(
      Math.min(
        drag.expandedHeight,
        Math.max(drag.collapsedHeight, drag.startHeight - deltaY),
      ),
    );
    const span = Math.max(1, drag.expandedHeight - drag.collapsedHeight);
    setSheetDragHeight(nextHeight);
    setSheetDragProgress((nextHeight - drag.collapsedHeight) / span);
  };

  const finishSheetDrag = (event, { cancelled = false } = {}) => {
    const drag = sheetDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    sheetDragRef.current = null;

    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    setSheetDragHeight(null);
    setSheetDragProgress(0);

    if (cancelled) return;

    if (!drag.moved) {
      if (drag.startedInHeader) {
        setSheetOpen(!sheetExpanded);
      }
      return;
    }

    const deltaY = event.clientY - drag.startY;
    const finalHeight = Math.min(
      drag.expandedHeight,
      Math.max(drag.collapsedHeight, drag.startHeight - deltaY),
    );
    const progress =
      (finalHeight - drag.collapsedHeight) /
      Math.max(1, drag.expandedHeight - drag.collapsedHeight);

    let nextExpanded;
    if (drag.velocityY < -SHEET_FLICK_VELOCITY) {
      nextExpanded = true;
    } else if (drag.velocityY > SHEET_FLICK_VELOCITY) {
      nextExpanded = false;
    } else if (!sheetExpanded) {
      nextExpanded = deltaY < -SHEET_DRAG_THRESHOLD_PX || progress > 0.35;
    } else {
      nextExpanded = !(deltaY > SHEET_DRAG_THRESHOLD_PX || progress < 0.65);
    }

    setSheetOpen(nextExpanded);
  };

  const startProgram = () => {
    setSheetOpen(false);
    control("START");
  };

  const releaseScreen = () =>
    run("release", () => updateProgram(programId, { returnScreenId: null }));

  const confirmRestart = async (event) => {
    event.preventDefault();
    const done = await control("RESTART_BLOCK");
    if (done) restartDialogRef.current?.close("confirm");
  };

  const openFinishDialog = () => {
    setFinishError("");
    finishDialogRef.current?.showModal();
  };

  const openBlockDelete = (block) => {
    setPendingBlockDelete(block);
    setBlockDeleteError("");
    blockDeleteDialogRef.current?.showModal();
  };

  const confirmBlockDelete = async (event) => {
    event.preventDefault();
    if (!pendingBlockDelete || isBusy) return;
    setBusyAction("delete-block");
    const res = await deleteProgramBlock(programId, pendingBlockDelete.id);
    setBusyAction("");
    if (!res.ok) {
      setBlockDeleteError(res.error || "Não foi possível excluir o bloco.");
      return;
    }
    apply(res.data);
    blockDeleteDialogRef.current?.close("confirm");
  };

  const confirmFinish = async (event) => {
    event.preventDefault();
    if (isBusy) return;
    setFinishError("");
    setBusyAction("FINISH");
    const res = await controlProgramTimer(programId, { action: "FINISH" });
    setBusyAction("");
    if (!res.ok) {
      setFinishError(res.error || "Não foi possível encerrar a programação.");
      return;
    }
    finishDialogRef.current?.close("confirm");
    setSheetOpen(false);
    apply(res.data);
    broadcastWorkspaceSync();
  };

  const blockList = (
    <ProgramBlockList
      blocks={blocks}
      activeIndex={activeIndex}
      canManage={canEdit}
      canJump={isLive}
      dragByHandle={isLive}
      disabled={isBusy}
      emptyMessage={
        isEnded
          ? program.runCount > 0
            ? "Programação encerrada. Os blocos realizados estão disponíveis no histórico."
            : "Esta programação foi encerrada sem blocos."
          : undefined
      }
      onReorder={handleReorder}
      onEdit={openBlockForm}
      onDelete={openBlockDelete}
      onJump={(block) => control("SELECT", { blockId: block.id })}
    />
  );

  const totalLabel = `${blocks.length === 1 ? "1 bloco" : `${blocks.length} blocos`} · ${formatDuration(
    timer.totalPlannedSeconds,
  )}`;
  const projectedEndTime =
    timer.projectedEndMs !== null ? formatTimeOfDay(timer.projectedEndMs) : "";
  const projectedEndLabel = projectedEndTime
    ? `Fim previsto · ${projectedEndTime}`
    : "";

  return (
    <div
      className={styles.page}
      data-status={status}
      data-live={isLive || undefined}
      data-topbar-hidden={(isLive && mobileTopbarHidden) || undefined}
      data-has-toolbar={showPlanToolbar || undefined}
    >
      <header className={styles.topBar}>
        <div className={styles.headingRow}>
          <Link
            href="/liturgy"
            className={styles.backButton}
            aria-label="Voltar para Programação"
            title="Voltar para Programação"
          >
            <ChevronLeftIcon />
          </Link>
          <div className={styles.heading}>
            <h1 className={styles.title}>{program.name}</h1>
            <p className={styles.subtitle}>
              {describePeriod(program.startsAt, program.endsAt)}
            </p>
          </div>
          {canManage && !isLive && (
            <Link
              href={programHistoryHref(programId)}
              className={styles.iconButton}
              aria-label={describeHistory(program.runCount)}
              title="Histórico de programações"
            >
              <HistoryIcon />
              {program.runCount > 0 && (
                <span className={styles.iconButtonCount} aria-hidden="true">
                  {program.runCount}
                </span>
              )}
            </Link>
          )}
          {canManage && isLive && (
            <button
              type="button"
              className={`${styles.iconButton} ${styles.viewersHeaderButton}`}
              aria-label="Adicionar ou remover espectadores"
              title="Espectadores"
              onClick={openViewers}
            >
              <EyePlusIcon />
              {program.viewerCount > 0 && (
                <span className={styles.iconButtonCount} aria-hidden="true">
                  {program.viewerCount}
                </span>
              )}
            </button>
          )}
          {canManage && isLive && (
            <button
              type="button"
              className={`${styles.iconButton} ${styles.controllersHeaderButton}`}
              aria-label={describeActiveControllers(activeControllers.length)}
              title={describeActiveControllers(activeControllers.length)}
              onClick={openActiveControllers}
            >
              <UsersIcon />
              {activeControllers.length > 0 && (
                <span className={styles.iconButtonCount} aria-hidden="true">
                  {activeControllers.length}
                </span>
              )}
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              className={`${styles.iconButton} ${styles.settingsHeaderButton}`}
              aria-label="Configurar programação"
              title="Configurar programação"
              onClick={openSettings}
            >
              <SettingsIcon />
            </button>
          )}
        </div>

        {!isLive && (
          <div className={styles.chipRow}>
            {tag && (
              <span className={styles.statusPill} data-status={tag}>
                {PROGRAM_STATUS_LABELS[tag]}
              </span>
            )}
            <span
              className={styles.screenChip}
              data-empty={program.returnScreen ? undefined : true}
            >
              <MonitorIcon />
              {describeScreen(program)}
            </span>
            {connectionLabel && (
              <span
                className={styles.connection}
                data-state={connection}
                role="status"
              >
                <span className={styles.connectionDot} aria-hidden="true" />
                {connectionLabel}
              </span>
            )}

            {showPlanToolbar && (
              <div className={styles.planToolbar}>
                {!isEnded && (
                  <button
                    type="button"
                    className={styles.planViewers}
                    onClick={openViewers}
                  >
                    <EyePlusIcon />
                    Adicionar espectadores
                    {program.viewerCount > 0 && (
                      <span className={styles.planViewersCount}>
                        {program.viewerCount}
                      </span>
                    )}
                  </button>
                )}
                {isAwaitingRelease ? (
                  <button
                    type="button"
                    className={styles.planStart}
                    data-tone="danger"
                    disabled={isBusy}
                    onClick={releaseScreen}
                  >
                    <MonitorIcon />
                    <span className={styles.planStartText}>
                      Liberar tela de retorno
                      <small>
                        Liberação automática{" "}
                        {describeMoment(releaseAtMs, timer.serverNowMs)}
                      </small>
                    </span>
                  </button>
                ) : (
                  !isEnded && (
                    <button
                      type="button"
                      className={styles.planStart}
                      data-unavailable={Boolean(startHint) || undefined}
                      disabled={isBusy || Boolean(startHint)}
                      onClick={startProgram}
                    >
                      <PlayIcon />
                      <span className={styles.planStartText}>
                        Iniciar a programação
                        {startHint && <small>{startHint}</small>}
                      </span>
                    </button>
                  )
                )}
              </div>
            )}
          </div>
        )}
      </header>

      {isLive ? (
        <div className={styles.liveLayout}>
          <section
            className={styles.controlPanel}
            aria-label="Controle ao vivo"
          >
            <TimerDisplay
              ref={displayRef}
              program={program}
              timer={timer}
              isPaused={isPaused}
              canManage={canManage}
              isBusy={isBusy}
              connection={connection}
              connectionLabel={connectionLabel}
              flashCooldownSec={flashCooldownSec}
              onFlashNotice={handleFlashNotice}
              onClearNotice={handleClearNotice}
            />

            {canManage && (
              <ControllerPad
                isRunning={program.timerStatus === "RUNNING"}
                focus={program.displayFocus}
                disabled={isBusy}
                hasPrevious={activeIndex > 0}
                hasActive={Boolean(activeBlock)}
                isLastBlock={activeIndex === blocks.length - 1}
                isTimeOver={timer.remainingSeconds <= 0}
                isAutoAdvanceOn={Boolean(program.autoAdvance)}
                onToggleAutoAdvance={() =>
                  control("AUTO_ADVANCE", { enabled: !program.autoAdvance })
                }
                onToggleFocus={() =>
                  run("focus", () =>
                    updateProgram(programId, {
                      displayFocus:
                        program.displayFocus === "CLOCK" ? "TIMER" : "CLOCK",
                    }),
                  )
                }
                onRestartBlock={() => restartDialogRef.current?.showModal()}
                onPlayPause={() =>
                  control(
                    program.timerStatus === "RUNNING" ? "PAUSE" : "RESUME",
                  )
                }
                onPrevious={() => control("PREVIOUS")}
                onNext={
                  activeIndex === blocks.length - 1
                    ? openFinishDialog
                    : () => control("NEXT")
                }
                onAdjustPreview={previewAdjust}
                onAdjustCommit={handleAdjustCommit}
              />
            )}
          </section>

          {(sheetExpanded || sheetDragHeight !== null) && (
            <button
              type="button"
              className={styles.sheetScrim}
              aria-label="Recolher a programação"
              style={
                sheetDragHeight !== null
                  ? { opacity: sheetDragProgress, animation: "none" }
                  : undefined
              }
              onClick={() => setSheetOpen(false)}
            />
          )}

          <section
            ref={sheetRef}
            className={styles.sheet}
            data-expanded={sheetExpanded || undefined}
            data-dragging={sheetDragHeight !== null || undefined}
            data-peeking={
              (sheetDragHeight !== null && sheetDragProgress > 0.18) ||
              undefined
            }
            style={{
              ...(sheetHeight
                ? { "--sheet-expanded-height": `${sheetHeight}px` }
                : {}),
              ...(sheetDragHeight !== null
                ? { height: `${sheetDragHeight}px` }
                : {}),
            }}
            aria-label="Blocos da programação"
            onPointerDown={handleSheetPointerDown}
            onPointerMove={handleSheetPointerMove}
            onPointerUp={(event) => finishSheetDrag(event)}
            onPointerCancel={(event) =>
              finishSheetDrag(event, { cancelled: true })
            }
            onLostPointerCapture={(event) =>
              finishSheetDrag(event, { cancelled: true })
            }
          >
            <div className={styles.sheetHeader}>
              <button
                ref={sheetHandleRef}
                type="button"
                className={styles.sheetHandle}
                aria-expanded={sheetExpanded}
                aria-label={
                  sheetExpanded
                    ? "Recolher a programação"
                    : "Expandir a programação"
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setSheetOpen(!sheetExpanded);
                  } else if (event.key === "ArrowUp") {
                    event.preventDefault();
                    setSheetOpen(true);
                  } else if (event.key === "ArrowDown") {
                    event.preventDefault();
                    setSheetOpen(false);
                  }
                }}
              >
                <span className={styles.sheetGrip} aria-hidden="true" />
              </button>
              <div className={styles.sheetTitleRow}>
                <h2 className={styles.sheetTitle}>Programação</h2>
                <span className={styles.sheetCount}>{projectedEndLabel}</span>
                {canManage && (
                  <button
                    type="button"
                    className={styles.viewersFab}
                    aria-label="Adicionar ou remover espectadores"
                    title="Espectadores"
                    onClick={openViewers}
                  >
                    <EyePlusIcon />
                    {program.viewerCount > 0 && (
                      <span
                        className={styles.iconButtonCount}
                        aria-hidden="true"
                      >
                        {program.viewerCount}
                      </span>
                    )}
                  </button>
                )}
              </div>
            </div>

            <SheetSummary
              activeBlock={activeBlock}
              activeIndex={activeIndex}
              nextBlock={nextBlock}
              hasTransitionSnapshot={Boolean(program.hasTransitionSnapshot)}
              onFinish={canManage ? openFinishDialog : null}
            />

            <div className={styles.sheetBody}>{blockList}</div>

            {canManage && (
              <div className={styles.sheetFooter}>
                <div className={styles.sheetFooterRow}>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={() => openBlockForm()}
                  >
                    <PlusIcon />
                    Criar bloco
                  </button>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={openNotice}
                  >
                    <MegaphoneIcon />
                    Aviso
                  </button>
                </div>
                <button
                  type="button"
                  className={styles.finishButton}
                  disabled={isBusy}
                  onClick={openFinishDialog}
                >
                  <SquareIcon />
                  Encerrar a programação
                </button>
              </div>
            )}
          </section>
        </div>
      ) : (
        <section
          className={styles.planCard}
          aria-labelledby="program-plan-title"
        >
          <div className={styles.sectionHeader}>
            <h2 id="program-plan-title" className={styles.sectionTitle}>
              <ListIcon />
              Blocos
            </h2>
            <span className={styles.sectionMeta}>{totalLabel}</span>
          </div>

          {program.notice && (
            <div className={styles.noticeBanner} role="status">
              <MegaphoneIcon />
              <span className={styles.noticeText}>{program.notice.text}</span>
              {canEdit && (
                <button
                  type="button"
                  className={styles.noticeClose}
                  aria-label="Remover aviso da tela"
                  disabled={isBusy}
                  onClick={() =>
                    run("notice", () => clearProgramNotice(programId))
                  }
                >
                  <CloseIcon />
                </button>
              )}
            </div>
          )}

          {blockList}

          {canEdit && (
            <div className={styles.planActions}>
              <button
                type="button"
                className={styles.addBlockButton}
                onClick={() => openBlockForm()}
              >
                <PlusIcon />
                Criar bloco
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={openImportBlocks}
              >
                <CopyIcon />
                Copiar de outra
              </button>
            </div>
          )}
        </section>
      )}

      <ActionDialog
        dialogRef={blockDeleteDialogRef}
        tone="danger"
        icon={<TrashIcon />}
        title="Excluir bloco?"
        subject={pendingBlockDelete?.title}
        facts={
          pendingBlockDelete?.id === program.activeBlockId
            ? [
                {
                  icon: <ClockIcon />,
                  text: "É o bloco atual: a programação passa para o próximo e fica pausada",
                },
              ]
            : []
        }
        error={blockDeleteError}
        confirmLabel="Excluir bloco"
        isBusy={busyAction === "delete-block"}
        onConfirm={confirmBlockDelete}
        onClose={() => setPendingBlockDelete(null)}
      />

      <ActionDialog
        dialogRef={restartDialogRef}
        tone="warning"
        icon={<RefreshCwIcon />}
        title="Zerar o tempo do bloco?"
        subject={activeBlock?.title}
        facts={
          activeBlock
            ? [
                {
                  icon: <ClockIcon />,
                  text: `O bloco volta para ${formatDuration(activeBlock.durationSeconds)}`,
                },
              ]
            : []
        }
        confirmLabel="Zerar"
        isBusy={busyAction === "RESTART_BLOCK"}
        onConfirm={confirmRestart}
      />

      <ActionDialog
        dialogRef={finishDialogRef}
        tone="warning"
        icon={<SquareIcon />}
        title="Encerrar a programação?"
        subject={program.name}
        facts={[
          ...(program.returnScreen
            ? [
                {
                  icon: <MonitorIcon />,
                  text: isBeforePlannedEnd
                    ? `A tela de retorno fica reservada até o fim previsto do culto, ${describeMoment(program.endsAt, timer.serverNowMs)}`
                    : "A tela de retorno é liberada 30 minutos depois, ou quando você liberar",
                },
              ]
            : []),
          {
            icon: <HistoryIcon />,
            tone: "muted",
            text: "Os blocos vão para o histórico e o planejamento volta vazio",
          },
        ]}
        error={finishError}
        confirmLabel="Encerrar"
        isBusy={busyAction === "FINISH"}
        onConfirm={confirmFinish}
        onClose={() => setFinishError("")}
      />
    </div>
  );
}

function SheetSummary({
  activeBlock,
  activeIndex,
  nextBlock,
  hasTransitionSnapshot = false,
  onFinish,
}) {
  const activeBlockId = activeBlock?.id ?? null;
  const [advance, setAdvance] = useState({
    blockId: activeBlockId,
    index: activeIndex,
    hasSnapshot: hasTransitionSnapshot,
    count: 0,
    direction: "forward",
    kind: "step",
  });
  const [playedCount, setPlayedCount] = useState(0);

  if (advance.blockId !== activeBlockId) {
    const shouldPlay =
      advance.blockId !== null &&
      activeBlockId !== null &&
      activeIndex !== advance.index;
    const isUndo = shouldPlay && advance.hasSnapshot && !hasTransitionSnapshot;
    setAdvance({
      blockId: activeBlockId,
      index: activeIndex,
      hasSnapshot: hasTransitionSnapshot,
      count: shouldPlay ? advance.count + 1 : advance.count,
      direction:
        shouldPlay && activeIndex < advance.index ? "backward" : "forward",
      kind: isUndo ? "undo" : "step",
    });
  } else if (advance.hasSnapshot !== hasTransitionSnapshot) {
    setAdvance({ ...advance, hasSnapshot: hasTransitionSnapshot });
  }

  const isLastBlock = Boolean(activeBlock) && !nextBlock;

  return (
    <div className={styles.sheetSummary}>
      <SummaryCard label="Agora" block={activeBlock} />
      <span className={styles.summaryArrow} aria-hidden="true">
        <ArrowRightIcon />
      </span>
      {isLastBlock ? (
        <FinishCard onFinish={onFinish} />
      ) : (
        <SummaryCard label="A seguir" block={nextBlock} />
      )}
      {advance.count > playedCount && (
        <span
          key={advance.count}
          className={styles.advanceSweep}
          data-direction={advance.direction}
          data-kind={advance.kind}
          aria-hidden="true"
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) {
              setPlayedCount(advance.count);
            }
          }}
          onAnimationCancel={(event) => {
            if (event.target === event.currentTarget) {
              setPlayedCount(advance.count);
            }
          }}
        >
          <span className={styles.advanceMotion}>
            <span className={styles.motionCard} data-slot="leaving" />
            <span className={styles.motionCard} data-slot="primary" />
            <span className={styles.motionCard} data-slot="secondary" />
            <span className={styles.motionBadge}>
              {advance.kind === "undo" ? <RefreshCwIcon /> : <ArrowRightIcon />}
            </span>
          </span>
        </span>
      )}
    </div>
  );
}

function FinishCard({ onFinish }) {
  const { pressProps } = useTactilePress();
  if (!onFinish) {
    return (
      <div className={styles.finishCard}>
        <span className={styles.finishCardLabel}>Finalizar</span>
      </div>
    );
  }
  return (
    <button
      type="button"
      className={styles.finishCard}
      aria-label="Encerrar a programação"
      {...pressProps("finish", { onClick: onFinish })}
    >
      <span className={styles.finishCardLabel}>Finalizar</span>
    </button>
  );
}

function SummaryCard({ label, block, emptyLabel = "—" }) {
  return (
    <div className={styles.summaryCard}>
      <span className={styles.summaryLabel}>{label}</span>
      <MarqueeText className={styles.summaryTitle}>
        {block?.title ?? emptyLabel}
      </MarqueeText>
      {block && (
        <span className={styles.summaryDuration}>
          {formatDuration(block.durationSeconds)}
        </span>
      )}
    </div>
  );
}

function totalVarianceOf(blocks, activeBlock, remainingSeconds, isOvertime) {
  const recorded = blocks.reduce(
    (sum, block) =>
      block.id !== activeBlock?.id && Number.isFinite(block.varianceSeconds)
        ? sum + block.varianceSeconds
        : sum,
    0,
  );
  return recorded + (isOvertime ? -remainingSeconds : 0);
}

function VarianceTotal({ seconds }) {
  if (seconds === 0) {
    return <span className={styles.varianceTotal}>No horário</span>;
  }
  const isLate = seconds > 0;
  return (
    <span
      className={styles.varianceTotal}
      data-variance={isLate ? "late" : "early"}
    >
      <strong>{formatDuration(Math.abs(seconds))}</strong>
      {isLate ? "Atrasado" : "Adiantado"}
    </span>
  );
}

function TimerDisplay({
  ref,
  program,
  timer,
  isPaused,
  canManage,
  isBusy,
  connection,
  connectionLabel,
  flashCooldownSec,
  onFlashNotice,
  onClearNotice,
}) {
  const {
    activeBlock,
    activeIndex,
    blocks,
    remainingSeconds,
    isOvertime,
    isWarning,
    progressPercent,
    serverNowMs,
  } = timer;
  const focusClock = canManage && program.displayFocus === "CLOCK";
  const isLate = canManage && isOvertime;
  const overtime = activeBlock ? formatDuration(-remainingSeconds) : "";
  const countdown = activeBlock
    ? formatCountdown(
        canManage ? remainingSeconds : Math.max(0, remainingSeconds),
      )
    : "--:--";
  const clock = formatClock(serverNowMs);
  const notice = program.notice ?? null;
  const hasNotice = Boolean(notice);
  const tone = isLate
    ? "overtime"
    : isWarning || isOvertime
      ? "warning"
      : "normal";
  const totalVariance = totalVarianceOf(
    blocks,
    activeBlock,
    remainingSeconds,
    isOvertime,
  );

  return (
    <div
      ref={ref}
      className={styles.display}
      data-tone={tone}
      data-notice={hasNotice || undefined}
    >
      {hasNotice && (
        <span
          key={notice.sentAt}
          className={styles.displayNoticeFlash}
          aria-hidden="true"
        />
      )}
      {connectionLabel && (
        <span
          className={`${styles.connection} ${styles.displayConnection}`}
          data-state={connection}
          role="status"
        >
          <span className={styles.connectionDot} aria-hidden="true" />
          {connectionLabel}
        </span>
      )}
      <p className={styles.displayLabel}>
        {activeBlock ? (
          <span className={styles.displayIndex}>
            {activeIndex + 1}/{blocks.length}
          </span>
        ) : (
          "Nenhum bloco ativo"
        )}
        {isPaused && <span className={styles.pausedChip}>Pausado</span>}
      </p>
      {hasNotice ? (
        <div className={styles.displayNoticeBody}>
          <p className={styles.displayNoticeText} role="alert">
            {notice.text}
          </p>
          {canManage && (
            <div className={styles.displayNoticeActions}>
              <button
                type="button"
                className={`${styles.displayNoticeBtn} ${styles.displayNoticeBtnPrimary}`}
                disabled={isBusy || flashCooldownSec > 0}
                onClick={onFlashNotice}
              >
                <BellIcon />
                <span>
                  {flashCooldownSec > 0
                    ? `Piscar (${flashCooldownSec}s)`
                    : "Piscar aviso"}
                </span>
              </button>
              <button
                type="button"
                className={styles.displayNoticeBtn}
                disabled={isBusy}
                onClick={onClearNotice}
              >
                <CloseIcon />
                <span>Tirar aviso</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <p className={styles.displayMain} aria-live="off">
          {isLate && !focusClock && (
            <span className={styles.overtimeTag}>Atraso</span>
          )}
          {focusClock ? clock : isLate ? overtime : countdown}
        </p>
      )}
      <div className={styles.progressTrack} aria-hidden="true">
        <span
          className={styles.progressFill}
          style={{ width: `${progressPercent}%` }}
        />
      </div>
      {(canManage || hasNotice) && (
        <div
          className={styles.displaySecondary}
          data-notice={hasNotice || undefined}
        >
          {hasNotice ? (
            <>
              <span className={styles.displaySecondaryStart}>
                Relógio <strong>{clock}</strong>
              </span>
              <span className={styles.displayNoticeTimer}>
                {isLate && (
                  <span className={styles.displayNoticeTimerTag}>Atraso</span>
                )}
                <strong>{isLate ? overtime : countdown}</strong>
              </span>
              {canManage && <VarianceTotal seconds={totalVariance} />}
            </>
          ) : (
            <>
              <span>
                {focusClock ? (
                  <>
                    {isLate ? "Atraso" : "Bloco"}{" "}
                    <strong>{isLate ? overtime : countdown}</strong>
                  </>
                ) : (
                  <>
                    Relógio <strong>{clock}</strong>
                  </>
                )}
              </span>
              <VarianceTotal seconds={totalVariance} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
