"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { usePrivateWorkspace } from "@/components/layout/PrivateWorkspaceContext";
import { SaveButton, saveFooterClassName } from "@/components/ui/SaveButton";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AlertCircleIcon,
  CloseIcon,
  SearchIcon,
  UserPlusIcon,
} from "@/components/ui/icons";
import actionStyles from "@/components/ui/ActionDialog.module.css";
import formStyles from "@/components/ui/FormDrawer.module.css";
import {
  changeCredentialRole,
  setCredentialDepartments,
} from "@/features/participants/services/credentialsService";
import { MemberOptionCard } from "@/features/schedules/components/MemberOptionCard";
import {
  clearRightDrawerAttrs,
  closeAnimatedRightDrawer,
  openRightDrawer,
  setupRightDrawerOutsideCollapse,
  shouldIgnoreRightDrawerClose,
} from "@/lib/rightDrawer";
import { CREDENTIAL_STATUS, getRoleLabel, isAdmin, ROLES } from "@/lib/roles";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import ministryStyles from "./MinistriesView.module.css";
import styles from "./MinistryAssignLeaderDrawer.module.css";

const CANDIDATE_BATCH_SIZE = 24;

const SCOPES = [
  { value: "all", label: "Todos" },
  { value: "members", label: "Membros" },
  { value: "managers", label: "Outros líderes" },
];

function normalizeSearchText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

const submitLabelOf = (count) =>
  count === 0 ? "Adicionar" : `Adicionar (${count})`;

