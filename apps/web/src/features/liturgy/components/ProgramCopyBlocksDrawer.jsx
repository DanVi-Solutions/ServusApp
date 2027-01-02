"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlertCircleIcon, CheckIcon } from "@/components/ui/icons";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import { formatDuration } from "../hooks/useLiturgyTimer";
import {
  copyProgramBlocks,
  getProgramHistory,
  listPrograms,
} from "../services/liturgyService";
import {
  describePeriod,
  describeStart,
  formatTimeOfDay,
  programTagOf,
} from "../utils/programFormat";
import { LiturgyDrawerFrame } from "./LiturgyDrawerFrame";
import styles from "./LiturgyDrawer.module.css";

function describeRunTab(run) {
  const start = describeStart(run.startedAt);
  return `${start.time} - ${formatTimeOfDay(run.finishedAt)}`;
}

function buildSourceOptions(program, historyItems) {
  const options = [];
  if (program?.blocks?.length > 0) {
    options.push({
      key: "current",
      runId: null,
      label: "Planejamento atual",
      blocks: program.blocks,
    });
  }
  (historyItems ?? []).forEach((run) => {
    if ((run.blocks?.length ?? 0) === 0) return;
    options.push({
      key: `run:${run.id}`,
      runId: run.id,
      label: describeRunTab(run),
      blocks: run.blocks,
    });
  });
  return options;
}

