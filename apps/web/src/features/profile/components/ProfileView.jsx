"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { usePrivateWorkspace } from "@/components/layout/PrivateShell";
import { ActionDialog } from "@/components/ui/ActionDialog";
import { CredentialCodeModal } from "@/components/ui/CredentialCodeModal";
import { FloatingSaveButton } from "@/components/ui/FloatingSaveButton";
import { HelpHint } from "@/components/ui/HelpHint";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckIcon,
  IdCardIcon,
  KeyIcon,
  LayersIcon,
  MonitorIcon,
  MoonIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  SunIcon,
  TrashIcon,
} from "@/components/ui/icons";
import {
  clearThemePreview,
  previewThemePreference,
  THEME_PREFERENCE,
  useTheme,
} from "@/lib/theme";
import {
  checkUsernameAvailabilityRequest,
  deleteAccountRequest,
  regenerateOwnCredentialRequest,
  updateProfileRequest,
} from "@/features/profile/services/profileService";
import { DevicePushCard } from "@/features/notifications/components/DevicePushCard";
import { WhatsAppPreferenceCard } from "@/features/notifications/components/WhatsAppPreferenceCard";
import {
  computeInitials,
  CREDENTIAL_STATUS,
  isAdmin,
  isDeveloper,
  normalizeUsername,
  validateDisplayName,
  validateUsername,
} from "@/lib/roles";
import {
  canHavePhone,
  formatPhone,
  PHONE_USAGE_HELP,
  samePhone,
  validatePhone,
} from "@/lib/phone";
import styles from "./ProfileView.module.css";

const THEME_OPTIONS = [
  {
    id: THEME_PREFERENCE.SYSTEM,
    label: "Automático",
    description: "Igual ao seu aparelho",
    Icon: MonitorIcon,
  },
  {
    id: THEME_PREFERENCE.LIGHT,
    label: "Claro",
    description: "Fundo claro",
    Icon: SunIcon,
  },
  {
    id: THEME_PREFERENCE.DARK,
    label: "Escuro",
    description: "Fundo escuro",
    Icon: MoonIcon,
  },
];

const ROTATE_FACTS = [
  { icon: <RefreshCwIcon />, text: "Um novo código é gerado na hora." },
  {
    icon: <AlertTriangleIcon />,
    tone: "danger",
    text: "O código atual deixa de funcionar.",
  },
  {
    icon: <MonitorIcon />,
    tone: "muted",
    text: "Seus outros aparelhos serão desconectados.",
  },
];

const DELETE_FACTS = [
  {
    icon: <AlertTriangleIcon />,
    tone: "danger",
    text: "Essa ação não pode ser desfeita.",
  },
  {
    icon: <KeyIcon />,
    tone: "muted",
    text: "Sua credencial para de funcionar na hora.",
  },
];

