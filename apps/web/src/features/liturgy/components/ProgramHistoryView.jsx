"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ActionDialog } from "@/components/ui/ActionDialog";
import { useToast } from "@/components/ui/ToastProvider";
import {
  ChevronLeftIcon,
  CopyIcon,
  HistoryIcon,
  ListIcon,
} from "@/components/ui/icons";
import { formatDuration } from "../hooks/useLiturgyTimer";
import { copyProgramRun, getProgramHistory } from "../services/liturgyService";
import {
  describePeriod,
  describeStart,
  formatTimeOfDay,
  programHref,
  programTagOf,
} from "../utils/programFormat";
import pageStyles from "./ProgramView.module.css";
import styles from "./ProgramHistoryView.module.css";

const countBlocks = (count) => (count === 1 ? "1 bloco" : `${count} blocos`);

function describeVariance(seconds) {
  if (!Number.isFinite(seconds)) return { label: "Não realizado" };
  if (seconds === 0) return { label: "No horário" };
  const isLate = seconds > 0;
  return {
    amount: formatDuration(Math.abs(seconds)),
    label: isLate ? "atrasado" : "adiantado",
    tone: isLate ? "late" : "early",
  };
}

function Variance({ seconds, className = "" }) {
  const { amount, label, tone } = describeVariance(seconds);
  return (
    <span className={`${styles.variance} ${className}`} data-tone={tone}>
      {amount && <strong>{amount}</strong>}
      {label}
    </span>
  );
}

function RunCard({ run, showDate, canCopy, isBusy, onCopy }) {
  const start = describeStart(run.startedAt);
  const titleId = `run-${run.id}`;

  return (
    <article className={styles.runCard} aria-labelledby={titleId}>
      <header className={styles.runHeader}>
        <h2 id={titleId} className={styles.runPeriod}>
          {start.time} - {formatTimeOfDay(run.finishedAt)}
        </h2>
        {showDate && (
          <p className={styles.runDate}>{start.display.fullDateLabel}</p>
        )}
      </header>

      <div className={styles.runSummary}>
        <span>
          {countBlocks(run.blocks.length)} ·{" "}
          {formatDuration(run.plannedSeconds)} planejados
        </span>
        <span className={styles.runTotal}>
          Resumo final
          <Variance
            seconds={run.varianceSeconds}
            className={styles.runTotalValue}
          />
        </span>
      </div>

      <ol className={styles.runBlocks}>
        {run.blocks.map((block, index) => (
          <li
            key={block.id}
            className={styles.runBlock}
            data-skipped={block.varianceSeconds === null || undefined}
          >
            <span className={pageStyles.blockIndex} aria-hidden="true">
              {index + 1}
            </span>
            <span className={styles.runBlockInfo}>
              <span className={styles.runBlockTitle}>{block.title}</span>
              {(block.responsible || block.notes) && (
                <span className={styles.runBlockDetails}>
                  {[block.responsible, block.notes].filter(Boolean).join(" · ")}
                </span>
              )}
            </span>
            <span className={styles.runBlockTimes}>
              <span className={pageStyles.durationChip}>
                {formatDuration(block.durationSeconds)}
              </span>
              <Variance seconds={block.varianceSeconds} />
            </span>
          </li>
        ))}
      </ol>

      {canCopy && (
        <button
          type="button"
          className={styles.copyButton}
          disabled={isBusy}
          onClick={() => onCopy(run)}
        >
          <CopyIcon />
          Copiar planejamento
        </button>
      )}
    </article>
  );
}

