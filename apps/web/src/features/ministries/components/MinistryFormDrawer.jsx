"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { usePrivateWorkspace } from "@/components/layout/PrivateWorkspaceContext";
import { SaveButton, saveFooterClassName } from "@/components/ui/SaveButton";
import { AlertCircleIcon, CloseIcon } from "@/components/ui/icons";
import {
  createDepartment,
  updateDepartment,
} from "@/features/ministries/services/departmentsService";
import {
  clearRightDrawerAttrs,
  closeAnimatedRightDrawer,
  openRightDrawer,
  setupRightDrawerOutsideCollapse,
  shouldIgnoreRightDrawerClose,
} from "@/lib/rightDrawer";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import actionStyles from "@/components/ui/ActionDialog.module.css";
import formStyles from "@/components/ui/FormDrawer.module.css";
import styles from "./MinistriesView.module.css";

function validateMinistryName(value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return "Informe o nome do ministério.";
  if (trimmed.length < 2) {
    return "O nome do ministério deve ter pelo menos 2 caracteres.";
  }
  if (trimmed.length > 80) {
    return "O nome do ministério pode ter no máximo 80 caracteres.";
  }
  return "";
}

export function MinistryFormDrawer({
  mode = "create",
  ministry = null,
  onClose,
}) {
  const {
    departments,
    refreshDepartments,
    refreshParticipants,
    notifySchedulesChanged,
  } = usePrivateWorkspace();

  const isEditingMinistry = mode === "edit" && Boolean(ministry);
  const existingSongsDepartment = departments.find(
    (dept) =>
      Boolean(dept?.hasSongs) &&
      (!isEditingMinistry || dept.id !== ministry?.id),
  );
  const existingLiturgyDepartment = departments.find(
    (dept) =>
      Boolean(dept?.hasLiturgy) &&
      (!isEditingMinistry || dept.id !== ministry?.id)
  );
  const otherReturnScreensDepartments = departments.filter(
    (dept) =>
      Boolean(dept?.hasReturnScreens) &&
      (!isEditingMinistry || dept.id !== ministry?.id)
  );

  const drawerTitleId = useId();
  const nameInputId = useId();
  const nameErrorId = useId();
  const descriptionInputId = useId();
  const demandsSwitchId = useId();
  const demandsHintId = useId();
  const songsSwitchId = useId();
  const songsHintId = useId();
  const liturgySwitchId = useId();
  const liturgyHintId = useId();
  const returnScreensSwitchId = useId();
  const returnScreensHintId = useId();

  const dialogRef = useRef(null);
  const nameInputRef = useRef(null);
  const nameTouchedRef = useRef(false);
  const announceTimerRef = useRef(null);
  const isCleaningUpRef = useRef(false);

  const [ministryName, setMinistryName] = useState(() =>
    isEditingMinistry ? ministry.name || "" : "",
  );
  const [ministryDescription, setMinistryDescription] = useState(() =>
    isEditingMinistry ? ministry.description || "" : "",
  );
  const [ministryHasDemands, setMinistryHasDemands] = useState(() =>
    isEditingMinistry ? Boolean(ministry.hasDemands) : false,
  );
  const [ministryHasSongs, setMinistryHasSongs] = useState(() =>
    isEditingMinistry ? Boolean(ministry.hasSongs) : false,
  );
  const [ministryHasLiturgy, setMinistryHasLiturgy] = useState(() =>
    isEditingMinistry ? Boolean(ministry.hasLiturgy) : false
  );
  const [ministryHasReturnScreens, setMinistryHasReturnScreens] = useState(
    () =>
      isEditingMinistry
        ? Boolean(ministry.hasLiturgy || ministry.hasReturnScreens)
        : false,
  );
  const [nameError, setNameError] = useState("");
  const [createFormError, setCreateFormError] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const hasAnyLiturgyDepartment =
    Boolean(existingLiturgyDepartment) || ministryHasLiturgy;
  const effectiveHasReturnScreens =
    ministryHasLiturgy || (hasAnyLiturgyDepartment && ministryHasReturnScreens);

  useEffect(() => {
    return () => {
      if (announceTimerRef.current !== null) {
        window.clearTimeout(announceTimerRef.current);
      }
    };
  }, []);

  const announce = useCallback((message) => {
    if (announceTimerRef.current !== null) {
      window.clearTimeout(announceTimerRef.current);
    }
    setAnnouncement("");
    if (!message) return;

    announceTimerRef.current = window.setTimeout(() => {
      setAnnouncement(message);
    }, 200);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    isCleaningUpRef.current = false;
    openRightDrawer(dialog);
    const rafId = window.requestAnimationFrame(() => {
      nameInputRef.current?.focus();
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      isCleaningUpRef.current = true;
      clearRightDrawerAttrs(dialog);
      dialog.removeAttribute("data-closing");
      if (dialog.open) {
        dialog.close();
      }
    };
  }, []);

  useEffect(() => {
    return setupRightDrawerOutsideCollapse(dialogRef.current, {
      canCollapse: () => !isCreating,
    });
  }, [isCreating]);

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

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isCreating) return;

    nameTouchedRef.current = true;
    const nextNameError = validateMinistryName(ministryName);
    setNameError(nextNameError);
    setCreateFormError("");

    if (nextNameError) {
      announce(nextNameError);
      nameInputRef.current?.focus();
      return;
    }

    const trimmedName = ministryName.trim();
    const trimmedDescription = ministryDescription.trim();

    if (isEditingMinistry && ministry) {
      const patch = {};
      if (trimmedName !== ministry.name) {
        patch.name = trimmedName;
      }
      if (trimmedDescription !== (ministry.description || "").trim()) {
        patch.description = trimmedDescription || null;
      }
      if (ministryHasDemands !== Boolean(ministry.hasDemands)) {
        patch.hasDemands = ministryHasDemands;
      }
      if (ministryHasSongs !== Boolean(ministry.hasSongs)) {
        patch.hasSongs = ministryHasSongs;
      }
      if (ministryHasLiturgy !== Boolean(ministry.hasLiturgy)) {
        patch.hasLiturgy = ministryHasLiturgy;
      }
      if (effectiveHasReturnScreens !== Boolean(ministry.hasReturnScreens)) {
        patch.hasReturnScreens = effectiveHasReturnScreens;
      }

      if (Object.keys(patch).length === 0) {
        await closeAnimatedRightDrawer(dialogRef.current);
        return;
      }

      setIsCreating(true);
      const result = await updateDepartment(ministry.id, patch);

      if (!result.ok || !result.data) {
        setIsCreating(false);
        if (
          result.status === 409 &&
          String(result.error ?? "")
            .toLowerCase()
            .includes("nome")
        ) {
          const conflictMsg =
            result.error || "Já existe um ministério com esse nome.";
          setNameError(conflictMsg);
          announce(conflictMsg);
          nameInputRef.current?.focus();
        } else {
          setCreateFormError(
            result.error ||
              "Não foi possível atualizar o ministério. Tente novamente.",
          );
        }
        return;
      }

      await Promise.all([
        refreshDepartments(),
        refreshParticipants({ silent: true }),
      ]);
      notifySchedulesChanged();
      await closeDrawerAfterSave(dialogRef.current);
      setIsCreating(false);
      return;
    }

    setIsCreating(true);
    const result = await createDepartment({
      name: trimmedName,
      description: trimmedDescription,
      hasDemands: ministryHasDemands,
      hasSongs: ministryHasSongs,
      hasLiturgy: ministryHasLiturgy,
      hasReturnScreens: effectiveHasReturnScreens,
    });

    if (!result.ok || !result.data) {
      setIsCreating(false);
      if (
        result.status === 409 &&
        String(result.error ?? "")
          .toLowerCase()
          .includes("nome")
      ) {
        const conflictMsg =
          result.error || "Já existe um ministério com esse nome.";
        setNameError(conflictMsg);
        announce(conflictMsg);
        nameInputRef.current?.focus();
      } else {
        setCreateFormError(
          result.error ||
            "Não foi possível criar o ministério. Tente novamente.",
        );
      }
      return;
    }

    await Promise.all([
      refreshDepartments(),
      refreshParticipants({ silent: true }),
    ]);
    notifySchedulesChanged();
    await closeDrawerAfterSave(dialogRef.current, {
      label: "Ministério criado",
    });
    setIsCreating(false);
  };

  return (
    <dialog
      ref={dialogRef}
      data-side-drawer="right"
      aria-labelledby={drawerTitleId}
      className={styles.createDrawer}
      onCancel={(event) => {
        if (event.cancelable) {
          event.preventDefault();
          if (!isCreating) {
            closeAnimatedRightDrawer(dialogRef.current);
          }
        }
      }}
      onClose={handleDialogClose}
    >
      <div className="visually-hidden" aria-live="polite" role="status">
        {announcement}
      </div>

      <div className={formStyles.header}>
        <button
          type="button"
          aria-label="Fechar formulário"
          className={actionStyles.closeButton}
          disabled={isCreating}
          onClick={() => closeAnimatedRightDrawer(dialogRef.current)}
        >
          <CloseIcon />
        </button>

        <h2 id={drawerTitleId} className={actionStyles.title}>
          {isEditingMinistry ? "Editar ministério" : "Novo ministério"}
        </h2>
      </div>

      <form className={styles.drawerForm} noValidate onSubmit={handleSubmit}>
        <div className={styles.drawerBody}>
          <div className={styles.fieldGroup}>
            <div className={styles.fieldLabelRow}>
              <label htmlFor={nameInputId} className={styles.fieldLabel}>
                Nome
              </label>
              <span className={styles.requiredTag}>Obrigatório</span>
            </div>
            <input
              ref={nameInputRef}
              id={nameInputId}
              name="ministryName"
              type="text"
              value={ministryName}
              placeholder="Ex.: Iluminação"
              required
              minLength={2}
              maxLength={80}
              aria-invalid={nameError ? "true" : "false"}
              aria-describedby={nameError ? nameErrorId : undefined}
              className={`${styles.input} ${
                nameError ? styles.inputError : ""
              }`}
              onChange={(event) => {
                const nextValue = event.currentTarget.value;
                nameTouchedRef.current = true;
                setMinistryName(nextValue);
                setCreateFormError("");
                if (nameError && !validateMinistryName(nextValue)) {
                  setNameError("");
                }
              }}
              onBlur={() => {
                if (nameTouchedRef.current) {
                  setNameError(validateMinistryName(ministryName));
                }
              }}
            />
            {nameError && (
              <div id={nameErrorId} className={styles.errorMsg}>
                <AlertCircleIcon className={styles.errorIcon} />
                <span>{nameError}</span>
              </div>
            )}
          </div>

          <div className={styles.fieldGroup}>
            <div className={styles.fieldLabelRow}>
              <label htmlFor={descriptionInputId} className={styles.fieldLabel}>
                Descrição
              </label>
              <span className={styles.optionalTag}>Opcional</span>
            </div>
            <textarea
              id={descriptionInputId}
              name="ministryDescription"
              rows={3}
              value={ministryDescription}
              maxLength={255}
              placeholder="Descreva a atuação desta equipe."
              className={styles.textarea}
              onChange={(event) =>
                setMinistryDescription(event.currentTarget.value)
              }
            />
          </div>

          <div
            className={`${styles.switchCard} ${
              ministryHasDemands ? styles.switchCardActive : ""
            }`}
          >
            <div className={styles.switchHeaderRow}>
              <div className={styles.switchLead}>
                <label htmlFor={demandsSwitchId} className={styles.switchTitle}>
                  Utilizar página de demandas
                </label>
                <p id={demandsHintId} className={styles.switchHint}>
                  Ativa a página de demandas para que os membros deste
                  ministério criem e acompanhem tarefas.
                </p>
              </div>

              <input
                id={demandsSwitchId}
                type="checkbox"
                role="switch"
                name="hasDemands"
                checked={ministryHasDemands}
                disabled={isCreating}
                aria-describedby={demandsHintId}
                className={styles.switchInput}
                onChange={(event) =>
                  setMinistryHasDemands(event.currentTarget.checked)
                }
              />
            </div>
          </div>

          <div
            className={`${styles.switchCard} ${
              ministryHasSongs ? styles.switchCardActive : ""
            } ${
              Boolean(existingSongsDepartment) && !ministryHasSongs
                ? styles.switchCardDisabled
                : ""
            }`}
          >
            <div className={styles.switchHeaderRow}>
              <div className={styles.switchLead}>
                <label htmlFor={songsSwitchId} className={styles.switchTitle}>
                  Gerenciar músicas dos cultos
                </label>
                <p id={songsHintId} className={styles.switchHint}>
                  {existingSongsDepartment && !ministryHasSongs
                    ? `O ministério "${existingSongsDepartment.name}" já é o responsável pelas músicas dos cultos. Desative a opção lá antes de habilitar aqui.`
                    : "Define este ministério como o único responsável por gerenciar as músicas dos cultos na Escala do mês."}
                </p>
              </div>

              <input
                id={songsSwitchId}
                type="checkbox"
                role="switch"
                name="hasSongs"
                checked={ministryHasSongs}
                disabled={
                  isCreating ||
                  (Boolean(existingSongsDepartment) && !ministryHasSongs)
                }
                aria-describedby={songsHintId}
                className={styles.switchInput}
                onChange={(event) => {
                  setMinistryHasSongs(event.currentTarget.checked);
                  if (createFormError) setCreateFormError("");
                }}
              />
            </div>
          </div>

          <div
            className={`${styles.switchCard} ${
              ministryHasLiturgy ? styles.switchCardActive : ""
            } ${
              Boolean(existingLiturgyDepartment) && !ministryHasLiturgy
                ? styles.switchCardDisabled
                : ""
            }`}
          >
            <div className={styles.switchHeaderRow}>
              <div className={styles.switchLead}>
                <label htmlFor={liturgySwitchId} className={styles.switchTitle}>
                  Gerenciar a programação dos cultos
                </label>
                <p id={liturgyHintId} className={styles.switchHint}>
                  {existingLiturgyDepartment && !ministryHasLiturgy
                    ? `O ministério "${existingLiturgyDepartment.name}" já é o responsável pela programação dos cultos. Desative a opção lá antes de habilitar aqui.`
                    : isEditingMinistry &&
                        Boolean(ministry?.hasLiturgy) &&
                        !ministryHasLiturgy &&
                        otherReturnScreensDepartments.length > 0
                      ? "Ao desativar, a visualização das telas de retorno também será desativada nos demais ministérios."
                      : "Define este ministério (ex.: Produção) como responsável por montar a programação, controlar o timer e gerenciar as telas de retorno."}
                </p>
              </div>

              <input
                id={liturgySwitchId}
                type="checkbox"
                role="switch"
                name="hasLiturgy"
                checked={ministryHasLiturgy}
                disabled={
                  isCreating ||
                  (Boolean(existingLiturgyDepartment) && !ministryHasLiturgy)
                }
                aria-describedby={liturgyHintId}
                className={styles.switchInput}
                onChange={(event) => {
                  const checked = event.currentTarget.checked;
                  setMinistryHasLiturgy(checked);
                  if (checked) {
                    setMinistryHasReturnScreens(true);
                  } else if (!existingLiturgyDepartment) {
                    setMinistryHasReturnScreens(false);
                  }
                  if (createFormError) setCreateFormError("");
                }}
              />
            </div>
          </div>

          <div
            className={`${styles.switchCard} ${
              effectiveHasReturnScreens ? styles.switchCardActive : ""
            } ${!hasAnyLiturgyDepartment ? styles.switchCardDisabled : ""}`}
          >
            <div className={styles.switchHeaderRow}>
              <div className={styles.switchLead}>
                <label
                  htmlFor={returnScreensSwitchId}
                  className={styles.switchTitle}
                >
                  Visualizar telas de retorno
                </label>
                <p id={returnScreensHintId} className={styles.switchHint}>
                  {ministryHasLiturgy
                    ? "Ativado automaticamente porque este ministério gerencia a programação dos cultos e também administra as telas de retorno."
                    : !hasAnyLiturgyDepartment
                      ? "Defina primeiro um ministério responsável por gerenciar a programação dos cultos para habilitar a visualização das telas de retorno."
                      : "Permite que os membros deste ministério (ex.: Telão) vejam as telas de retorno e copiem os links para o ProPresenter."}
                </p>
              </div>

              <input
                id={returnScreensSwitchId}
                type="checkbox"
                role="switch"
                name="hasReturnScreens"
                checked={effectiveHasReturnScreens}
                disabled={
                  isCreating || !hasAnyLiturgyDepartment || ministryHasLiturgy
                }
                aria-describedby={returnScreensHintId}
                className={styles.switchInput}
                onChange={(event) => {
                  setMinistryHasReturnScreens(event.currentTarget.checked);
                  if (createFormError) setCreateFormError("");
                }}
              />
            </div>
          </div>

          {isEditingMinistry && (
            <div className={styles.infoNote}>
              As alterações de nome e descrição serão aplicadas imediatamente
              para todos os membros deste ministério.
            </div>
          )}

          {createFormError && (
            <div className={styles.formBannerError} role="alert">
              <AlertCircleIcon className={styles.errorIcon} />
              <span>{createFormError}</span>
            </div>
          )}
        </div>

        <div className={`${formStyles.footer} ${saveFooterClassName}`}>
          <button
            type="button"
            className={actionStyles.cancelButton}
            disabled={isCreating}
            onClick={() => closeAnimatedRightDrawer(dialogRef.current)}
          >
            Cancelar
          </button>
          <SaveButton
            isSaving={isCreating}
            disabled={isCreating}
            className={actionStyles.confirmButton}
          >
            {isEditingMinistry ? "Salvar alterações" : "Criar ministério"}
          </SaveButton>
        </div>
      </form>
    </dialog>
  );
}
