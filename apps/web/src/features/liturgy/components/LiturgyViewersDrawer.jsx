"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { getRoleLabel } from "@/lib/roles";
import {
  listProgramViewers,
  setProgramViewerAccess,
} from "../services/liturgyService";
import { LiturgyDrawerFrame } from "./LiturgyDrawerFrame";
import styles from "./LiturgyDrawer.module.css";

export function LiturgyViewersDrawer({ program, onChanged, onClose }) {
  const toast = useToast();
  const dialogRef = useRef(null);
  const searchRef = useRef(null);
  const [viewers, setViewers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [updatingId, setUpdatingId] = useState("");

  useEffect(() => {
    let active = true;
    listProgramViewers(program.id).then((res) => {
      if (!active) return;
      setViewers(res.ok && Array.isArray(res.data) ? res.data : []);
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [program.id]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const candidates = viewers.filter((viewer) => !viewer.managesByDepartment);
    if (!query) return candidates;
    return candidates.filter(
      (viewer) =>
        viewer.name.toLowerCase().includes(query) ||
        viewer.username?.toLowerCase().includes(query) ||
        viewer.departments.some((dept) =>
          dept.name.toLowerCase().includes(query),
        ),
    );
  }, [viewers, search]);

  const authorizedCount = viewers.filter((viewer) => viewer.isViewer).length;

  const handleToggle = async (viewer) => {
    setUpdatingId(viewer.id);
    const res = await setProgramViewerAccess(
      program.id,
      viewer.id,
      !viewer.isViewer,
    );
    setUpdatingId("");
    if (!res.ok || !res.data) {
      toast.error(res.error || "Não foi possível atualizar o acesso.");
      return;
    }
    const isViewer = Boolean(res.data.isViewer);
    setViewers((prev) =>
      prev.map((item) =>
        item.id === viewer.id ? { ...item, isViewer } : item,
      ),
    );
    onChanged?.(authorizedCount + (isViewer ? 1 : -1));
  };

  return (
    <LiturgyDrawerFrame
      dialogRef={dialogRef}
      title="Espectadores"
      cancelLabel="Fechar"
      initialFocusRef={searchRef}
      onSubmit={(event) => event.preventDefault()}
      onClose={onClose}
    >
      <p className={styles.fieldHint}>
        Quem você incluir acompanha a programação de{" "}
        <strong>{program.name}</strong> em tempo real, sem poder alterar nada.{" "}
        {authorizedCount}{" "}
        {authorizedCount === 1 ? "pessoa autorizada" : "pessoas autorizadas"}.
      </p>

      <input
        ref={searchRef}
        type="search"
        value={search}
        aria-label="Buscar pessoa"
        placeholder="Buscar por nome, @apelido ou ministério"
        className={styles.input}
        onChange={(event) => setSearch(event.currentTarget.value)}
      />

      {isLoading ? (
        <p className={styles.emptyNote}>Carregando pessoas...</p>
      ) : filtered.length === 0 ? (
        <p className={styles.emptyNote}>Nenhuma pessoa encontrada.</p>
      ) : (
        <ul className={styles.optionList}>
          {filtered.map((viewer) => (
            <li key={viewer.id} className={styles.viewerRow}>
              <span className={styles.viewerInfo}>
                <span className={styles.viewerName}>
                  {viewer.name}
                  {viewer.username ? ` · @${viewer.username}` : ""}
                </span>
                <span className={styles.viewerMeta}>
                  {getRoleLabel(viewer.role)}
                  {viewer.departments.length > 0
                    ? ` · ${viewer.departments.map((dept) => dept.name).join(", ")}`
                    : ""}
                </span>
              </span>
              {viewer.managesByDepartment ? (
                <span className={styles.optionPill}>
                  Organiza a programação
                </span>
              ) : (
                <input
                  type="checkbox"
                  role="switch"
                  checked={viewer.isViewer}
                  disabled={updatingId === viewer.id}
                  aria-label={`Permitir que ${viewer.name} acompanhe esta programação`}
                  className={styles.switchInput}
                  onChange={() => handleToggle(viewer)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </LiturgyDrawerFrame>
  );
}