export function MinistryAssignLeaderDrawer({ ministryId, onClose }) {
  const router = useRouter();
  const {
    ministries,
    participants,
    refreshParticipants,
    refreshDepartments,
    refreshCurrentUser,
    notifySchedulesChanged,
    openWorkspaceDrawer,
  } = usePrivateWorkspace();
  const toast = useToast();

  const drawerTitleId = useId();
  const currentLeadersHeadingId = useId();
  const candidatesHeadingId = useId();
  const candidateSearchId = useId();

  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const candidateSearchRef = useRef(null);
  const isCleaningUpRef = useRef(false);

  const [selectedCandidateIds, setSelectedCandidateIds] = useState([]);
  const [candidateQuery, setCandidateQuery] = useState("");
  const [candidateScope, setCandidateScope] = useState("all");
  const [candidateVisibleCount, setCandidateVisibleCount] =
    useState(CANDIDATE_BATCH_SIZE);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [removingLeaderId, setRemovingLeaderId] = useState(null);
  const isBusy = isSaving || removingLeaderId !== null;

  const deferredCandidateQuery = useDeferredValue(candidateQuery);

  const assignTarget = useMemo(
    () => ministries.find((item) => item.id === ministryId) || null,
    [ministries, ministryId],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    isCleaningUpRef.current = false;
    openRightDrawer(dialog);
    const rafId = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus({ preventScroll: true });
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      isCleaningUpRef.current = true;
      clearRightDrawerAttrs(dialog);
      dialog.removeAttribute("data-closing");
      if (dialog.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    return setupRightDrawerOutsideCollapse(dialogRef.current, {
      canCollapse: () => !isBusy,
    });
  }, [isBusy]);

  const handleDialogClose = () => {
    const dialog = dialogRef.current;
    if (
      !dialog ||
      isCleaningUpRef.current ||
      shouldIgnoreRightDrawerClose(dialog)
    ) {
      return;
    }
    dialog.returnValue = "";
    onClose?.();
  };

  const closeDrawer = () => {
    if (!isBusy) closeAnimatedRightDrawer(dialogRef.current);
  };

  const assignCandidates = useMemo(() => {
    if (!assignTarget) {
      return {
        currentGeneralManagers: [],
        promotableMembers: [],
        otherGeneralManagers: [],
      };
    }

    const isActive = (person) => person.status !== CREDENTIAL_STATUS.INACTIVE;
    const activeMembers = participants.filter(
      (person) =>
        isActive(person) && person.departmentIds?.includes(assignTarget.id),
    );

    return {
      currentGeneralManagers: activeMembers.filter(
        (person) => person.roleCode === ROLES.GENERAL_MANAGER,
      ),
      promotableMembers: activeMembers.filter(
        (person) =>
          person.roleCode !== ROLES.GENERAL_MANAGER && !isAdmin(person),
      ),
      otherGeneralManagers: participants.filter(
        (person) =>
          isActive(person) &&
          person.roleCode === ROLES.GENERAL_MANAGER &&
          !person.departmentIds?.includes(assignTarget.id),
      ),
    };
  }, [assignTarget, participants]);

  const indexedCandidates = useMemo(() => {
    const withSearchIndex = (person) => ({
      person,
      searchIndex: normalizeSearchText(
        [
          person.name,
          person.username,
          person.handle,
          getRoleLabel(person.roleCode),
          ...(person.ministries || []),
        ]
          .filter(Boolean)
          .join(" "),
      ),
    });

    return {
      promotable: assignCandidates.promotableMembers.map(withSearchIndex),
      otherGms: assignCandidates.otherGeneralManagers.map(withSearchIndex),
    };
  }, [assignCandidates]);

  const filteredCandidates = useMemo(() => {
    const normalizedQuery = normalizeSearchText(deferredCandidateQuery);
    const tokens = normalizedQuery ? normalizedQuery.split(/\s+/) : [];
    const matchesQuery = (entry) =>
      tokens.every((token) => entry.searchIndex.includes(token));
    const matchingPeople = (entries) =>
      entries.filter(matchesQuery).map((entry) => entry.person);

    const matchedPromotable =
      candidateScope === "managers"
        ? []
        : matchingPeople(indexedCandidates.promotable);
    const matchedOtherGms =
      candidateScope === "members"
        ? []
        : matchingPeople(indexedCandidates.otherGms);

    const promotable = matchedPromotable.slice(0, candidateVisibleCount);
    const otherGms = matchedOtherGms.slice(
      0,
      Math.max(0, candidateVisibleCount - promotable.length),
    );
    const totalFiltered = matchedPromotable.length + matchedOtherGms.length;

    return {
      promotable,
      otherGms,
      totalFiltered,
      hiddenCount: totalFiltered - promotable.length - otherGms.length,
    };
  }, [
    candidateScope,
    candidateVisibleCount,
    deferredCandidateQuery,
    indexedCandidates,
  ]);

  const selectedCandidates = useMemo(() => {
    const selectableById = new Map(
      [
        ...assignCandidates.promotableMembers,
        ...assignCandidates.otherGeneralManagers,
      ].map((person) => [person.id, person]),
    );
    return selectedCandidateIds
      .map((id) => selectableById.get(id))
      .filter(Boolean);
  }, [assignCandidates, selectedCandidateIds]);

  const toggleCandidate = useCallback((personId) => {
    setSelectedCandidateIds((prev) =>
      prev.includes(personId)
        ? prev.filter((id) => id !== personId)
        : [...prev, personId],
    );
    setFormError("");
  }, []);

  const resetCandidateFilters = () => {
    setCandidateQuery("");
    setCandidateScope("all");
    setCandidateVisibleCount(CANDIDATE_BATCH_SIZE);
    candidateSearchRef.current?.focus();
  };

  const handleGoToCreateParticipant = () => {
    if (!assignTarget) return;
    openWorkspaceDrawer("participant-form", {
      mode: "create",
      preset: {
        departmentId: assignTarget.id,
        role: ROLES.VOLUNTEER,
      },
    });
    router.push("/participants");
  };

  const refreshAfterChange = async () => {
    await Promise.all([
      refreshParticipants({ silent: true }),
      refreshDepartments(),
      refreshCurrentUser(),
    ]);
    notifySchedulesChanged();
  };

  const handleAssignSubmit = async (event) => {
    event.preventDefault();
    if (isBusy || !assignTarget || selectedCandidates.length === 0) return;

    setFormError("");
    setIsSaving(true);
    const outcomes = await Promise.all(
      selectedCandidates.map(async (candidate) => {
        const nextDepartmentIds = [
          ...new Set([...(candidate.departmentIds || []), assignTarget.id]),
        ];
        const result =
          candidate.roleCode === ROLES.GENERAL_MANAGER
            ? await setCredentialDepartments(candidate.id, nextDepartmentIds)
            : await changeCredentialRole(candidate.id, {
                role: ROLES.GENERAL_MANAGER,
                departmentIds: nextDepartmentIds,
              });
        return { candidate, result };
      }),
    );

    const succeeded = outcomes.filter((entry) => entry.result.ok);
    const failed = outcomes.filter((entry) => !entry.result.ok);

    if (succeeded.length > 0) await refreshAfterChange();

    if (failed.length === 0) {
      await closeDrawerAfterSave(dialogRef.current);
      setIsSaving(false);
      toast.success(
        succeeded.length === 1
          ? `${succeeded[0].candidate.name} agora é Líder Geral de "${assignTarget.name}".`
          : `${succeeded.length} pessoas agora são Líderes Gerais de "${assignTarget.name}".`,
      );
      return;
    }

    setIsSaving(false);
    setSelectedCandidateIds(failed.map((item) => item.candidate.id));
    const failedNames = failed.map((item) => item.candidate.name).join(", ");
    setFormError(
      `Não foi possível adicionar ${failedNames}. ${
        failed[0].result.error || "Tente novamente."
      }`,
    );
  };

  const handleRemoveLeader = async (manager) => {
    if (isBusy || !assignTarget) return;

    const remainingIds = (manager.departmentIds || []).filter(
      (id) => id !== assignTarget.id,
    );
    const leadsOtherMinistries = remainingIds.length > 0;

    setFormError("");
    setRemovingLeaderId(manager.id);
    const result = leadsOtherMinistries
      ? await setCredentialDepartments(manager.id, remainingIds)
      : await changeCredentialRole(manager.id, {
          role: ROLES.VOLUNTEER,
          departmentIds: [assignTarget.id],
        });

    if (!result.ok) {
      setRemovingLeaderId(null);
      setFormError(
        result.error || "Não foi possível remover este Líder Geral.",
      );
      return;
    }

    await refreshAfterChange();
    setRemovingLeaderId(null);
    toast.success(
      leadsOtherMinistries
        ? `${manager.name} não lidera mais "${assignTarget.name}".`
        : `${manager.name} deixou de ser Líder Geral e continua como Membro Voluntário em "${assignTarget.name}".`,
    );
  };

  const { currentGeneralManagers, promotableMembers, otherGeneralManagers } =
    assignCandidates;
  const totalSelectableCount =
    promotableMembers.length + otherGeneralManagers.length;
  const hasSelectableCandidates = totalSelectableCount > 0;
  const hasBothCandidateGroups =
    promotableMembers.length > 0 && otherGeneralManagers.length > 0;
  const showGroupTitles =
    filteredCandidates.promotable.length > 0 &&
    filteredCandidates.otherGms.length > 0;

  const renderCandidate = (person, detail) => (
    <MemberOptionCard
      key={person.id}
      name="candidateIds"
      value={person.id}
      initials={person.initials}
      displayName={person.name}
      handle={`${person.handle || "Primeiro acesso"} · ${detail}`}
      checked={selectedCandidateIds.includes(person.id)}
      onChange={() => toggleCandidate(person.id)}
    />
  );

  const createParticipantButton = (
    <button
      type="button"
      className={styles.ghostButton}
      disabled={isBusy}
      onClick={handleGoToCreateParticipant}
    >
      <UserPlusIcon />
      Cadastrar nova pessoa
    </button>
  );

  return (
    <dialog
      ref={dialogRef}
      data-side-drawer="right"
      aria-labelledby={drawerTitleId}
      className={ministryStyles.createDrawer}
      onCancel={(event) => {
        if (event.cancelable) {
          event.preventDefault();
          closeDrawer();
        }
      }}
      onClose={handleDialogClose}
    >
      <div className={formStyles.header}>
        <button
          ref={closeButtonRef}
          type="button"
          aria-label="Fechar"
          className={actionStyles.closeButton}
          disabled={isBusy}
          onClick={closeDrawer}
        >
          <CloseIcon />
        </button>

        <h2 id={drawerTitleId} className={actionStyles.title}>
          Líder Geral
        </h2>
        {assignTarget && (
          <p className={formStyles.windowNote}>{assignTarget.name}</p>
        )}
      </div>

      <form
        className={ministryStyles.drawerForm}
        noValidate
        onSubmit={handleAssignSubmit}
      >
        <div className={ministryStyles.drawerBody}>
          <section
            className={styles.section}
            aria-labelledby={currentLeadersHeadingId}
          >
            <h3 id={currentLeadersHeadingId} className={styles.sectionLabel}>
              Líderes atuais
            </h3>
            {currentGeneralManagers.length === 0 ? (
              <p className={styles.emptyNote}>
                Este ministério ainda não tem Líder Geral.
              </p>
            ) : (
              <ul className={styles.leaderList}>
                {currentGeneralManagers.map((manager) => {
                  const leadsOtherMinistries =
                    (manager.departmentIds?.length || 0) > 1;
                  return (
                    <li key={manager.id} className={styles.leaderRow}>
                      <span className={styles.leaderAvatar} aria-hidden="true">
                        {manager.initials}
                      </span>
                      <span className={styles.leaderText}>
                        <span className={styles.leaderName}>
                          {manager.name}
                        </span>
                        <span className={styles.leaderHandle}>
                          {manager.handle || "Primeiro acesso"}
                        </span>
                      </span>
                      <button
                        type="button"
                        disabled={isBusy}
                        aria-busy={removingLeaderId === manager.id}
                        aria-label={`Remover ${manager.name} da liderança`}
                        title={
                          leadsOtherMinistries
                            ? "Continua liderando os outros ministérios"
                            : "Volta a ser Membro Voluntário deste ministério"
                        }
                        className={styles.removeButton}
                        onClick={() => handleRemoveLeader(manager)}
                      >
                        {removingLeaderId === manager.id
                          ? "Removendo..."
                          : "Remover"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section
            className={styles.section}
            aria-labelledby={candidatesHeadingId}
          >
            <div className={styles.sectionHeader}>
              <h3 id={candidatesHeadingId} className={styles.sectionLabel}>
                Adicionar líderes
              </h3>
              {selectedCandidates.length > 0 && (
                <span className={styles.sectionCount}>
                  {selectedCandidates.length === 1
                    ? "1 selecionado"
                    : `${selectedCandidates.length} selecionados`}
                </span>
              )}
            </div>

            {!hasSelectableCandidates ? (
              <>
                <p className={styles.emptyNote}>
                  Ninguém disponível para liderar este ministério. Cadastre uma
                  pessoa nele primeiro.
                </p>
                {createParticipantButton}
              </>
            ) : (
              <>
                <div className={styles.searchWrap}>
                  <label
                    htmlFor={candidateSearchId}
                    className="visually-hidden"
                  >
                    Buscar pessoas
                  </label>
                  <SearchIcon className={styles.searchIcon} />
                  <input
                    ref={candidateSearchRef}
                    id={candidateSearchId}
                    type="search"
                    value={candidateQuery}
                    placeholder="Buscar pessoa"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    className={styles.searchInput}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.preventDefault();
                    }}
                    onChange={(event) => {
                      setCandidateQuery(event.currentTarget.value);
                      setCandidateVisibleCount(CANDIDATE_BATCH_SIZE);
                    }}
                  />
                  {candidateQuery && (
                    <button
                      type="button"
                      aria-label="Limpar busca"
                      className={styles.searchClear}
                      onClick={() => {
                        setCandidateQuery("");
                        setCandidateVisibleCount(CANDIDATE_BATCH_SIZE);
                        candidateSearchRef.current?.focus();
                      }}
                    >
                      <CloseIcon />
                    </button>
                  )}
                </div>

                {hasBothCandidateGroups && (
                  <div
                    className={styles.scopeGroup}
                    role="group"
                    aria-label="Mostrar"
                  >
                    {SCOPES.map((scope) => (
                      <button
                        key={scope.value}
                        type="button"
                        aria-pressed={candidateScope === scope.value}
                        className={`${styles.scopeButton} ${
                          candidateScope === scope.value
                            ? styles.scopeButtonActive
                            : ""
                        }`}
                        onClick={() => {
                          setCandidateScope(scope.value);
                          setCandidateVisibleCount(CANDIDATE_BATCH_SIZE);
                        }}
                      >
                        {scope.label}
                      </button>
                    ))}
                  </div>
                )}

                {filteredCandidates.totalFiltered === 0 ? (
                  <div className={styles.noResults}>
                    <p className={styles.emptyNote}>
                      Ninguém encontrado
                      {candidateQuery.trim()
                        ? ` para "${candidateQuery.trim()}"`
                        : ""}
                      .
                    </p>
                    <button
                      type="button"
                      className={styles.ghostButton}
                      onClick={resetCandidateFilters}
                    >
                      Limpar busca
                    </button>
                  </div>
                ) : (
                  <fieldset className={styles.candidates} disabled={isBusy}>
                    <legend className="visually-hidden">
                      Pessoas que podem liderar
                    </legend>
                    {filteredCandidates.promotable.length > 0 && (
                      <div className={styles.candidateGroup}>
                        {showGroupTitles && (
                          <p className={styles.candidateGroupTitle}>
                            Membros de {assignTarget.name}
                          </p>
                        )}
                        <div className={styles.candidateGrid}>
                          {filteredCandidates.promotable.map((person) =>
                            renderCandidate(
                              person,
                              getRoleLabel(person.roleCode),
                            ),
                          )}
                        </div>
                      </div>
                    )}

                    {filteredCandidates.otherGms.length > 0 && (
                      <div className={styles.candidateGroup}>
                        {showGroupTitles && (
                          <p className={styles.candidateGroupTitle}>
                            Líderes de outros ministérios
                          </p>
                        )}
                        <div className={styles.candidateGrid}>
                          {filteredCandidates.otherGms.map((person) =>
                            renderCandidate(
                              person,
                              person.ministries?.length
                                ? person.ministries.join(", ")
                                : "Líder Geral",
                            ),
                          )}
                        </div>
                      </div>
                    )}

                    {filteredCandidates.hiddenCount > 0 && (
                      <button
                        type="button"
                        className={styles.ghostButton}
                        onClick={() =>
                          setCandidateVisibleCount(
                            (prev) => prev + CANDIDATE_BATCH_SIZE,
                          )
                        }
                      >
                        Mostrar mais{" "}
                        {Math.min(
                          CANDIDATE_BATCH_SIZE,
                          filteredCandidates.hiddenCount,
                        )}
                      </button>
                    )}
                  </fieldset>
                )}

                {createParticipantButton}
              </>
            )}
          </section>

          {formError && (
            <div className={ministryStyles.formBannerError} role="alert">
              <AlertCircleIcon className={ministryStyles.errorIcon} />
              <span>{formError}</span>
            </div>
          )}
        </div>

        <div
          className={`${formStyles.footer} ${
            hasSelectableCandidates ? saveFooterClassName : ""
          }`}
        >
          {hasSelectableCandidates ? (
            <>
              <button
                type="button"
                className={actionStyles.cancelButton}
                disabled={isBusy}
                onClick={closeDrawer}
              >
                Cancelar
              </button>
              <SaveButton
                isSaving={isSaving}
                disabled={isBusy || selectedCandidates.length === 0}
                className={actionStyles.confirmButton}
              >
                {submitLabelOf(selectedCandidates.length)}
              </SaveButton>
            </>
          ) : (
            <button
              type="button"
              className={actionStyles.confirmButton}
              disabled={isBusy}
              onClick={closeDrawer}
            >
              Fechar
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