export function ProgramCopyBlocksDrawer({
  targetProgram = null,
  onCopied,
  onClose,
}) {
  const dialogRef = useRef(null);
  const copyModeGroupId = useId();

  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [historyByProgram, setHistoryByProgram] = useState({});
  const [loadingHistoryId, setLoadingHistoryId] = useState(null);
  const [historyErrorId, setHistoryErrorId] = useState(null);

  const [selectedSourceProgramId, setSelectedSourceProgramId] = useState(null);
  const [selectedSourceKey, setSelectedSourceKey] = useState(null);
  const [deselectedBlockIds, setDeselectedBlockIds] = useState([]);
  const [copyMode, setCopyMode] = useState("APPEND");
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const fetchHistory = useCallback(async (programId) => {
    if (!programId) return;
    setLoadingHistoryId(programId);
    setHistoryErrorId(null);
    const res = await getProgramHistory(programId);
    setLoadingHistoryId((current) => (current === programId ? null : current));
    if (res.ok && res.data) {
      setHistoryByProgram((prev) => ({
        ...prev,
        [programId]: res.data.items ?? [],
      }));
    } else {
      setHistoryErrorId(programId);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const res = await listPrograms();
      if (!active) return;
      if (res.ok && res.data) {
        setCatalog(res.data);
        setCatalogError("");
      } else {
        setCatalogError(
          res.error || "Não foi possível carregar as programações.",
        );
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [reloadNonce]);

  const serverNowMs = useMemo(() => {
    const parsed = Date.parse(catalog?.serverNow);
    return Number.isFinite(parsed) ? parsed : 0;
  }, [catalog?.serverNow]);

  const importSources = useMemo(() => {
    if (!catalog?.items) return [];
    const items = catalog.items.filter(
      (item) =>
        item.id !== targetProgram?.id &&
        ((item.blocks?.length ?? 0) > 0 || (item.runCount ?? 0) > 0),
    );
    return items.sort((a, b) => {
      const aEnded = programTagOf(a, serverNowMs) === "FINISHED" ? 1 : 0;
      const bEnded = programTagOf(b, serverNowMs) === "FINISHED" ? 1 : 0;
      return aEnded - bEnded;
    });
  }, [catalog, targetProgram?.id, serverNowMs]);

  const effectiveSourceProgram = useMemo(() => {
    if (selectedSourceProgramId) {
      return (
        importSources.find((item) => item.id === selectedSourceProgramId) ??
        null
      );
    }
    return importSources.length === 1 ? importSources[0] : null;
  }, [selectedSourceProgramId, importSources]);

  const effectiveSourceProgramId = effectiveSourceProgram?.id ?? null;
  const cachedHistory = effectiveSourceProgramId
    ? historyByProgram[effectiveSourceProgramId]
    : undefined;
  const shouldFetchHistory =
    Boolean(effectiveSourceProgramId) &&
    (effectiveSourceProgram?.runCount ?? 0) > 0 &&
    cachedHistory === undefined &&
    historyErrorId !== effectiveSourceProgramId;

  useEffect(() => {
    if (!shouldFetchHistory || !effectiveSourceProgramId) return undefined;
    let active = true;
    const loadHistory = async () => {
      setLoadingHistoryId(effectiveSourceProgramId);
      setHistoryErrorId(null);
      const res = await getProgramHistory(effectiveSourceProgramId);
      if (!active) return;
      setLoadingHistoryId((current) =>
        current === effectiveSourceProgramId ? null : current,
      );
      if (res.ok && res.data) {
        setHistoryByProgram((prev) => ({
          ...prev,
          [effectiveSourceProgramId]: res.data.items ?? [],
        }));
      } else {
        setHistoryErrorId(effectiveSourceProgramId);
      }
    };
    loadHistory();
    return () => {
      active = false;
    };
  }, [shouldFetchHistory, effectiveSourceProgramId]);

  const sourceOptions = useMemo(
    () => buildSourceOptions(effectiveSourceProgram, cachedHistory ?? []),
    [effectiveSourceProgram, cachedHistory],
  );

  const activeSourceOption = useMemo(() => {
    if (selectedSourceKey) {
      const match = sourceOptions.find(
        (option) => option.key === selectedSourceKey,
      );
      if (match) return match;
    }
    return sourceOptions[0] ?? null;
  }, [selectedSourceKey, sourceOptions]);

  const availableBlocks = useMemo(
    () => activeSourceOption?.blocks ?? [],
    [activeSourceOption],
  );

  const selectedBlockIds = useMemo(
    () =>
      availableBlocks
        .map((block) => block.id)
        .filter((id) => !deselectedBlockIds.includes(id)),
    [availableBlocks, deselectedBlockIds],
  );

  const canChooseReplace =
    (targetProgram?.blocks?.length ?? 0) > 0 &&
    targetProgram?.status !== "LIVE";
  const effectiveCopyMode = canChooseReplace ? copyMode : "APPEND";

  const hasMultipleSources = importSources.length > 1;
  const hasSelectedSource =
    hasMultipleSources && Boolean(effectiveSourceProgram);

  const handleSelectImportSource = (program) => {
    if (effectiveSourceProgram?.id === program.id) {
      if (!hasMultipleSources) return;
      setSelectedSourceProgramId(null);
      setSelectedSourceKey(null);
      setDeselectedBlockIds([]);
      setFormError("");
      return;
    }
    setSelectedSourceProgramId(program.id);
    setSelectedSourceKey(program.blocks.length > 0 ? "current" : null);
    setDeselectedBlockIds([]);
    setFormError("");
  };

  const handleSelectSourceOption = (option) => {
    if (activeSourceOption?.key === option.key) return;
    setSelectedSourceKey(option.key);
    setDeselectedBlockIds([]);
    setFormError("");
  };

  const toggleBlock = (blockId) => {
    setDeselectedBlockIds((prev) =>
      prev.includes(blockId)
        ? prev.filter((id) => id !== blockId)
        : [...prev, blockId],
    );
    if (formError) setFormError("");
  };

  const allBlocksSelected =
    availableBlocks.length > 0 &&
    selectedBlockIds.length === availableBlocks.length;

  const toggleAllBlocks = () => {
    setDeselectedBlockIds(
      allBlocksSelected ? availableBlocks.map((block) => block.id) : [],
    );
    if (formError) setFormError("");
  };

  const hasValidSelection =
    Boolean(targetProgram?.id) &&
    Boolean(effectiveSourceProgramId) &&
    Boolean(activeSourceOption) &&
    selectedBlockIds.length > 0;

  const selectedBlocksCount = selectedBlockIds.length;
  const submitLabel =
    selectedBlocksCount > 0
      ? selectedBlocksCount === 1
        ? "Copiar 1 bloco"
        : `Copiar ${selectedBlocksCount} blocos`
      : "Copiar blocos";

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSaving || !hasValidSelection) return;

    setIsSaving(true);
    setFormError("");
    const res = await copyProgramBlocks(targetProgram.id, {
      sourceProgramId: effectiveSourceProgramId,
      ...(activeSourceOption.runId
        ? { sourceRunId: activeSourceOption.runId }
        : {}),
      blockIds: selectedBlockIds,
      mode: effectiveCopyMode,
    });
    if (!res.ok || !res.data) {
      setIsSaving(false);
      setFormError(res.error || "Não foi possível copiar os blocos.");
      return;
    }
    onCopied?.(res.data);
    await closeDrawerAfterSave(dialogRef.current, {
      label: selectedBlocksCount === 1 ? "Bloco copiado" : "Blocos copiados",
    });
    setIsSaving(false);
  };

  const retryCatalog = () => {
    setCatalogError("");
    setCatalog(null);
    setReloadNonce((n) => n + 1);
  };

  const isCatalogLoading = !catalog && !catalogError;
  const isHistoryLoading =
    Boolean(effectiveSourceProgramId) &&
    loadingHistoryId === effectiveSourceProgramId;

  return (
    <LiturgyDrawerFrame
      dialogRef={dialogRef}
      title="Copiar blocos"
      subtitle={targetProgram?.name}
      isBusy={isSaving}
      submitLabel={submitLabel}
      submitDisabled={!hasValidSelection}
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      {isCatalogLoading ? (
        <div className={styles.copyStateBox} aria-busy="true">
          Carregando programações...
        </div>
      ) : catalogError ? (
        <div className={styles.copyStateBox} role="alert">
          <p>{catalogError}</p>
          <button
            type="button"
            className={styles.copyToolbarButton}
            onClick={retryCatalog}
          >
            Tentar novamente
          </button>
        </div>
      ) : importSources.length === 0 ? (
        <div className={styles.copyStateBox}>
          Nenhuma outra programação com blocos ou histórico está disponível para
          copiar agora.
        </div>
      ) : (
        <fieldset className={styles.fieldGroup}>
          <legend className={styles.fieldLabel}>Outras programações</legend>
          <ul
            className={styles.copySourceList}
            data-has-selection={hasSelectedSource || undefined}
          >
            {importSources.map((item) => {
              const { display } = describeStart(item.startsAt);
              const isSelected = effectiveSourceProgram?.id === item.id;
              const isCollapsed = hasSelectedSource && !isSelected;
              const tag = programTagOf(item, serverNowMs);
              return (
                <li
                  key={item.id}
                  className={styles.copySourceItem}
                  data-collapsed={isCollapsed || undefined}
                  aria-hidden={isCollapsed || undefined}
                >
                  <div className={styles.copySourceItemInner}>
                    <button
                      type="button"
                      className={styles.optionCard}
                      aria-pressed={isSelected}
                      tabIndex={isCollapsed ? -1 : undefined}
                      onClick={() => handleSelectImportSource(item)}
                    >
                      <span className={styles.dateBadge} aria-hidden="true">
                        <span className={styles.dateWeekday}>
                          {display.weekdayShort}
                        </span>
                        <span className={styles.dateDay}>{display.day}</span>
                        <span className={styles.dateMonth}>
                          {display.monthShort}
                        </span>
                      </span>
                      <span className={styles.optionText}>
                        <span className={styles.optionTitle}>{item.name}</span>
                        <span className={styles.optionMeta}>
                          {describePeriod(item.startsAt, item.endsAt)}
                        </span>
                      </span>
                      {tag === "FINISHED" && (
                        <span className={styles.optionPill}>Encerrado</span>
                      )}
                      {tag === "LIVE" && (
                        <span className={styles.optionPill} data-status="LIVE">
                          Ao vivo
                        </span>
                      )}
                      {isSelected && (
                        <span className={styles.optionCheck} aria-hidden="true">
                          <CheckIcon />
                        </span>
                      )}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}

      {!isCatalogLoading && !catalogError && effectiveSourceProgram && (
        <div className={styles.copyDetailsSection}>
          {isHistoryLoading && sourceOptions.length === 0 ? (
            <div className={styles.copyStateBox} aria-busy="true">
              Carregando histórico da programação...
            </div>
          ) : historyErrorId === effectiveSourceProgram.id &&
            sourceOptions.length === 0 ? (
            <div className={styles.copyStateBox} role="alert">
              <p>Não foi possível carregar o histórico desta programação.</p>
              <button
                type="button"
                className={styles.copyToolbarButton}
                onClick={() => fetchHistory(effectiveSourceProgram.id)}
              >
                Tentar novamente
              </button>
            </div>
          ) : sourceOptions.length > 0 ? (
            <>
              {sourceOptions.length > 1 && (
                <div className={styles.fieldGroup}>
                  <span className={styles.fieldLabel}>Momentos</span>
                  <div className={styles.copySourceTabs}>
                    {sourceOptions.map((option) => (
                      <button
                        key={option.key}
                        type="button"
                        className={styles.copySourceTab}
                        aria-pressed={activeSourceOption?.key === option.key}
                        onClick={() => handleSelectSourceOption(option)}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <fieldset className={styles.fieldGroup}>
                <div className={styles.fieldLabelRow}>
                  <legend className={styles.fieldLabel}>Blocos</legend>
                  <button
                    type="button"
                    className={styles.copyToolbarButton}
                    onClick={toggleAllBlocks}
                  >
                    {allBlocksSelected ? "Desmarcar todos" : "Selecionar todos"}
                  </button>
                </div>
                <ul className={styles.copyBlockList}>
                  {availableBlocks.map((block, index) => {
                    const isChecked = selectedBlockIds.includes(block.id);
                    return (
                      <li key={block.id}>
                        <label className={styles.copyBlockRow}>
                          <input
                            type="checkbox"
                            className={styles.copyBlockCheckbox}
                            checked={isChecked}
                            onChange={() => toggleBlock(block.id)}
                          />
                          <span className={styles.copyBlockIndex}>
                            {index + 1}
                          </span>
                          <span className={styles.copyBlockInfo}>
                            <span className={styles.copyBlockTitle}>
                              {block.title}
                            </span>
                            {(block.responsible || block.notes) && (
                              <span className={styles.copyBlockDetails}>
                                {[block.responsible, block.notes]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            )}
                          </span>
                          <span className={styles.copyBlockDuration}>
                            {formatDuration(block.durationSeconds)}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </fieldset>
            </>
          ) : (
            <div className={styles.copyStateBox}>
              Esta programação ainda não tem blocos para copiar.
            </div>
          )}
        </div>
      )}

      {canChooseReplace && (
        <fieldset
          className={styles.fieldGroup}
          aria-labelledby={copyModeGroupId}
        >
          <legend id={copyModeGroupId} className={styles.fieldLabel}>
            Como inserir no destino
          </legend>
          <div className={styles.segmented}>
            <button
              type="button"
              className={styles.segment}
              aria-pressed={copyMode === "APPEND"}
              onClick={() => setCopyMode("APPEND")}
            >
              Adicionar ao final
            </button>
            <button
              type="button"
              className={styles.segment}
              aria-pressed={copyMode === "REPLACE"}
              onClick={() => setCopyMode("REPLACE")}
            >
              Substituir atuais
            </button>
          </div>
        </fieldset>
      )}

      {formError && (
        <p className={styles.fieldHint} data-error role="alert">
          <AlertCircleIcon
            style={{ width: 14, height: 14, verticalAlign: "-2px" }}
          />{" "}
          {formError}
        </p>
      )}
    </LiturgyDrawerFrame>
  );
}
