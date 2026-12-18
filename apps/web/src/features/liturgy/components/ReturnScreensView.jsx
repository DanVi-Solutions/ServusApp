"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePrivateWorkspace } from "@/components/layout/PrivateWorkspaceContext";
import { ActionDialog } from "@/components/ui/ActionDialog";
import { QuickActions } from "@/components/ui/QuickActions";
import { useToast } from "@/components/ui/ToastProvider";
import {
  CalendarIcon,
  CopyIcon,
  LinkIcon,
  MonitorIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
} from "@/components/ui/icons";
import { copyTextToClipboard, isAdmin } from "@/lib/roles";
import {
  buildReturnScreenLink,
  deleteReturnScreen,
  listReturnScreens,
} from "../services/liturgyService";
import { describeStart, formatShortDayMonth } from "../utils/programFormat";
import { ScreenMonitorBadge } from "./ScreenMonitorBadge";
import styles from "./ReturnScreensView.module.css";

const REFRESH_INTERVAL_MS = 15000;

function describeNextReservation(screen) {
  const upcoming = screen.reservations.find(
    (reservation) => !reservation.inUse,
  );
  if (!upcoming) return null;
  const from = describeStart(upcoming.from);
  const until = describeStart(upcoming.until);
  const period =
    from.dateIso === until.dateIso
      ? `${formatShortDayMonth(from.display)} · ${from.time} às ${until.time}`
      : `${formatShortDayMonth(from.display)}, ${from.time} – ${formatShortDayMonth(until.display)}, ${until.time}`;
  return { name: upcoming.name, period };
}

