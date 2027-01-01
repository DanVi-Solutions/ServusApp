"use client";

import { useMemo, useRef, useSyncExternalStore } from "react";
import { usePrivateWorkspace } from "@/components/layout/PrivateWorkspaceContext";
import { computeInitials, getRoleLabel, isDeveloper } from "@/lib/roles";
import { LiturgyDrawerFrame } from "./LiturgyDrawerFrame";
import styles from "./LiturgyDrawer.module.css";

const FALLBACK_SNAPSHOT = Object.freeze({
  controllers: [],
  connection: "open",
});

const FALLBACK_STORE = Object.freeze({
  getSnapshot: () => FALLBACK_SNAPSHOT,
  subscribe: () => () => {},
});

const byName = (a, b) =>
  a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });

export function ProgramControllersDrawer({ program, presenceStore, onClose }) {
  const { currentUser } = usePrivateWorkspace();
  const dialogRef = useRef(null);
  const store = presenceStore ?? FALLBACK_STORE;
  const { controllers, connection } = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );

  const isDevSelf = isDeveloper(currentUser);

  const orderedControllers = useMemo(() => {
    const currentId = currentUser?.id;
    return [...controllers].sort((a, b) => {
      if (a.id === currentId && b.id !== currentId) return -1;
      if (b.id === currentId && a.id !== currentId) return 1;
      return byName(a, b);
    });
  }, [controllers, currentUser?.id]);

  const visibleCount = orderedControllers.length;
  const isReconnecting =
    connection === "connecting" || connection === "reconnecting";

  const devSelfEntry = useMemo(() => {
    if (!isDevSelf || !currentUser?.id) return null;
    return {
      id: currentUser.id,
      name: currentUser.name,
      username: currentUser.username ?? null,
      role: currentUser.roleCode ?? currentUser.role,
      departments: Array.isArray(currentUser.departments)
        ? currentUser.departments
        : [],
      isInvisibleSelf: true,
    };
  }, [isDevSelf, currentUser]);

  const displayControllers =
    devSelfEntry && (!isReconnecting || visibleCount > 0)
      ? [devSelfEntry, ...orderedControllers]
      : orderedControllers;

  return (
    <LiturgyDrawerFrame
      dialogRef={dialogRef}
      title="No controle agora"
      cancelLabel="Fechar"
      allowCollapse={false}
      onSubmit={(event) => event.preventDefault()}
      onClose={onClose}
    >
      <p className={styles.fieldHint} aria-live="polite">
        Pessoas da equipe com a tela de controle de{" "}
        <strong>{program.name}</strong> aberta agora.{" "}
        {isDevSelf
          ? `${visibleCount} ${visibleCount === 1 ? "pessoa visível" : "pessoas visíveis"} — você está invisível e ninguém vê o seu acesso.`
          : `${visibleCount} ${visibleCount === 1 ? "pessoa conectada" : "pessoas conectadas"}.`}
      </p>

      {isReconnecting && visibleCount > 0 && (
        <p className={styles.presenceStatusNote} role="status">
          Reconectando... a lista será atualizada assim que a conexão voltar.
        </p>
      )}

      {displayControllers.length === 0 ? (
        <p className={styles.emptyNote}>
          {isReconnecting
            ? "Conectando à tela de controle..."
            : "Nenhuma pessoa conectada no momento."}
        </p>
      ) : (
        <>
          <ul className={styles.optionList} role="list">
            {displayControllers.map((person) => {
              const isInvisibleSelf = Boolean(person.isInvisibleSelf);
              const isSelf =
                !isInvisibleSelf &&
                Boolean(currentUser?.id && person.id === currentUser.id);
              const departments = Array.isArray(person.departments)
                ? person.departments
                : [];
              return (
                <li
                  key={person.id}
                  className={styles.controllerRow}
                  data-invisible={isInvisibleSelf ? "" : undefined}
                >
                  <span
                    className={styles.controllerAvatar}
                    data-self={isSelf || undefined}
                    aria-hidden="true"
                  >
                    {computeInitials(person.name)}
                  </span>
                  <span className={styles.viewerInfo}>
                    <span className={styles.viewerName}>
                      {person.name}
                      {person.username ? ` · @${person.username}` : ""}
                    </span>
                    <span className={styles.viewerMeta}>
                      {getRoleLabel(person.role)}
                      {departments.length > 0
                        ? ` · ${departments.map((dept) => dept.name).join(", ")}`
                        : ""}
                    </span>
                  </span>
                  {isInvisibleSelf && (
                    <span className={styles.invisibleTag}>Invisível</span>
                  )}
                  {isSelf && <span className={styles.selfTag}>Você</span>}
                </li>
              );
            })}
          </ul>
          {isDevSelf && visibleCount === 0 && !isReconnecting && (
            <p className={styles.emptyNote}>
              Nenhuma outra pessoa conectada no momento.
            </p>
          )}
        </>
      )}
    </LiturgyDrawerFrame>
  );
}
