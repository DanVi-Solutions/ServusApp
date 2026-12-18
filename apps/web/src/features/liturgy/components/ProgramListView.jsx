"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { usePrivateWorkspace } from "@/components/layout/PrivateWorkspaceContext";
import { ActionDialog } from "@/components/ui/ActionDialog";
import { QuickActions } from "@/components/ui/QuickActions";
import { useToast } from "@/components/ui/ToastProvider";
import {
  ClockIcon,
  ListIcon,
  MonitorIcon,
  PlusIcon,
  TrashIcon,
} from "@/components/ui/icons";
import { isAdmin } from "@/lib/roles";
import { formatDuration } from "../hooks/useLiturgyTimer";
import { deleteProgram, listPrograms } from "../services/liturgyService";
import {
  PROGRAM_STATUS_LABELS,
  describePeriod,
  programHref,
  programTagOf,
} from "../utils/programFormat";
import { ScreenMonitorBadge } from "./ScreenMonitorBadge";
import styles from "./LiturgyPages.module.css";

const REFRESH_INTERVAL_MS = 15000;

export function ProgramListView() {
  const { openWorkspaceDrawer, currentUser, departments, syncVersion } =
    usePrivateWorkspace();
  const toast = useToast();
  const deleteDialogRef = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const refresh = useCallback(async () => {
    const res = await listPrograms();
    if (res.ok && res.data) {
      setData(res.data);
      setError("");
    } else {
      setError(res.error || "Não foi possível carregar as programações.");
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(refresh, 0);
    const interval = window.setInterval(refresh, REFRESH_INTERVAL_MS);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, [refresh, syncVersion]);

  const items = data?.items ?? [];
  const canManage = Boolean(data?.canManage);
  const userIsAdmin = isAdmin(currentUser);
  const hasLiturgyDepartment =
    typeof data?.hasLiturgyDepartment === "boolean"
      ? data.hasLiturgyDepartment
      : departments.some((dept) => Boolean(dept?.hasLiturgy));
  const canCreateProgram = canManage && hasLiturgyDepartment;
  const serverNowMs = Date.parse(data?.serverNow);

  const { orderedPrograms, firstPastIndex } = useMemo(() => {
    const list = data?.items ?? [];
    const live = [];
    const upcoming = [];
    const ended = [];
    for (const program of list) {
      const tag = programTagOf(program, serverNowMs);
      if (tag === "LIVE") {
        live.push(program);
      } else if (tag === "FINISHED") {
        ended.push(program);
      } else {
        upcoming.push(program);
      }
    }
    const activeCount = live.length + upcoming.length;
    return {
      orderedPrograms: [...live, ...upcoming, ...ended],
      firstPastIndex: ended.length > 0 ? activeCount : Infinity,
    };
  }, [data?.items, serverNowMs]);

  const openDelete = (program) => {
    const dialog = deleteDialogRef.current;
    if (!dialog || dialog.open) return;
    setPendingDelete(program);
    setDeleteError("");
    dialog.showModal();
  };

  const handleDeleteConfirm = async (event) => {
    event.preventDefault();
    if (isDeleting || !pendingDelete) return;
    setIsDeleting(true);
    setDeleteError("");
    const res = await deleteProgram(pendingDelete.id);
    setIsDeleting(false);
    if (!res.ok) {
      setDeleteError(res.error || "Não foi possível excluir a programação.");
      return;
    }
    const name = pendingDelete.name;
    deleteDialogRef.current?.close("confirm");
    toast.success(`Programação de "${name}" excluída.`);
    refresh();
  };

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headerLead}>
          <h1 className={styles.pageTitle}>Programação</h1>
          <p className={styles.pageSubtitle}>
            {canManage
              ? "Monte a programação de cada culto e conduza o tempo ao vivo nas telas de retorno."
              : "Acompanhe em tempo real a programação dos cultos compartilhados com você."}
          </p>
        </div>

        {canCreateProgram && (
          <QuickActions>
            <button
              type="button"
              data-tone="primary"
              className={styles.createButton}
              onClick={() =>
                openWorkspaceDrawer("program-create", { onCreated: refresh })
              }
            >
              <PlusIcon />
              <span>Programar um Culto</span>
            </button>
          </QuickActions>
        )}
      </header>

      {!data && !error ? (
        <div className={styles.grid} aria-hidden="true">
          <div className={styles.skeletonCard} />
          <div className={styles.skeletonCard} />
        </div>
      ) : error && items.length === 0 ? (
        <div className={styles.restrictedCard} role="alert">
          <p className={styles.restrictedTitle}>{error}</p>
          <button
            type="button"
            className={styles.createButton}
            onClick={refresh}
          >
            Tentar novamente
          </button>
        </div>
      ) : userIsAdmin && !hasLiturgyDepartment ? (
        <section
          className={styles.emptyState}
          aria-label="Nenhum ministério configurado"
        >
          <span className={styles.emptyIconBadge} aria-hidden="true">
            <ClockIcon />
          </span>
          <h2 className={styles.emptyTitle}>
            Nenhum ministério gerencia a programação ainda
          </h2>
          <p className={styles.emptyDesc}>
            Ative a opção <strong>Gerenciar a programação dos cultos</strong> ao
            criar ou editar um ministério em{" "}
            <Link href="/ministries" className={styles.inlineLink}>
              Ministérios
            </Link>
            .
          </p>
        </section>
      ) : items.length === 0 ? (
        <section className={styles.emptyState} aria-label="Nenhuma programação">
          <span className={styles.emptyIconBadge} aria-hidden="true">
            <ClockIcon />
          </span>
          <h2 className={styles.emptyTitle}>Nenhuma programação por aqui</h2>
          <p className={styles.emptyDesc}>
            {canManage ? (
              <>
                Use <strong>Programar um Culto</strong> para escolher um culto
                da agenda ou montar um culto avulso.
              </>
            ) : (
              "Quando alguém incluir você como espectador de uma programação, ela aparecerá aqui."
            )}
          </p>
        </section>
      ) : (
        <section className={styles.grid} aria-label="Programações">
          {orderedPrograms.map((program, index) => {
            const totalSeconds = program.blocks.reduce(
              (sum, block) => sum + block.durationSeconds,
              0,
            );
            const tag = programTagOf(program, serverNowMs);
            const isPast = index >= firstPastIndex;
            const canDelete = canManage && program.status !== "LIVE";
            return (
              <Fragment key={program.id}>
                {index === firstPastIndex && (
                  <h2 className={styles.pastDivider}>
                    Programações anteriores
                  </h2>
                )}
                <article
                  className={`${styles.card} ${
                    program.status === "LIVE" ? styles.cardLive : ""
                  } ${isPast ? styles.cardPast : ""}`}
                >
                  <header className={styles.cardHeader}>
                    <div className={styles.cardTitleRow}>
                      <div className={styles.cardHeading}>
                        <h3 className={styles.cardTitle}>
                          <Link
                            href={programHref(program.id)}
                            className={styles.cardLink}
                          >
                            {program.name}
                          </Link>
                        </h3>
                      </div>
                      {tag === "LIVE" ? (
                        <span className={styles.statusPill} data-status="LIVE">
                          <span className={styles.liveDot} aria-hidden="true" />
                          {PROGRAM_STATUS_LABELS.LIVE}
                        </span>
                      ) : (
                        canDelete && (
                          <div className={styles.cardActions}>
                            <button
                              type="button"
                              aria-label={`Excluir a programação de ${program.name}`}
                              title="Excluir programação"
                              className={`${styles.cardIconAction} ${styles.cardIconActionDanger}`}
                              onClick={() => openDelete(program)}
                            >
                              <TrashIcon />
                            </button>
                          </div>
                        )
                      )}
                    </div>
                    <p className={styles.cardDescription}>
                      {describePeriod(program.startsAt, program.endsAt)}
                    </p>
                  </header>

                  <footer className={styles.cardFooter}>
                    <div className={styles.screenRow}>
                      {program.returnScreen ? (
                        <ScreenMonitorBadge
                          count={program.returnScreen.connectedDisplays}
                          isLive={program.status === "LIVE"}
                        />
                      ) : (
                        <span
                          className={styles.screenRowIcon}
                          aria-hidden="true"
                        >
                          <MonitorIcon />
                        </span>
                      )}
                      <span className={styles.metaText}>
                        <span className={styles.metaLabel}>
                          Tela de retorno
                        </span>
                        <strong
                          className={`${styles.metaValue} ${program.returnScreen ? "" : styles.metaValueMuted}`}
                        >
                          {program.returnScreen?.name ?? "Nenhuma"}
                        </strong>
                      </span>
                      <span className={styles.blocksSummary}>
                        <ListIcon className={styles.metaIcon} />
                        <span className={styles.metaText}>
                          <span className={styles.metaLabel}>
                            {program.blocks.length === 1
                              ? "1 bloco"
                              : `${program.blocks.length} blocos`}
                          </span>
                          <strong className={styles.metaValue}>
                            {formatDuration(totalSeconds)}
                          </strong>
                        </span>
                      </span>
                    </div>
                  </footer>
                </article>
              </Fragment>
            );
          })}
        </section>
      )}

      {canManage && (
        <ActionDialog
          dialogRef={deleteDialogRef}
          tone="danger"
          icon={<TrashIcon />}
          title="Excluir programação?"
          subject={pendingDelete?.name}
          facts={[
            {
              icon: <ListIcon />,
              text: "Os blocos e o histórico deste culto serão apagados",
            },
            {
              icon: <MonitorIcon />,
              tone: "muted",
              text: "A reserva da tela de retorno é cancelada",
            },
          ]}
          error={deleteError}
          confirmLabel="Excluir programação"
          isBusy={isDeleting}
          onConfirm={handleDeleteConfirm}
          onClose={() => {
            setPendingDelete(null);
            setDeleteError("");
          }}
        />
      )}
    </div>
  );
}