export function ProfileView() {
  const router = useRouter();
  const toast = useToast();
  const {
    currentUser,
    refreshCurrentUser,
    refreshParticipants,
    notifySchedulesChanged,
    updateCurrentUser,
    setUnsavedChangesNotice,
  } = usePrivateWorkspace();

  const profileFormId = useId();
  const dataHeadingId = useId();
  const accessHeadingId = useId();
  const appearanceHeadingId = useId();
  const dangerHeadingId = useId();
  const { preference, theme, setThemePreference } = useTheme();
  const fullNameId = useId();
  const fullNameErrorId = useId();
  const usernameId = useId();
  const usernameHintId = useId();
  const usernameErrorId = useId();
  const phoneId = useId();
  const phoneErrorId = useId();
  const confirmUsernameId = useId();

  const fullNameRef = useRef(null);
  const usernameRef = useRef(null);
  const phoneRef = useRef(null);
  const rotateDialogRef = useRef(null);
  const deleteDialogRef = useRef(null);
  const confirmUsernameRef = useRef(null);
  const fullNameTouchedRef = useRef(false);
  const usernameTouchedRef = useRef(false);
  const availabilityReqRef = useRef(0);
  const announceTimerRef = useRef(null);

  const initialUsername = (
    currentUser.username ||
    currentUser.handle?.replace(/^@+/, "") ||
    ""
  ).toLowerCase();

  const [nameDraft, setNameDraft] = useState(null);
  const [usernameDraft, setUsernameDraft] = useState(null);
  const [phoneDraft, setPhoneDraft] = useState(null);
  const [themePreferenceDraft, setThemePreferenceDraft] = useState(null);
  const fullName = nameDraft ?? (currentUser.name || "");
  const username = usernameDraft ?? initialUsername;
  const phone = phoneDraft ?? formatPhone(currentUser.phone);
  const selectedThemePreference = themePreferenceDraft ?? preference;

  const hasNameChanged = fullName.trim() !== (currentUser.name || "").trim();
  const hasUsernameChanged = normalizeUsername(username) !== initialUsername;
  const hasPhoneChanged = !samePhone(phone, currentUser.phone);
  const hasThemeChanged = selectedThemePreference !== preference;
  const hasUnsavedChanges =
    hasNameChanged || hasUsernameChanged || hasPhoneChanged || hasThemeChanged;

  useEffect(() => {
    setUnsavedChangesNotice(
      hasUnsavedChanges
        ? {
            title: "Alterações não salvas.",
            description: 'Clique em "Salvar alterações" para aplicar.',
          }
        : null,
    );
    return () => setUnsavedChangesNotice(null);
  }, [hasUnsavedChanges, setUnsavedChangesNotice]);

  useEffect(() => {
    if (themePreferenceDraft !== null) {
      previewThemePreference(themePreferenceDraft);
    } else {
      clearThemePreview();
    }
  }, [themePreferenceDraft]);

  useEffect(() => () => clearThemePreview(), []);

  const [fullNameError, setFullNameError] = useState("");
  const [usernameError, setUsernameError] = useState("");
  const [usernameStatus, setUsernameStatus] = useState("idle");
  const [phoneError, setPhoneError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const [isRegeneratingCode, setIsRegeneratingCode] = useState(false);
  const [codeModalState, setCodeModalState] = useState(null);

  const [confirmUsername, setConfirmUsername] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    return () => {
      if (announceTimerRef.current !== null) {
        window.clearTimeout(announceTimerRef.current);
      }
    };
  }, []);

  const announce = (message) => {
    if (announceTimerRef.current !== null) {
      window.clearTimeout(announceTimerRef.current);
    }
    setLiveAnnouncement("");
    if (!message) return;

    announceTimerRef.current = window.setTimeout(() => {
      setLiveAnnouncement(message);
    }, 200);
  };

  const checkAvailabilityOnBlur = async (rawValue) => {
    const syntaxError = validateUsername(rawValue);
    if (syntaxError) {
      setUsernameStatus("idle");
      setUsernameError(syntaxError);
      return;
    }

    const clean = normalizeUsername(rawValue);
    if (clean === initialUsername) {
      setUsernameStatus("idle");
      setUsernameError("");
      return;
    }

    const reqId = ++availabilityReqRef.current;
    setUsernameStatus("checking");
    const result = await checkUsernameAvailabilityRequest(clean);
    if (reqId !== availabilityReqRef.current) return;

    if (!result.ok) {
      setUsernameStatus("idle");
      return;
    }

    if (result.data?.available === false) {
      setUsernameStatus("taken");
      setUsernameError("Este apelido já está em uso.");
      return;
    }

    setUsernameStatus("available");
    setUsernameError("");
  };

  const handleFullNameChange = (event) => {
    const nextValue = event.currentTarget.value;
    fullNameTouchedRef.current = true;
    setNameDraft(nextValue);

    if (
      fullNameError &&
      !validateDisplayName(nextValue, { unchangedFrom: currentUser.name })
    ) {
      setFullNameError("");
    }
  };

  const handleUsernameChange = (event) => {
    const nextValue = event.currentTarget.value;
    usernameTouchedRef.current = true;
    setUsernameDraft(nextValue);
    setUsernameStatus("idle");

    if (usernameError && !validateUsername(nextValue)) {
      setUsernameError("");
    }
  };

  const handlePhoneChange = (event) => {
    const nextValue = formatPhone(event.currentTarget.value);
    setPhoneDraft(nextValue);

    if (phoneError && !validatePhone(nextValue)) {
      setPhoneError("");
    }
  };

  const handleSaveProfile = async (event) => {
    event.preventDefault();
    if (isSaving || !hasUnsavedChanges) return;

    fullNameTouchedRef.current = true;
    usernameTouchedRef.current = true;

    const nextFullNameError = validateDisplayName(fullName, {
      unchangedFrom: currentUser.name,
    });
    const nextUsernameError = validateUsername(username);
    const nextPhoneError = hasPhoneChanged ? validatePhone(phone) : "";

    setFullNameError(nextFullNameError);
    setUsernameError(nextUsernameError);
    setPhoneError(nextPhoneError);

    if (nextFullNameError) {
      announce(nextFullNameError);
      fullNameRef.current?.focus();
      return;
    }

    if (nextUsernameError) {
      announce(nextUsernameError);
      usernameRef.current?.focus();
      return;
    }

    if (nextPhoneError) {
      announce(nextPhoneError);
      phoneRef.current?.focus();
      return;
    }

    const trimmedName = fullName.trim();
    const cleanUsername = normalizeUsername(username);

    setIsSaving(true);

    if (cleanUsername !== initialUsername) {
      const availRes = await checkUsernameAvailabilityRequest(cleanUsername);
      if (availRes.ok && availRes.data?.available === false) {
        setIsSaving(false);
        setUsernameStatus("taken");
        setUsernameError("Este apelido já está em uso.");
        usernameRef.current?.focus();
        return;
      }
    }

    const payload = {};
    if (trimmedName !== currentUser.name) {
      payload.name = trimmedName;
    }
    if (cleanUsername !== initialUsername) {
      payload.username = cleanUsername;
    }
    if (hasPhoneChanged) {
      payload.phone = phone;
    }

    if (!payload.name && !payload.username && !payload.phone) {
      if (hasThemeChanged) {
        setThemePreference(selectedThemePreference);
        setThemePreferenceDraft(null);
        setIsSaving(false);
        announce("Preferência de aparência salva com sucesso.");
        toast.success("Alterações de perfil salvas com sucesso.");
        return;
      }
      setIsSaving(false);
      toast.success("Nenhuma alteração pendente.");
      return;
    }

    const result = await updateProfileRequest(payload);
    setIsSaving(false);

    if (!result.ok) {
      if (result.status === 409) {
        setUsernameStatus("taken");
        setUsernameError(result.error || "Este apelido já está em uso.");
        usernameRef.current?.focus();
      } else {
        toast.error(
          result.error || "Não foi possível salvar as alterações do perfil.",
        );
      }
      return;
    }

    if (hasThemeChanged) {
      setThemePreference(selectedThemePreference);
      setThemePreferenceDraft(null);
    }

    setNameDraft(null);
    setUsernameDraft(null);
    setPhoneDraft(null);
    setUsernameStatus("idle");
    fullNameTouchedRef.current = false;
    usernameTouchedRef.current = false;
    updateCurrentUser({
      name: trimmedName,
      username: cleanUsername,
      handle: `@${cleanUsername}`,
      phone: result.data?.phone ?? currentUser.phone ?? null,
    });
    await Promise.all([
      refreshCurrentUser(),
      refreshParticipants({ silent: true }),
    ]);
    notifySchedulesChanged();

    toast.success("Alterações de perfil salvas com sucesso.");
  };

  const handleOpenRotateDialog = () => {
    const dialog = rotateDialogRef.current;
    if (!dialog || dialog.open) return;
    setIsRegeneratingCode(false);
    dialog.showModal();
  };

  const handleRotateDialogClose = () => {
    const dialog = rotateDialogRef.current;
    if (dialog) dialog.returnValue = "";
    setIsRegeneratingCode(false);
  };

  const handleConfirmRotateCredential = async (event) => {
    event.preventDefault();
    if (isRegeneratingCode) return;

    setIsRegeneratingCode(true);
    const result = await regenerateOwnCredentialRequest(currentUser.id);
    setIsRegeneratingCode(false);

    if (!result.ok || !result.data?.credentialNumber) {
      toast.error(
        result.error || "Não foi possível gerar um novo código de credencial.",
      );
      return;
    }

    rotateDialogRef.current?.close("done");
    await refreshCurrentUser();
    setCodeModalState({
      variant: "hashed-self",
      title: "Seu novo código de acesso",
      subtitle: "Sua credencial foi substituída por um novo código.",
      personName: currentUser.name,
      status: CREDENTIAL_STATUS.ACTIVE,
      credentialNumber: result.data.credentialNumber,
    });
    toast.success("Novo código de credencial gerado com sucesso.");
  };

  const handleOpenDeleteDialog = () => {
    const dialog = deleteDialogRef.current;
    if (!dialog || dialog.open) return;
    setConfirmUsername("");
    setDeleteError("");
    dialog.showModal();
  };

  const handleDeleteDialogClose = () => {
    const dialog = deleteDialogRef.current;
    if (!dialog) return;
    dialog.returnValue = "";
    setConfirmUsername("");
    setDeleteError("");
    setIsDeleting(false);
  };

  const expectedUsername = initialUsername;

  const handleConfirmDelete = async (event) => {
    event.preventDefault();
    if (isDeleting) return;

    const typed = normalizeUsername(confirmUsername);
    if (!typed) {
      const msg = "Digite seu apelido para confirmar a exclusão.";
      setDeleteError(msg);
      announce(msg);
      confirmUsernameRef.current?.focus();
      return;
    }

    if (typed !== expectedUsername) {
      const msg = `O apelido informado não confere com "${expectedUsername}".`;
      setDeleteError(msg);
      announce(msg);
      confirmUsernameRef.current?.focus();
      return;
    }

    setIsDeleting(true);
    setDeleteError("");

    const result = await deleteAccountRequest(currentUser.id);

    if (result.ok) {
      deleteDialogRef.current?.close("deleted");
      toast.success("Conta excluída com sucesso.");
      router.replace("/");
      return;
    }

    setIsDeleting(false);
    setDeleteError(result.error);
    announce(result.error);
    confirmUsernameRef.current?.focus();
  };

  const previewName = fullName.trim() || currentUser.name;
  const previewUsername = normalizeUsername(username) || expectedUsername;
  const previewInitials = computeInitials(previewName);
  const ministryLabels =
    currentUser.ministries?.length > 0
      ? currentUser.ministries
      : [isDeveloper(currentUser) ? "Acesso global" : "Administração geral"];
  const isAccessActive = currentUser.status === CREDENTIAL_STATUS.ACTIVE;

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headerLead}>
          <h1 className={styles.pageTitle}>Meu perfil</h1>
          <p className={styles.pageSubtitle}>
            Seus dados, seu acesso e suas preferências.
          </p>
        </div>

        <FloatingSaveButton
          type="submit"
          form={profileFormId}
          isSaving={isSaving}
          disabled={!hasUnsavedChanges}
        />
      </header>

      <div className="visually-hidden" aria-live="polite" role="status">
        {liveAnnouncement}
      </div>

      <section className={styles.heroCard} aria-label="Resumo do perfil">
        <span className={styles.avatar} aria-hidden="true">
          {previewInitials}
        </span>
        <div className={styles.heroBody}>
          <h2 className={styles.heroName}>{previewName}</h2>
          <p className={styles.heroHandle}>
            {previewUsername ? `@${previewUsername}` : "Sem apelido"}
          </p>
          <ul className={styles.heroChips} aria-label="Seu acesso">
            <li className={styles.chip}>
              <IdCardIcon />
              {currentUser.roleLabel}
            </li>
            {ministryLabels.map((ministry) => (
              <li key={ministry} className={styles.chip}>
                <LayersIcon />
                {ministry}
              </li>
            ))}
            <li
              className={`${styles.chip} ${
                isAccessActive ? styles.chipSuccess : styles.chipWarning
              }`}
            >
              <ShieldCheckIcon />
              {currentUser.accessBadgeLabel}
            </li>
          </ul>
        </div>
      </section>

      <div className={styles.columns}>
        <section className={styles.card} aria-labelledby={dataHeadingId}>
          <div className={styles.cardHeader}>
            <div>
              <h2 id={dataHeadingId} className={styles.cardTitle}>
                Seus dados
              </h2>
              <p className={styles.cardSubtitle}>
                Como você aparece para a equipe.
              </p>
            </div>
          </div>

          <form
            id={profileFormId}
            method="POST"
            noValidate
            className={styles.profileForm}
            onSubmit={handleSaveProfile}
          >
            <div className={styles.fieldGroup}>
              <label htmlFor={fullNameId} className={styles.fieldLabel}>
                Nome e sobrenome
              </label>
              <input
                ref={fullNameRef}
                id={fullNameId}
                name="fullName"
                type="text"
                value={fullName}
                autoComplete="name"
                required
                minLength={2}
                maxLength={80}
                aria-invalid={fullNameError ? "true" : "false"}
                aria-describedby={fullNameError ? fullNameErrorId : undefined}
                className={`${styles.input} ${
                  fullNameError ? styles.inputError : ""
                }`}
                onChange={handleFullNameChange}
                onBlur={() => {
                  if (fullNameTouchedRef.current) {
                    setFullNameError(
                      validateDisplayName(fullName, {
                        unchangedFrom: currentUser.name,
                      }),
                    );
                  }
                }}
              />
              {fullNameError && (
                <div id={fullNameErrorId} className={styles.errorMsg}>
                  <AlertCircleIcon className={styles.errorIcon} />
                  <span>{fullNameError}</span>
                </div>
              )}
            </div>

            <div className={styles.fieldGroup}>
              <label htmlFor={usernameId} className={styles.fieldLabel}>
                Apelido
              </label>
              <div
                className={`${styles.prefixedInput} ${
                  usernameError ? styles.prefixedInputError : ""
                }`}
                onMouseDown={(event) => {
                  if (event.target !== usernameRef.current) {
                    event.preventDefault();
                    usernameRef.current?.focus();
                  }
                }}
              >
                <span className={styles.inputPrefix} aria-hidden="true">
                  @
                </span>
                <input
                  ref={usernameRef}
                  id={usernameId}
                  name="username"
                  type="text"
                  value={username}
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  minLength={3}
                  maxLength={15}
                  aria-invalid={usernameError ? "true" : "false"}
                  aria-describedby={`${usernameHintId}${
                    usernameError ? ` ${usernameErrorId}` : ""
                  }`}
                  className={styles.prefixedInputField}
                  onChange={handleUsernameChange}
                  onBlur={() => {
                    if (usernameTouchedRef.current) {
                      checkAvailabilityOnBlur(username);
                    }
                  }}
                />
              </div>
              {usernameError ? (
                <div id={usernameErrorId} className={styles.errorMsg}>
                  <AlertCircleIcon className={styles.errorIcon} />
                  <span>{usernameError}</span>
                </div>
              ) : usernameStatus === "checking" ? (
                <span className={styles.fieldHint}>
                  Verificando disponibilidade...
                </span>
              ) : usernameStatus === "available" ? (
                <span className={styles.availabilityOk}>
                  <CheckIcon />
                  <span>Apelido disponível</span>
                </span>
              ) : null}
              <span id={usernameHintId} className={styles.fieldHint}>
                3 a 15 caracteres: letras, números, _ ou .
              </span>
            </div>

            {canHavePhone(currentUser) && (
              <div className={styles.fieldGroup}>
                <span className={styles.fieldLabelWithHelp}>
                  <label htmlFor={phoneId} className={styles.fieldLabel}>
                    Telefone
                  </label>
                  <HelpHint
                    label="Por que pedimos o seu telefone?"
                    title="Por que pedimos o seu telefone?"
                  >
                    {PHONE_USAGE_HELP}
                  </HelpHint>
                </span>
                <input
                  ref={phoneRef}
                  id={phoneId}
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  placeholder="(61) 99999-8888"
                  autoComplete="tel-national"
                  aria-invalid={phoneError ? "true" : "false"}
                  aria-describedby={phoneError ? phoneErrorId : undefined}
                  className={`${styles.input} ${
                    phoneError ? styles.inputError : ""
                  }`}
                  onChange={handlePhoneChange}
                  onBlur={() => {
                    if (hasPhoneChanged) setPhoneError(validatePhone(phone));
                  }}
                />
                {phoneError && (
                  <div id={phoneErrorId} className={styles.errorMsg}>
                    <AlertCircleIcon className={styles.errorIcon} />
                    <span>{phoneError}</span>
                  </div>
                )}
              </div>
            )}
          </form>
        </section>

        <div className={styles.sideColumn}>
          <section className={styles.card} aria-labelledby={accessHeadingId}>
            <div className={styles.cardHeader}>
              <div>
                <h2 id={accessHeadingId} className={styles.cardTitle}>
                  Código de acesso
                </h2>
                <p className={styles.cardSubtitle}>
                  Só você sabe o seu código. Se esquecer ou desconfiar de
                  alguém, gere um novo.
                </p>
              </div>
            </div>

            <div className={styles.credentialRow}>
              <span className={styles.credentialIcon} aria-hidden="true">
                <KeyIcon />
              </span>
              <div className={styles.credentialText}>
                <span className={styles.credentialLabel}>Seu código</span>
                <span className={styles.credentialValue}>Protegido</span>
              </div>
              <button
                type="button"
                className={styles.pillButton}
                onClick={handleOpenRotateDialog}
              >
                <RefreshCwIcon />
                <span>Trocar</span>
              </button>
            </div>
          </section>

          <section
            className={styles.card}
            aria-labelledby={appearanceHeadingId}
          >
            <div className={styles.cardHeader}>
              <div>
                <h2 id={appearanceHeadingId} className={styles.cardTitle}>
                  Aparência
                </h2>
                <p className={styles.cardSubtitle}>Vale para este navegador.</p>
              </div>
            </div>

            <div
              role="radiogroup"
              aria-labelledby={appearanceHeadingId}
              className={styles.themeOptions}
            >
              {THEME_OPTIONS.map(
                ({ id: optionId, label, description, Icon }) => {
                  const isSelected = selectedThemePreference === optionId;
                  return (
                    <button
                      key={optionId}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      className={styles.themeOption}
                      onClick={() => {
                        if (isSelected) return;
                        setThemePreferenceDraft(
                          optionId === preference ? null : optionId,
                        );
                      }}
                    >
                      <span
                        className={styles.themeOptionIcon}
                        aria-hidden="true"
                      >
                        <Icon />
                      </span>
                      <span className={styles.themeOptionText}>
                        <span className={styles.themeOptionTitle}>{label}</span>
                        <span className={styles.themeOptionDesc}>
                          {description}
                        </span>
                      </span>
                      {isSelected && (
                        <span
                          className={styles.themeOptionCheck}
                          aria-hidden="true"
                        >
                          <CheckIcon />
                        </span>
                      )}
                    </button>
                  );
                },
              )}
            </div>
          </section>
        </div>
      </div>

      {!isAdmin(currentUser) && <DevicePushCard />}

      {!isDeveloper(currentUser) && (
        <WhatsAppPreferenceCard
          currentUser={currentUser}
          onUpdated={updateCurrentUser}
        />
      )}

      {!isAdmin(currentUser) && (
        <section
          className={`${styles.card} ${styles.dangerCard}`}
          aria-labelledby={dangerHeadingId}
        >
          <div className={styles.dangerText}>
            <h2 id={dangerHeadingId} className={styles.cardTitle}>
              Excluir conta
            </h2>
            <p className={styles.cardSubtitle}>
              Remove seu acesso e sua participação nas escalas.
            </p>
          </div>
          <button
            type="button"
            className={styles.dangerButton}
            onClick={handleOpenDeleteDialog}
          >
            <TrashIcon />
            <span>Excluir minha conta</span>
          </button>
        </section>
      )}

      <ActionDialog
        dialogRef={rotateDialogRef}
        tone="warning"
        icon={<KeyIcon />}
        title="Trocar seu código de acesso?"
        facts={ROTATE_FACTS}
        confirmLabel="Trocar código"
        isBusy={isRegeneratingCode}
        onConfirm={handleConfirmRotateCredential}
        onClose={handleRotateDialogClose}
      />

      {!isAdmin(currentUser) && (
        <ActionDialog
          dialogRef={deleteDialogRef}
          tone="danger"
          icon={<TrashIcon />}
          title="Excluir sua conta?"
          subject={`@${expectedUsername}`}
          facts={DELETE_FACTS}
          error={deleteError}
          confirmLabel="Excluir conta"
          confirmDisabled={
            normalizeUsername(confirmUsername) !== expectedUsername
          }
          isBusy={isDeleting}
          onConfirm={handleConfirmDelete}
          onClose={handleDeleteDialogClose}
        >
          <div className={styles.confirmField}>
            <label htmlFor={confirmUsernameId} className={styles.fieldLabel}>
              Digite <strong>{expectedUsername}</strong> para confirmar
            </label>
            <input
              ref={confirmUsernameRef}
              id={confirmUsernameId}
              type="text"
              value={confirmUsername}
              placeholder={expectedUsername}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={deleteError ? "true" : "false"}
              className={`${styles.input} ${
                deleteError ? styles.inputError : ""
              }`}
              onChange={(event) => {
                setConfirmUsername(event.currentTarget.value);
                if (deleteError) setDeleteError("");
              }}
            />
          </div>
        </ActionDialog>
      )}

      <CredentialCodeModal
        modalState={codeModalState}
        onClose={() => setCodeModalState(null)}
      />
    </div>
  );
}
