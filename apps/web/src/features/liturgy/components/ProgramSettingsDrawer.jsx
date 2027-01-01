"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AlertCircleIcon } from "@/components/ui/icons";
import { buildIsoDateTimeInZone } from "@/features/schedules/utils/scheduleDates";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import { listReturnScreens, updateProgram } from "../services/liturgyService";
import {
  describeMoment,
  describeStart,
  formatTimeOfDay,
  liveWindowOf,
  reservationWindowOf,
} from "../utils/programFormat";
import { LiturgyDrawerFrame } from "./LiturgyDrawerFrame";
import {
  ScreenPicker,
  hasScreenProblem,
  initialLeadOf,
  leadMinutesOf,
} from "./ScreenPicker";
import styles from "./LiturgyDrawer.module.css";

export function ProgramSettingsDrawer({ program, onSaved, onClose }) {
  const dialogRef = useRef(null);
  const nameId = useId();
  const startDateId = useId();
  const startTimeId = useId();
  const endDateId = useId();
  const endTimeId = useId();
  const initialStart = describeStart(program.startsAt);
  const initialEnd = describeStart(program.endsAt);
  const initialScreenId = program.returnScreen?.id ?? "";
  const isFinished = program.status === "FINISHED";
  const isLive = program.status === "LIVE";

  const [name, setName] = useState(program.name);
  const [startDate, setStartDate] = useState(initialStart.dateIso);
  const [startTime, setStartTime] = useState(initialStart.time);
  const [endDate, setEndDate] = useState(initialEnd.dateIso);
  const [endTime, setEndTime] = useState(initialEnd.time);
  const [screens, setScreens] = useState([]);
  const [returnScreenId, setReturnScreenId] = useState(initialScreenId);
  const [lead, setLead] = useState(() =>
    initialLeadOf(program.screenLeadMinutes),
  );
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [openedAtMs] = useState(() => Date.now());
  const isHeldUntilPlannedEnd =
    !isLive &&
    Boolean(program.finishedAt && initialScreenId) &&
    openedAtMs < Date.parse(program.endsAt);

  useEffect(() => {
    let active = true;
    listReturnScreens().then((res) => {
      if (active && res.ok) setScreens(res.data?.items ?? []);
    });
    return () => {
      active = false;
    };
  }, []);

  const startsAt = program.isStandalone
    ? buildIsoDateTimeInZone(startDate, startTime)
    : program.startsAt;
  const endsAt = program.isStandalone
    ? buildIsoDateTimeInZone(endDate, endTime)
    : program.endsAt;
  const endsBeforeStart =
    Boolean(startsAt && endsAt) && new Date(endsAt) <= new Date(startsAt);
  const leadMinutes = isLive
    ? program.screenLeadMinutes
    : returnScreenId
      ? leadMinutesOf(lead)
      : 0;
  const hasValidPeriod = Boolean(startsAt && endsAt) && !endsBeforeStart;
  const wanted = !hasValidPeriod
    ? null
    : isLive
      ? liveWindowOf(endsAt, openedAtMs)
      : reservationWindowOf({ startsAt, endsAt, leadMinutes });

  const patch = {};
  if (program.isStandalone) {
    if (name.trim() !== program.name) patch.name = name.trim();
    if (startDate !== initialStart.dateIso || startTime !== initialStart.time)
      patch.startsAt = startsAt;
    if (endDate !== initialEnd.dateIso || endTime !== initialEnd.time)
      patch.endsAt = endsAt;
  }
  if (returnScreenId !== initialScreenId) {
    patch.returnScreenId = returnScreenId || null;
  }
  if (returnScreenId && leadMinutes !== program.screenLeadMinutes) {
    patch.screenLeadMinutes = leadMinutes;
  }
  const hasChanges = Object.keys(patch).length > 0;
  const isValid =
    (!program.isStandalone ||
      (name.trim().length >= 2 &&
        Boolean(startsAt && endsAt) &&
        !endsBeforeStart)) &&
    !hasScreenProblem(
      screens,
      returnScreenId,
      wanted,
      isLive ? null : lead,
      program.id,
    );

  const handleStartDateChange = (value) => {
    setStartDate(value);
    if (!endDate || endDate < value) setEndDate(value);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSaving || !hasChanges || !isValid) return;

    setIsSaving(true);
    setError("");
    const result = await updateProgram(program.id, patch);
    if (!result.ok || !result.data) {
      setIsSaving(false);
      setError(result.error || "Não foi possível salvar a programação.");
      return;
    }

    onSaved?.(result.data);
    await closeDrawerAfterSave(dialogRef.current, {
      label: "Programação salva",
    });
    setIsSaving(false);
  };

  const screenOptions = isFinished
    ? screens.filter((screen) => screen.id === initialScreenId)
    : screens;

  return (
    <LiturgyDrawerFrame
      dialogRef={dialogRef}
      title="Configurar programação"
      isBusy={isSaving}
      submitLabel="Salvar alterações"
      submitDisabled={!hasChanges || !isValid}
      allowCollapse={false}
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      {program.isStandalone ? (
        <>
          <div className={styles.fieldGroup}>
            <label htmlFor={nameId} className={styles.fieldLabel}>
              Nome do culto
            </label>
            <input
              id={nameId}
              type="text"
              value={name}
              maxLength={80}
              className={styles.input}
              onChange={(event) => setName(event.currentTarget.value)}
            />
          </div>
          <div className={styles.fieldRow}>
            <div className={styles.fieldGroup}>
              <label htmlFor={startDateId} className={styles.fieldLabel}>
                Data de início
              </label>
              <input
                id={startDateId}
                type="date"
                value={startDate}
                className={styles.input}
                onChange={(event) =>
                  handleStartDateChange(event.currentTarget.value)
                }
              />
            </div>
            <div className={styles.fieldGroup}>
              <label htmlFor={startTimeId} className={styles.fieldLabel}>
                Horário de início
              </label>
              <input
                id={startTimeId}
                type="time"
                value={startTime}
                className={styles.input}
                onChange={(event) => setStartTime(event.currentTarget.value)}
              />
            </div>
          </div>
          <div className={styles.fieldRow}>
            <div className={styles.fieldGroup}>
              <label htmlFor={endDateId} className={styles.fieldLabel}>
                Data de fim
              </label>
              <input
                id={endDateId}
                type="date"
                value={endDate}
                min={startDate}
                aria-invalid={endsBeforeStart ? "true" : "false"}
                className={`${styles.input} ${endsBeforeStart ? styles.inputError : ""}`}
                onChange={(event) => setEndDate(event.currentTarget.value)}
              />
            </div>
            <div className={styles.fieldGroup}>
              <label htmlFor={endTimeId} className={styles.fieldLabel}>
                Horário de fim
              </label>
              <input
                id={endTimeId}
                type="time"
                value={endTime}
                aria-invalid={endsBeforeStart ? "true" : "false"}
                className={`${styles.input} ${endsBeforeStart ? styles.inputError : ""}`}
                onChange={(event) => setEndTime(event.currentTarget.value)}
              />
            </div>
          </div>
          {endsBeforeStart && (
            <p className={styles.fieldHint} role="alert">
              O fim do culto precisa ser depois do início.
            </p>
          )}
        </>
      ) : (
        <p className={styles.emptyNote}>
          <strong>{program.name}</strong> vem da Agenda. Nome e horário são
          alterados por lá.
        </p>
      )}

      <fieldset className={`${styles.fieldGroup} ${styles.sectionDivider}`}>
        <legend className={styles.fieldLabel}>Tela de retorno</legend>
        {isFinished ? (
          <p className={styles.emptyNote}>
            {initialScreenId
              ? "O horário deste culto já terminou. Escolha “Sem tela por enquanto” para liberar a tela agora."
              : "O horário deste culto já terminou. Não é possível reservar uma tela de retorno."}
          </p>
        ) : (
          <p className={styles.fieldHint}>
            {isLive
              ? `Disponibilidade de agora até o fim do culto (${formatTimeOfDay(endsAt)}). Trocar a tela move a programação ao vivo para a nova tela imediatamente.`
              : isHeldUntilPlannedEnd
                ? `Você pode trocar por outra tela disponível. A reserva termina sozinha no fim previsto do culto, ${describeMoment(program.endsAt, openedAtMs)}.`
                : "A tela só passa a exibir este culto quando o período reservado começar."}
          </p>
        )}
        {(!isFinished || initialScreenId) && (
          <ScreenPicker
            screens={screenOptions}
            value={returnScreenId}
            wanted={wanted}
            programId={program.id}
            lead={lead}
            disabled={isSaving}
            showLead={!isLive}
            allowNone={!isHeldUntilPlannedEnd}
            onLeadChange={setLead}
            onChange={setReturnScreenId}
          />
        )}
      </fieldset>

      {error && (
        <div className={styles.formBannerError} role="alert">
          <AlertCircleIcon />
          <span>{error}</span>
        </div>
      )}
    </LiturgyDrawerFrame>
  );
}