export function ReturnScreensView() {
  const { openWorkspaceDrawer, currentUser, departments, syncVersion } =
    usePrivateWorkspace();
  const toast = useToast();
  const deleteDialogRef = useRef(null);

  const [screens, setScreens] = useState([]);
  const [canManage, setCanManage] = useState(false);
  const [hasLiturgyDepartmentFromApi, setHasLiturgyDepartmentFromApi] =
    useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [isForbidden, setIsForbidden] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const refresh = useCallback(async () => {
    const res = await listReturnScreens();
    if (res.ok && res.data) {
      setScreens(res.data.items ?? []);
      setCanManage(Boolean(res.data.canManage));
      setHasLiturgyDepartmentFromApi(
        typeof res.data.hasLiturgyDepartment === "boolean"
          ? res.data.hasLiturgyDepartment
          : null,
      );
      setLoadError("");
    } else if (res.status === 403) {
      setIsForbidden(true);
    } else {
      setLoadError(
        res.error || "Não foi possível carregar as telas de retorno.",
      );
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(refresh, 0);
    const interval = window.setInterval(refresh, REFRESH_INTERVAL_MS);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, [refresh, syncVersion]);

  const userIsAdmin = isAdmin(currentUser);
  const hasLiturgyDepartment =
    hasLiturgyDepartmentFromApi !== null
      ? hasLiturgyDepartmentFromApi
      : departments.some((dept) => Boolean(dept?.hasLiturgy));
  const canCreateScreen = canManage && hasLiturgyDepartment;

  const handleCopy = async (screen) => {
    const copied = await copyTextToClipboard(
      buildReturnScreenLink(screen.token),
    );
    if (copied) {
      toast.success(`Link da tela "${screen.name}" copiado.`);
    } else {
      toast.error("Não foi possível copiar o link. Copie manualmente.");
    }
  };

  const openForm = (screen = null) => {
    openWorkspaceDrawer("return-screen-form", { screen, onSaved: refresh });
  };

  const openReservations = (screen) => {
    openWorkspaceDrawer("return-screen-reservations", { screen });
  };

  const openDelete = (screen) => {
    const dialog = deleteDialogRef.current;
    if (!dialog || dialog.open) return;
    setPendingDelete(screen);
    setDeleteError("");
    dialog.showModal();
  };

  const handleDeleteConfirm = async (event) => {
    event.preventDefault();
    if (isDeleting || !pendingDelete) return;
    setIsDeleting(true);
    setDeleteError("");
    const res = await deleteReturnScreen(pendingDelete.id);
    setIsDeleting(false);
    if (!res.ok) {
      setDeleteError(res.error || "Não foi possível excluir a tela.");
      return;
    }
    const name = pendingDelete.name;
    deleteDialogRef.current?.close("confirm");
    toast.success(`Tela "${name}" excluída.`);
    refresh();
  };

  if (isForbidden) {
    return (
      <div className={styles.page}>
        <header className={styles.pageHeader}>
          <div className={styles.headerLead}>
            <h1 className={styles.pageTitle}>Telas de retorno</h1>
          </div>
        </header>
        <div className={styles.restrictedCard}>
          <p className={styles.restrictedTitle}>
            As telas de retorno estão disponíveis para o ministério que organiza
            a programação e para os ministérios com permissão de visualizá-las.
          </p>
          <Link href="/schedule" className={styles.createButton}>
            Voltar à escala
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headerLead}>
          <h1 className={styles.pageTitle}>Telas de retorno</h1>
          <p className={styles.pageSubtitle}>
            Cada tela tem um link fixo. A programação do culto aparece nela em
            tempo real durante o período reservado.
          </p>
        </div>

        {canCreateScreen && (
          <QuickActions>
            <button
              type="button"
              data-tone="primary"
              className={styles.createButton}
              onClick={() => openForm()}
            >
              <PlusIcon />
              <span>Nova tela de retorno</span>
            </button>
          </QuickActions>
        )}
      </header>

      {isLoading ? (
        <div className={styles.grid} aria-hidden="true">
          <div className={styles.skeletonCard} />
          <div className={styles.skeletonCard} />
        </div>
      ) : loadError && screens.length === 0 ? (
        <div className={styles.restrictedCard} role="alert">
          <p className={styles.restrictedTitle}>{loadError}</p>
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
            <MonitorIcon />
          </span>
          <h2 className={styles.emptyTitle}>
            Nenhum ministério gerencia a programação ainda
          </h2>
          <p className={styles.emptyHint}>
            Ative a opção <strong>Gerenciar a programação dos cultos</strong> ao
            criar ou editar um ministério em{" "}
            <Link href="/ministries" className={styles.inlineLink}>
              Ministérios
            </Link>{" "}
            para configurar as telas de retorno.
          </p>
        </section>
      ) : screens.length === 0 ? (
        <section
          className={styles.emptyState}
          aria-label="Nenhuma tela de retorno"
        >
          <span className={styles.emptyIconBadge} aria-hidden="true">
            <MonitorIcon />
          </span>
          <h2 className={styles.emptyTitle}>
            Nenhuma tela de retorno cadastrada
          </h2>
          <p className={styles.emptyHint}>
            {canManage ? (
              <>
                Use <strong>Nova tela de retorno</strong> para criar, por
                exemplo, &quot;Retorno Templo&quot;.
              </>
            ) : (
              "O gerente ou o líder geral do ministério responsável pela programação pode criá-las."
            )}
          </p>
        </section>
      ) : (
        <section className={styles.grid} aria-label="Telas de retorno">
          {screens.map((screen) => {
            const link = buildReturnScreenLink(screen.token);
            const nextReservation = describeNextReservation(screen);
            const isInUse = screen.status === "IN_USE";
            const isLive = Boolean(
              screen.isLive ||
                screen.reservations?.some(
                  (reservation) => reservation.status === "LIVE",
                ),
            );
            return (
              <article key={screen.id} className={styles.card}>
                <header className={styles.cardHeader}>
                  <div className={styles.cardTopRow}>
                    <div className={styles.titleGroup}>
                      <ScreenMonitorBadge
                        count={screen.connectedDisplays}
                        isLive={isLive}
                      />
                      <div className={styles.titleMeta}>
                        <h2 className={styles.cardTitle}>{screen.name}</h2>
                        <span
                          className={styles.statusTag}
                          data-state={isLive ? "live" : "free"}
                        >
                          {isLive ? "Em uso" : "Livre"}
                        </span>
                      </div>
                    </div>

                    {canManage && (
                      <div className={styles.cardTopActions}>
                        <button
                          type="button"
                          aria-label={`Renomear a tela ${screen.name}`}
                          title="Renomear tela"
                          className={styles.cardIconAction}
                          onClick={() => openForm(screen)}
                        >
                          <PencilIcon />
                        </button>
                        <button
                          type="button"
                          aria-label={`Excluir a tela ${screen.name}`}
                          title="Excluir tela"
                          className={`${styles.cardIconAction} ${styles.cardIconActionDanger}`}
                          onClick={() => openDelete(screen)}
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    )}
                  </div>
                </header>

                <div className={styles.statsRegion}>
                  <span className={styles.linkLabel}>
                    Link para tela de retorno
                  </span>
                  <div className={styles.linkRow}>
                    <span className={styles.linkText} title={link}>
                      {link}
                    </span>
                    <button
                      type="button"
                      className={styles.copyButton}
                      onClick={() => handleCopy(screen)}
                    >
                      <CopyIcon />
                      Copiar
                    </button>
                  </div>
                </div>

                <footer className={styles.cardFooter}>
                  {nextReservation ? (
                    <span className={styles.nextReservation}>
                      <span className={styles.nextReservationLabel}>
                        Próxima reserva
                      </span>
                      <span
                        className={styles.nextReservationValue}
                        title={nextReservation.name}
                      >
                        {nextReservation.name}
                      </span>
                      <span className={styles.nextReservationMeta}>
                        {nextReservation.period}
                      </span>
                    </span>
                  ) : (
                    <span className={styles.nextReservationEmpty}>
                      {isInUse ? "Sem outras reservas" : "Sem reservas"}
                    </span>
                  )}
                  <button
                    type="button"
                    className={styles.footerButton}
                    onClick={() => openReservations(screen)}
                  >
                    <CalendarIcon />
                    <span>Reservas</span>
                    <span className="visually-hidden"> de {screen.name}</span>
                    {screen.reservations.length > 0 && (
                      <span className={styles.countChip}>
                        {screen.reservations.length}
                      </span>
                    )}
                  </button>
                </footer>
              </article>
            );
          })}
        </section>
      )}

      <ActionDialog
        dialogRef={deleteDialogRef}
        tone="danger"
        icon={<TrashIcon />}
        title="Excluir tela de retorno?"
        subject={pendingDelete?.name}
        facts={[
          {
            icon: <LinkIcon />,
            text: "O link desta tela deixa de funcionar",
          },
          {
            icon: <CalendarIcon />,
            tone: "muted",
            text: "As programações reservadas nela ficam sem tela",
          },
        ]}
        error={deleteError}
        confirmLabel="Excluir tela"
        isBusy={isDeleting}
        onConfirm={handleDeleteConfirm}
        onClose={() => {
          setPendingDelete(null);
          setDeleteError("");
        }}
      />
    </div>
  );
}
