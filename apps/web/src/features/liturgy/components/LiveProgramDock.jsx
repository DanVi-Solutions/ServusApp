"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowRightIcon,
  ChevronDownIcon,
  CloseIcon,
  PauseIcon,
} from "@/components/ui/icons";
import {
  closeAnimatedRightDrawer,
  expandRightDrawer,
  isRightDrawerCollapsed,
  openRightDrawer,
} from "@/lib/rightDrawer";
import actionStyles from "@/components/ui/ActionDialog.module.css";
import { formatCountdown, useLiturgyTimer } from "../hooks/useLiturgyTimer";
import { useWatchedPrograms } from "../hooks/useWatchedPrograms";
import { programHref } from "../utils/programFormat";
import drawerStyles from "./LiturgyDrawer.module.css";
import { MarqueeText } from "./MarqueeText";
import { ProgramBlockList } from "./ProgramBlockList";
import styles from "./LiveProgramDock.module.css";

function isOutsideDialog(dialog, event) {
  const rect = dialog.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}

function describeBlockCount(count) {
  return count === 1 ? "1 bloco" : `${count} blocos`;
}

export function LiveProgramDock() {
  const { programs, serverOffsetMs } = useWatchedPrograms();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [selectedId, setSelectedId] = useState(null);
  const drawerRef = useRef(null);
  const titleId = useId();

  const program =
    programs.find((candidate) => candidate.id === selectedId) ??
    programs[0] ??
    null;
  const timer = useLiturgyTimer(program, serverOffsetMs);

  const openProgramId =
    pathname === "/liturgy" ? searchParams.get("programacao") : null;
  const isOnWatchedProgram = programs.some(
    (candidate) => candidate.id === openProgramId,
  );
  const isHidden = isOnWatchedProgram;
  const isVisible = Boolean(program) && !isHidden;

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!isVisible && dialog?.open) closeAnimatedRightDrawer(dialog);
  }, [isVisible]);

  if (!program) return null;

  const { blocks, activeBlock, activeIndex, nextBlock, remainingSeconds } =
    timer;
  const isPaused = program.timerStatus === "PAUSED";
  const countdown = activeBlock
    ? formatCountdown(Math.max(0, remainingSeconds))
    : "--:--";
  const tone =
    activeBlock && (timer.isWarning || remainingSeconds <= 0)
      ? "warning"
      : "normal";
  const currentTitle = activeBlock?.title ?? "Aguardando o primeiro bloco";
  const nextTitle = activeBlock
    ? (nextBlock?.title ?? "Fim da programação")
    : (blocks[0]?.title ?? "—");
  const detailsHref = programHref(program.id);

  const openDrawer = () => {
    if (isHidden) return;
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (dialog.open && isRightDrawerCollapsed(dialog)) {
      expandRightDrawer(dialog);
    } else {
      openRightDrawer(dialog);
    }
  };

  const closeDrawer = () => closeAnimatedRightDrawer(drawerRef.current);

  return (
    <>
      <div
        className={styles.spacer}
        data-hidden={isHidden ? "true" : undefined}
        aria-hidden="true"
      />

      <aside
        className={styles.bar}
        data-live-dock-bar={isHidden ? undefined : ""}
        data-hidden={isHidden ? "true" : undefined}
        aria-hidden={isHidden ? "true" : undefined}
        inert={isHidden || undefined}
        aria-label="Programação ao vivo"
      >
        <div className={styles.barInner}>
          <div className={styles.barProgram}>
            <span className={styles.liveBadge}>
              <span className={styles.liveDot} aria-hidden="true" />
              Ao vivo
            </span>
            {programs.length > 1 ? (
              <label className={styles.programSelect}>
                <span className="visually-hidden">Culto transmitido</span>
                <select
                  value={program.id}
                  onChange={(event) => setSelectedId(event.target.value)}
                >
                  {programs.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.name}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon aria-hidden="true" />
              </label>
            ) : (
              <MarqueeText className={styles.programName}>
                {program.name}
              </MarqueeText>
            )}
          </div>

          <div className={styles.barBlock} data-role="current">
            <span className={styles.barLabel}>Agora</span>
            <MarqueeText className={styles.barBlockTitle}>
              {currentTitle}
            </MarqueeText>
          </div>

          <p
            className={styles.barTimer}
            data-tone={tone}
            data-paused={isPaused || undefined}
            role="timer"
            aria-live="off"
          >
            <span className={styles.barTimerDigits}>{countdown}</span>
            {isPaused && (
              <span className={styles.pausedChip}>
                <PauseIcon aria-hidden="true" />
                Pausado
              </span>
            )}
          </p>

          <div className={styles.barBlock} data-role="next">
            <span className={styles.barLabel}>A seguir</span>
            <MarqueeText className={styles.barBlockTitle}>
              {nextTitle}
            </MarqueeText>
          </div>

          <Link href={detailsHref} className={styles.detailsButton}>
            Ver detalhes
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        </div>
      </aside>

      <button
        type="button"
        className={styles.edgeTab}
        tabIndex={isHidden ? -1 : 0}
        aria-hidden={isHidden ? "true" : undefined}
        data-hidden={isHidden ? "true" : undefined}
        aria-haspopup="dialog"
        aria-label={`Ao vivo: ${program.name}. Abrir a programação`}
        onClick={openDrawer}
      >
        <span className={styles.liveDot} aria-hidden="true" />
        <span className={styles.edgeTabText}>Ao vivo</span>
      </button>

      <dialog
        ref={drawerRef}
        data-side-drawer="right"
        data-own-edge-handle=""
        aria-labelledby={titleId}
        className={`${drawerStyles.drawer} ${styles.drawer}`}
        onCancel={(event) => {
          event.preventDefault();
          closeDrawer();
        }}
        onClick={(event) => {
          if (
            event.target === event.currentTarget &&
            isOutsideDialog(event.currentTarget, event)
          ) {
            closeDrawer();
          }
        }}
      >
        <header className={styles.drawerHeader}>
          <button
            type="button"
            aria-label="Fechar"
            className={actionStyles.closeButton}
            onClick={closeDrawer}
          >
            <CloseIcon />
          </button>
          <h2 id={titleId} className={styles.drawerTitle}>
            <span className={styles.liveDot} aria-hidden="true" />
            Ao vivo
          </h2>
        </header>

        <div className={styles.drawerBody}>
          {programs.length > 1 && (
            <div
              className={styles.programChips}
              role="radiogroup"
              aria-label="Culto transmitido"
            >
              {programs.map((candidate) => (
                <button
                  key={candidate.id}
                  type="button"
                  role="radio"
                  aria-checked={candidate.id === program.id}
                  className={styles.programChip}
                  onClick={() => setSelectedId(candidate.id)}
                >
                  {candidate.name}
                </button>
              ))}
            </div>
          )}

          <section
            className={styles.countdownCard}
            data-tone={tone}
            data-paused={isPaused || undefined}
            aria-label="Contagem regressiva"
          >
            <p className={styles.countdownProgram}>{program.name}</p>
            <p className={styles.countdownDigits} role="timer" aria-live="off">
              {countdown}
            </p>
            <p className={styles.countdownMeta}>
              {activeBlock
                ? `Bloco ${activeIndex + 1} de ${blocks.length}`
                : "Aguardando o primeiro bloco"}
              {isPaused && (
                <span className={styles.pausedChip}>
                  <PauseIcon aria-hidden="true" />
                  Pausado
                </span>
              )}
            </p>
          </section>

          <div className={styles.summary}>
            <div className={styles.summaryCard} data-role="current">
              <span className={styles.barLabel}>Agora</span>
              <MarqueeText className={styles.summaryTitle}>
                {currentTitle}
              </MarqueeText>
            </div>
            <span className={styles.summaryArrow} aria-hidden="true">
              <ArrowRightIcon />
            </span>
            <div className={styles.summaryCard}>
              <span className={styles.barLabel}>A seguir</span>
              <MarqueeText className={styles.summaryTitle}>
                {nextTitle}
              </MarqueeText>
            </div>
          </div>

          <div className={styles.listHeader}>
            <h3 className={styles.listTitle}>Programação</h3>
            <span className={styles.listMeta}>
              {describeBlockCount(blocks.length)}
            </span>
          </div>
          <ProgramBlockList blocks={blocks} activeIndex={activeIndex} />
        </div>

        <footer className={styles.drawerFooter}>
          <Link
            href={detailsHref}
            className={styles.drawerDetailsButton}
            onClick={closeDrawer}
          >
            Exibir mais detalhes
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        </footer>
      </dialog>
    </>
  );
}
