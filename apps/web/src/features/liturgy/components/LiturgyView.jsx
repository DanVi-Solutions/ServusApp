"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useToast } from "@/components/ui/ToastProvider";
import { getRoleLabel } from "@/lib/roles";
import {
  computeServerOffsetMs,
  formatCountdown,
  formatDuration,
  useLiturgyTimer,
} from "../hooks/useLiturgyTimer";
import {
  controlLiturgyTimer,
  createLiturgyBlock,
  deleteLiturgyBlock,
  getPublicLiturgyStreamUrl,
  listLiturgies,
  listLiturgyViewers,
  reorderLiturgyBlocks,
  setLiturgyViewerAccess,
  updateLiturgyBlock,
  updateLiturgySettings,
} from "../services/liturgyService";
import styles from "./LiturgyView.module.css";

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

export function LiturgyView() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [canManage, setCanManage] = useState(false);
  const [canAuthorizeViewers, setCanAuthorizeViewers] = useState(false);
  const [viewers, setViewers] = useState([]);
  const [viewerSearch, setViewerSearch] = useState("");
  const [updatingViewerId, setUpdatingViewerId] = useState("");
  const [schedules, setSchedules] = useState([]);
  const [selectedScheduleId, setSelectedScheduleId] = useState("");
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [busy, setBusy] = useState(false);
  const [streamConnected, setStreamConnected] = useState(false);

  const [newTitle, setNewTitle] = useState("");
  const [newMinutes, setNewMinutes] = useState("10");
  const [newResponsible, setNewResponsible] = useState("");
  const [newNotes, setNewNotes] = useState("");

  const [editingBlockId, setEditingBlockId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editMinutes, setEditMinutes] = useState("10");
  const [editResponsible, setEditResponsible] = useState("");
  const [editNotes, setEditNotes] = useState("");

  useEffect(() => {
    let active = true;

    async function fetchInitial() {
      const res = await listLiturgies();
      if (!active) return;

      if (!res.ok || !res.data) {
        setError(res.error || "Não foi possível carregar as liturgias.");
        setLoading(false);
        return;
      }

      const canAuthorize = Boolean(res.data.canAuthorizeViewers);
      setCanManage(Boolean(res.data.canManage));
      setCanAuthorizeViewers(canAuthorize);
      setSchedules(res.data.schedules ?? []);
      setServerOffsetMs(computeServerOffsetMs(res.data.serverNow));
      setSelectedScheduleId((prev) => {
        const list = res.data.schedules ?? [];
        if (prev && list.some((item) => item.id === prev)) return prev;
        return list[0]?.id ?? "";
      });
      setLoading(false);

      if (canAuthorize) {
        const viewersRes = await listLiturgyViewers();
        if (active && viewersRes.ok && Array.isArray(viewersRes.data)) {
          setViewers(viewersRes.data);
        }
      }
    }

    fetchInitial();

    return () => {
      active = false;
    };
  }, []);

  const selectedSchedule = useMemo(
    () => schedules.find((item) => item.id === selectedScheduleId) ?? null,
    [schedules, selectedScheduleId]
  );

  const applyDetailUpdate = useCallback((detailData) => {
    if (!detailData?.schedule?.id) return;
    if (detailData.serverNow) {
      setServerOffsetMs(computeServerOffsetMs(detailData.serverNow));
    }
    setSchedules((prev) =>
      prev.map((item) =>
        item.id === detailData.schedule.id
          ? { ...item, liturgy: detailData.liturgy ?? null }
          : item
      )
    );
  }, []);

  const selectedScheduleIdForStream = selectedSchedule?.id ?? "";
  const isSelectedPublished = Boolean(selectedSchedule?.liturgy?.published);

  useEffect(() => {
    if (!selectedScheduleIdForStream || !isSelectedPublished) {
      return undefined;
    }

    const url = getPublicLiturgyStreamUrl(selectedScheduleIdForStream);
    const source = new EventSource(url);

    const handlePayload = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        applyDetailUpdate(parsed);
      } catch {
        // Ignore malformed SSE payload
      }
    };

    source.onopen = () => setStreamConnected(true);
    source.onerror = () => setStreamConnected(false);
    source.addEventListener("snapshot", handlePayload);
    source.addEventListener("update", handlePayload);

    return () => {
      source.close();
    };
  }, [selectedScheduleIdForStream, isSelectedPublished, applyDetailUpdate]);

  const isStreamActive = isSelectedPublished && streamConnected;

  const liturgy = selectedSchedule?.liturgy ?? null;
  const {
    blocks,
    activeBlock,
    activeIndex,
    remainingSeconds,
    isOvertime,
    progressPercent,
    totalPlannedSeconds,
  } = useLiturgyTimer(liturgy, serverOffsetMs);

  async function runAction(fn, successMessage = "") {
    setBusy(true);
    setError("");
    const res = await fn();
    setBusy(false);

    if (!res.ok || !res.data) {
      const msg = res.error || "Não foi possível concluir a ação.";
      setError(msg);
      showToast?.(msg, { tone: "error" });
      return false;
    }

    applyDetailUpdate(res.data);
    if (successMessage) {
      showToast?.(successMessage, { tone: "success" });
    }
    return true;
  }

  async function handleAddBlock(event) {
    event.preventDefault();
    if (!selectedSchedule) return;
    const minutesNum = Number(newMinutes);
    if (!newTitle.trim() || !Number.isFinite(minutesNum) || minutesNum < 0.5) {
      setError("Informe o título do bloco e uma duração de pelo menos 0.5 minuto.");
      return;
    }
    const ok = await runAction(
      () =>
        createLiturgyBlock(selectedSchedule.id, {
          title: newTitle.trim(),
          durationSeconds: Math.round(minutesNum * 60),
          responsible: newResponsible.trim() || null,
          notes: newNotes.trim() || null,
        }),
      "Bloco adicionado à liturgia."
    );
    if (ok) {
      setNewTitle("");
      setNewMinutes("10");
      setNewResponsible("");
      setNewNotes("");
    }
  }

  function startEditBlock(block) {
    setEditingBlockId(block.id);
    setEditTitle(block.title);
    setEditMinutes(String(Math.round((block.durationSeconds / 60) * 10) / 10));
    setEditResponsible(block.responsible || "");
    setEditNotes(block.notes || "");
  }

  async function handleSaveBlockEdit(blockId) {
    if (!selectedSchedule) return;
    const minutesNum = Number(editMinutes);
    if (!editTitle.trim() || !Number.isFinite(minutesNum) || minutesNum < 0.5) {
      setError("Informe título e duração válida (mínimo 0.5 min).");
      return;
    }
    const ok = await runAction(
      () =>
        updateLiturgyBlock(selectedSchedule.id, blockId, {
          title: editTitle.trim(),
          durationSeconds: Math.round(minutesNum * 60),
          responsible: editResponsible.trim() || null,
          notes: editNotes.trim() || null,
        }),
      "Bloco atualizado."
    );
    if (ok) {
      setEditingBlockId(null);
    }
  }

  async function handleMoveBlock(index, direction) {
    if (!selectedSchedule) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= blocks.length) return;
    const reordered = [...blocks];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    await runAction(() =>
      reorderLiturgyBlocks(
        selectedSchedule.id,
        reordered.map((b) => b.id)
      )
    );
  }

  async function handleToggleViewerAccess(viewer) {
    setUpdatingViewerId(viewer.id);
    const nextAllowed = !viewer.canViewLiturgy;
    const res = await setLiturgyViewerAccess(viewer.id, nextAllowed);
    setUpdatingViewerId("");

    if (!res.ok || !res.data) {
      const msg = res.error || "Não foi possível atualizar a autorização.";
      setError(msg);
      showToast?.(msg, { tone: "error" });
      return;
    }

    setViewers((prev) =>
      prev.map((item) =>
        item.id === viewer.id
          ? { ...item, canViewLiturgy: Boolean(res.data.canViewLiturgy) }
          : item
      )
    );
    showToast?.(
      nextAllowed
        ? `${viewer.name} autorizado(a) no modo espectador.`
        : `Acesso de ${viewer.name} ao modo espectador revogado.`,
      { tone: "success" }
    );
  }

  const filteredViewers = useMemo(() => {
    const q = viewerSearch.trim().toLowerCase();
    if (!q) return viewers;
    return viewers.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        (v.username && v.username.toLowerCase().includes(q)) ||
        v.departments.some((d) => d.name.toLowerCase().includes(q))
    );
  }, [viewers, viewerSearch]);

  const timerStatus = liturgy?.timerStatus ?? "IDLE";
  const isRunning = timerStatus === "RUNNING";
  const isPaused = timerStatus === "PAUSED";
  const isFinished = timerStatus === "FINISHED";

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <h1 className={styles.title}>Liturgia do Culto</h1>
          <p className={styles.subtitle}>
            Acompanhe cada bloco e o timer em tempo real.
          </p>
        </div>

        <div className={styles.headerActions}>
          <span
            className={`${styles.roleBadge} ${
              canManage ? styles.roleBadgeProgrammer : ""
            }`}
          >
            {canManage ? "Modo Programador" : "Modo Espectador"}
          </span>
          {selectedSchedule?.liturgy?.published && canManage && (
            <Link
              href={`/liturgia/palco?culto=${encodeURIComponent(selectedSchedule.id)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.btn}
              style={{ textDecoration: "none" }}
            >
              Tela do palco
            </Link>
          )}
        </div>
      </header>

      {error && <div className={styles.errorBanner}>{error}</div>}

      {loading ? (
        <div className={styles.emptyState}>Carregando liturgias...</div>
      ) : schedules.length === 0 ? (
        <div className={styles.emptyState}>
          {canManage
            ? "Nenhum culto futuro encontrado. Crie uma escala na aba Escala do mês ou Cultos modelos."
            : "Nenhuma liturgia publicada no momento."}
        </div>
      ) : (
        <div className={styles.layout}>
          <aside className={styles.sidebarCard}>
            <h2 className={styles.sectionHeading}>Cultos ({schedules.length})</h2>
            <div className={styles.scheduleList}>
              {schedules.map((item) => {
                const isSelected = item.id === selectedScheduleId;
                const itemStatus = item.liturgy?.timerStatus;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`${styles.scheduleItem} ${
                      isSelected ? styles.scheduleItemActive : ""
                    }`}
                    onClick={() => {
                      setSelectedScheduleId(item.id);
                      setEditingBlockId(null);
                    }}
                  >
                    <span className={styles.scheduleItemName}>{item.name}</span>
                    <span className={styles.scheduleItemMeta}>
                      <span>{formatServiceDate(item.scheduleAt)}</span>
                      {itemStatus === "RUNNING" ? (
                        <span
                          className={`${styles.statusPill} ${styles.statusPillLive}`}
                        >
                          Ao vivo
                        </span>
                      ) : item.liturgy?.published ? (
                        <span
                          className={`${styles.statusPill} ${styles.statusPillPublished}`}
                        >
                          Publicada
                        </span>
                      ) : (
                        <span className={styles.statusPill}>Rascunho</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          <section className={styles.mainColumn}>
            {selectedSchedule && (
              <>
                <div className={styles.timerCard}>
                  <div className={styles.timerTopBar}>
                    <div className={styles.serviceInfo}>
                      <h2 className={styles.serviceName}>
                        {selectedSchedule.name}
                      </h2>
                      <span className={styles.serviceDate}>
                        {formatServiceDate(selectedSchedule.scheduleAt)} · Total
                        planejado: {formatDuration(totalPlannedSeconds)}
                        {isStreamActive ? " · Sincronizado ao vivo" : ""}
                      </span>
                    </div>

                    {canManage && (
                      <button
                        type="button"
                        disabled={busy}
                        className={`${styles.btn} ${
                          liturgy?.published ? "" : styles.btnPrimary
                        }`}
                        onClick={() =>
                          runAction(
                            () =>
                              updateLiturgySettings(selectedSchedule.id, {
                                published: !liturgy?.published,
                              }),
                            liturgy?.published
                              ? "Liturgia movida para rascunho."
                              : "Liturgia publicada para espectadores!"
                          )
                        }
                      >
                        {liturgy?.published
                          ? "Ocultar (Rascunho)"
                          : "Publicar para espectadores"}
                      </button>
                    )}
                  </div>

                  <div className={styles.timerDisplay}>
                    <span className={styles.activeBlockLabel}>
                      {isRunning
                        ? `Bloco atual (${activeIndex + 1}/${blocks.length}) · Em andamento`
                        : isPaused && activeBlock
                          ? `Bloco atual (${activeIndex + 1}/${blocks.length}) · Pausado`
                          : isFinished
                            ? "Culto encerrado"
                            : "Aguardando início"}
                    </span>

                    <h3 className={styles.activeBlockTitle}>
                      {activeBlock
                        ? activeBlock.title
                        : isFinished
                          ? "Todos os blocos concluídos"
                          : blocks[0]
                            ? `Próximo: ${blocks[0].title}`
                            : "Sem blocos cadastrados"}
                    </h3>

                    {activeBlock && (activeBlock.responsible || activeBlock.notes) && (
                      <p className={styles.activeBlockMeta}>
                        {[activeBlock.responsible, activeBlock.notes]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}

                    <div
                      className={`${styles.clockValue} ${
                        isOvertime ? styles.clockOvertime : ""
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
                  </div>

                  {canManage && blocks.length > 0 && (
                    <div className={styles.controlsRow}>
                      {!isRunning ? (
                        <button
                          type="button"
                          disabled={busy}
                          className={`${styles.btn} ${styles.btnPrimary}`}
                          onClick={() =>
                            runAction(() =>
                              controlLiturgyTimer(selectedSchedule.id, {
                                action: isPaused && activeBlock ? "RESUME" : "START",
                              })
                            )
                          }
                        >
                          {isPaused && activeBlock ? "Retomar" : "Iniciar culto"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          className={`${styles.btn} ${styles.btnPrimary}`}
                          onClick={() =>
                            runAction(() =>
                              controlLiturgyTimer(selectedSchedule.id, {
                                action: "PAUSE",
                              })
                            )
                          }
                        >
                          Pausar
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busy || activeIndex <= 0}
                        className={styles.btn}
                        onClick={() =>
                          runAction(() =>
                            controlLiturgyTimer(selectedSchedule.id, {
                              action: "PREVIOUS",
                            })
                          )
                        }
                      >
                        Bloco anterior
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        className={styles.btn}
                        onClick={() =>
                          runAction(() =>
                            controlLiturgyTimer(selectedSchedule.id, {
                              action: "NEXT",
                            })
                          )
                        }
                      >
                        Próximo bloco
                      </button>

                      <button
                        type="button"
                        disabled={busy || !activeBlock}
                        className={styles.btn}
                        onClick={() =>
                          runAction(() =>
                            controlLiturgyTimer(selectedSchedule.id, {
                              action: "ADJUST",
                              deltaSeconds: -60,
                            })
                          )
                        }
                      >
                        -1 min
                      </button>

                      <button
                        type="button"
                        disabled={busy || !activeBlock}
                        className={styles.btn}
                        onClick={() =>
                          runAction(() =>
                            controlLiturgyTimer(selectedSchedule.id, {
                              action: "ADJUST",
                              deltaSeconds: 60,
                            })
                          )
                        }
                      >
                        +1 min
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        className={styles.btn}
                        onClick={() =>
                          runAction(() =>
                            controlLiturgyTimer(selectedSchedule.id, {
                              action: "RESET",
                            })
                          )
                        }
                      >
                        Reiniciar
                      </button>
                    </div>
                  )}
                </div>

                <div className={styles.blocksCard}>
                  <div className={styles.blocksHeader}>
                    <h3 className={styles.sectionHeading}>
                      Blocos do culto ({blocks.length})
                    </h3>
                  </div>

                  {blocks.length === 0 ? (
                    <div className={styles.emptyState}>
                      {canManage
                        ? "Nenhum bloco adicionado ainda. Use o formulário abaixo para montar a liturgia."
                        : "Nenhum bloco cadastrado nesta liturgia."}
                    </div>
                  ) : (
                    <div className={styles.blockList}>
                      {blocks.map((block, index) => {
                        const isActive = block.id === liturgy?.activeBlockId;
                        const isDone =
                          isFinished || (activeIndex >= 0 && index < activeIndex);
                        const isEditing = editingBlockId === block.id;

                        if (isEditing && canManage) {
                          return (
                            <div key={block.id} className={styles.formGrid}>
                              <input
                                className={styles.input}
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                placeholder="Título do bloco"
                              />
                              <input
                                className={styles.input}
                                type="number"
                                min="0.5"
                                step="0.5"
                                value={editMinutes}
                                onChange={(e) => setEditMinutes(e.target.value)}
                                placeholder="Minutos"
                              />
                              <input
                                className={styles.input}
                                value={editResponsible}
                                onChange={(e) =>
                                  setEditResponsible(e.target.value)
                                }
                                placeholder="Responsável (opcional)"
                              />
                              <input
                                className={`${styles.input} ${styles.notesInput}`}
                                value={editNotes}
                                onChange={(e) => setEditNotes(e.target.value)}
                                placeholder="Observações (opcional)"
                              />
                              <div className={styles.formActions}>
                                <button
                                  type="button"
                                  className={`${styles.btn} ${styles.btnSmall}`}
                                  onClick={() => setEditingBlockId(null)}
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSmall}`}
                                  onClick={() => handleSaveBlockEdit(block.id)}
                                >
                                  Salvar
                                </button>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={block.id}
                            className={`${styles.blockRow} ${
                              isActive ? styles.blockRowActive : ""
                            } ${isDone ? styles.blockRowDone : ""}`}
                          >
                            <div className={styles.blockMain}>
                              <span className={styles.blockIndex}>
                                {index + 1}
                              </span>
                              <div className={styles.blockInfo}>
                                <span className={styles.blockTitle}>
                                  {block.title}
                                </span>
                                {(block.responsible || block.notes) && (
                                  <span className={styles.blockDetails}>
                                    {[block.responsible, block.notes]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className={styles.blockRight}>
                              <span className={styles.durationTag}>
                                {formatDuration(block.durationSeconds)}
                              </span>

                              {canManage && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy || isActive}
                                    className={`${styles.btn} ${styles.btnSmall}`}
                                    onClick={() =>
                                      runAction(() =>
                                        controlLiturgyTimer(
                                          selectedSchedule.id,
                                          {
                                            action: "SELECT",
                                            blockId: block.id,
                                          }
                                        )
                                      )
                                    }
                                  >
                                    {isActive ? "Ativo" : "Ir"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy || index === 0}
                                    className={`${styles.btn} ${styles.btnSmall}`}
                                    onClick={() => handleMoveBlock(index, -1)}
                                    title="Mover para cima"
                                  >
                                    ↑
                                  </button>
                                  <button
                                    type="button"
                                    disabled={
                                      busy || index === blocks.length - 1
                                    }
                                    className={`${styles.btn} ${styles.btnSmall}`}
                                    onClick={() => handleMoveBlock(index, 1)}
                                    title="Mover para baixo"
                                  >
                                    ↓
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    className={`${styles.btn} ${styles.btnSmall}`}
                                    onClick={() => startEditBlock(block)}
                                  >
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    className={`${styles.btn} ${styles.btnDanger} ${styles.btnSmall}`}
                                    onClick={() =>
                                      runAction(
                                        () =>
                                          deleteLiturgyBlock(
                                            selectedSchedule.id,
                                            block.id
                                          ),
                                        "Bloco removido."
                                      )
                                    }
                                  >
                                    Excluir
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {canManage && (
                    <form className={styles.formGrid} onSubmit={handleAddBlock}>
                      <input
                        className={styles.input}
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        placeholder="Novo bloco (ex.: Louvor, Palavra, Avisos)"
                        required
                      />
                      <input
                        className={styles.input}
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={newMinutes}
                        onChange={(e) => setNewMinutes(e.target.value)}
                        placeholder="Minutos"
                        required
                      />
                      <input
                        className={styles.input}
                        value={newResponsible}
                        onChange={(e) => setNewResponsible(e.target.value)}
                        placeholder="Responsável (opcional)"
                      />
                      <input
                        className={`${styles.input} ${styles.notesInput}`}
                        value={newNotes}
                        onChange={(e) => setNewNotes(e.target.value)}
                        placeholder="Observações do bloco (opcional)"
                      />
                      <div className={styles.formActions}>
                        <button
                          type="submit"
                          disabled={busy}
                          className={`${styles.btn} ${styles.btnPrimary}`}
                        >
                          Adicionar bloco
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {!loading && canAuthorizeViewers && (
        <section className={styles.viewersCard}>
          <div className={styles.blocksHeader}>
            <h2 className={styles.sectionHeading}>
              Espectadores autorizados ({viewers.filter((v) => v.canViewLiturgy).length})
            </h2>
            <span className={styles.serviceDate}>
              Apenas desenvolvedores, administradores e líderes gerais podem autorizar
            </span>
          </div>

          <input
            className={styles.input}
            value={viewerSearch}
            onChange={(e) => setViewerSearch(e.target.value)}
            placeholder="Buscar pessoa por nome, @usuário ou ministério..."
          />

          {filteredViewers.length === 0 ? (
            <div className={styles.emptyState}>
              Nenhuma pessoa encontrada para autorizar.
            </div>
          ) : (
            <div className={styles.viewersList}>
              {filteredViewers.map((viewer) => {
                const ministriesText = viewer.departments
                  .map((d) => d.name)
                  .join(", ");
                const isUpdating = updatingViewerId === viewer.id;
                return (
                  <div key={viewer.id} className={styles.viewerRow}>
                    <div className={styles.viewerInfo}>
                      <span className={styles.viewerName}>
                        {viewer.name}
                        {viewer.username ? ` (@${viewer.username})` : ""}
                      </span>
                      <span className={styles.viewerMeta}>
                        {getRoleLabel(viewer.role)}
                        {ministriesText ? ` · ${ministriesText}` : ""}
                      </span>
                    </div>

                    {viewer.isProgrammerByDepartment ? (
                      <span
                        className={`${styles.statusPill} ${styles.statusPillPublished}`}
                      >
                        Programador (Produção)
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isUpdating}
                        className={`${styles.btn} ${styles.btnSmall} ${
                          viewer.canViewLiturgy ? styles.btnDanger : styles.btnPrimary
                        }`}
                        onClick={() => handleToggleViewerAccess(viewer)}
                      >
                        {isUpdating
                          ? "Salvando..."
                          : viewer.canViewLiturgy
                            ? "Revogar acesso"
                            : "Autorizar espectador"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