export function ProgramHistoryView({ programId }) {
  const router = useRouter();
  const toast = useToast();
  const copyDialogRef = useRef(null);
  const [history, setHistory] = useState(null);
  const [error, setError] = useState("");
  const [pendingCopy, setPendingCopy] = useState(null);
  const [copyError, setCopyError] = useState("");
  const [isCopying, setIsCopying] = useState(false);

  useEffect(() => {
    let active = true;
    getProgramHistory(programId).then((res) => {
      if (!active) return;
      if (res.ok && res.data) setHistory(res.data);
      else setError(res.error || "Não foi possível carregar o histórico.");
    });
    return () => {
      active = false;
    };
  }, [programId]);

  const copy = async (run) => {
    setIsCopying(true);
    setCopyError("");
    const res = await copyProgramRun(programId, run.id);
    setIsCopying(false);
    if (!res.ok) return res.error || "Não foi possível copiar o planejamento.";
    router.push(programHref(programId));
    return "";
  };

  const handleCopy = async (run) => {
    if (history.program.blocks.length > 0) {
      setPendingCopy(run);
      setCopyError("");
      copyDialogRef.current?.showModal();
      return;
    }
    const failure = await copy(run);
    if (failure) toast.error(failure);
  };

  const confirmCopy = async (event) => {
    event.preventDefault();
    if (isCopying || !pendingCopy) return;
    const failure = await copy(pendingCopy);
    if (failure) setCopyError(failure);
    else copyDialogRef.current?.close("confirm");
  };

  const program = history?.program;
  const items = history?.items ?? [];
  const spansDays =
    Boolean(program) &&
    describeStart(program.startsAt).dateIso !==
      describeStart(program.endsAt).dateIso;
  const serverNowMs = history?.serverNow ? Date.parse(history.serverNow) : NaN;
  const isEnded =
    Boolean(program) && programTagOf(program, serverNowMs) === "FINISHED";
  const canCopy =
    Boolean(history?.canManage) && program?.status !== "LIVE" && !isEnded;

  return (
    <div className={pageStyles.page}>
      <header className={pageStyles.headingRow}>
        <Link
          href={programHref(programId)}
          className={pageStyles.backButton}
          aria-label="Voltar para o planejamento"
          title="Voltar para o planejamento"
        >
          <ChevronLeftIcon />
        </Link>
        <div className={pageStyles.heading}>
          <h1 className={pageStyles.title}>Histórico de programações</h1>
          {program && (
            <p className={pageStyles.subtitle}>
              {program.name} ·{" "}
              {describePeriod(program.startsAt, program.endsAt)}
            </p>
          )}
        </div>
      </header>

      {error ? (
        <div className={pageStyles.messageCard} role="alert">
          <p>{error}</p>
          <Link href="/liturgy" className={pageStyles.primaryButton}>
            Ver programações
          </Link>
        </div>
      ) : !history ? (
        <div className={pageStyles.loadingCard} aria-busy="true">
          Carregando histórico...
        </div>
      ) : items.length === 0 ? (
        <div className={pageStyles.messageCard}>
          <HistoryIcon className={styles.emptyIcon} />
          <p>
            Nenhuma programação feita ainda. Quando você encerrar uma, o resumo
            dela aparece aqui.
          </p>
        </div>
      ) : (
        <div className={styles.runList}>
          {items.map((run) => (
            <RunCard
              key={run.id}
              run={run}
              showDate={spansDays}
              canCopy={canCopy}
              isBusy={isCopying}
              onCopy={handleCopy}
            />
          ))}
        </div>
      )}

      <ActionDialog
        dialogRef={copyDialogRef}
        tone="warning"
        icon={<CopyIcon />}
        title="Substituir os blocos atuais?"
        subject={program?.name}
        facts={[
          {
            icon: <ListIcon />,
            text: `Os blocos planejados agora (${program?.blocks.length ?? 0}) dão lugar aos blocos desta programação (${pendingCopy?.blocks.length ?? 0})`,
          },
        ]}
        error={copyError}
        confirmLabel="Substituir"
        isBusy={isCopying}
        onConfirm={confirmCopy}
        onClose={() => {
          setPendingCopy(null);
          setCopyError("");
        }}
      />
    </div>
  );
}
