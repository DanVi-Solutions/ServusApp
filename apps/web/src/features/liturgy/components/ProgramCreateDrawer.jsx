"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AlertCircleIcon, CheckIcon } from "@/components/ui/icons";
import {
  buildIsoDateTimeInZone,
  getTodayIsoInZone,
} from "@/features/schedules/utils/scheduleDates";
import { closeDrawerAfterSave } from "@/lib/successCelebration";
import {
  createProgram,
  listAgendaOptions,
  listReturnScreens,
} from "../services/liturgyService";
import { describeStart, reservationWindowOf } from "../utils/programFormat";
import { LiturgyDrawerFrame } from "./LiturgyDrawerFrame";
import {
  ScreenPicker,
  hasScreenProblem,
  initialLeadOf,
  leadMinutesOf,
} from "./ScreenPicker";
import styles from "./LiturgyDrawer.module.css";

const SOURCE = Object.freeze({ AGENDA: "agenda", STANDALONE: "standalone" });

export function ProgramCreateDrawer({ onCreated, onClose }) {
  const dialogRef = useRef(null);
  const nameId = useId();
  const startDateId = useId();
  const startTimeId = useId();
  const endDateId = useId();
  const endTimeId = useId();

  const [source, setSource] = useState(SOURCE.AGENDA);
  const [agendaOptions, setAgendaOptions] = useState([]);
  const [screens, setScreens] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [agendaEventId, setAgendaEventId] = useState("");
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState(() => getTodayIsoInZone());
  const [startTime, setStartTime] = useState("19:00");
  const [endDate, setEndDate] = useState(() => getTodayIsoInZone());
  const [endTime, setEndTime] = useState("21:00");
  const [returnScreenId, setReturnScreenId] = useState("");
  const [lead, setLead] = useState(() => initialLeadOf());
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([listAgendaOptions(), listReturnScreens()]).then(
      ([agendaRes, screensRes]) => {
        if (!active) return;
        setAgendaOptions(
          agendaRes.ok && Array.isArray(agendaRes.data) ? agendaRes.data : [],
        );
        setScreens(screensRes.ok ? (screensRes.data?.items ?? []) : []);
        if (!agendaRes.ok)
          setError(
            agendaRes.error || "Não foi possível carregar os cultos da agenda.",
          );
        setIsLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const standaloneStartsAt = buildIsoDateTimeInZone(startDate, startTime);
  const standaloneEndsAt = buildIsoDateTimeInZone(endDate, endTime);
  const endsBeforeStart =
    Boolean(standaloneStartsAt && standaloneEndsAt) &&
    new Date(standaloneEndsAt) <= new Date(standaloneStartsAt);
  const selectedAgenda =
    agendaOptions.find((option) => option.id === agendaEventId) ?? null;
  const period =
    source === SOURCE.AGENDA
      ? selectedAgenda && {
          startsAt: selectedAgenda.startsAt,
          endsAt: selectedAgenda.endsAt,
        }
      : standaloneStartsAt &&
        standaloneEndsAt &&
        !endsBeforeStart && {
          startsAt: standaloneStartsAt,
          endsAt: standaloneEndsAt,
        };
  const wanted = period
    ? reservationWindowOf({ ...period, leadMinutes: leadMinutesOf(lead) })
    : null;
  const isValid =
    (source === SOURCE.AGENDA
      ? Boolean(agendaEventId)
      : name.trim().length >= 2 && Boolean(period)) &&
    !hasScreenProblem(screens, returnScreenId, wanted, lead);

  const handleStartDateChange = (value) => {
    setStartDate(value);
    if (!endDate || endDate < value) setEndDate(value);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSaving || !isValid) return;

    setIsSaving(true);
    setError("");
    const screenFields = {
      returnScreenId,
      screenLeadMinutes: leadMinutesOf(lead),
    };
    const result = await createProgram(
      source === SOURCE.AGENDA
        ? { agendaEventId, ...screenFields }
        : {
            name,
            startsAt: standaloneStartsAt,
            endsAt: standaloneEndsAt,
            ...screenFields,
          },
    );

    if (!result.ok || !result.data?.program) {
      setIsSaving(false);
      setError(result.error || "Não foi possível programar o culto.");
      return;
    }

    onCreated?.(result.data.program);
    await closeDrawerAfterSave(dialogRef.current, {
      label: "Culto programado",
    });
    setIsSaving(false);
  };

  return (
    <LiturgyDrawerFrame
      dialogRef={dialogRef}
      title="Programar um culto"
      isBusy={isSaving}
      submitLabel="Programar culto"
      submitDisabled={!isValid || isLoading}
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      <div
        className={styles.segmented}
        role="group"
        aria-label="Origem do culto"
      >
        <button
          type="button"
          className={styles.segment}
          aria-pressed={source === SOURCE.AGENDA}
          onClick={() => setSource(SOURCE.AGENDA)}
        >
          Culto da agenda
        </button>
        <button
          type="button"
          className={styles.segment}
          aria-pressed={source === SOURCE.STANDALONE}
          onClick={() => setSource(SOURCE.STANDALONE)}
        >
          Culto avulso
        </button>
      </div>

      {source === SOURCE.AGENDA ? (
        <fieldset className={styles.fieldGroup}>
          <legend className={styles.fieldLabel}>Próximos cultos</legend>
          {isLoading ? (
            <p className={styles.emptyNote}>Carregando cultos da agenda...</p>
          ) : agendaOptions.length === 0 ? (
            <p className={styles.emptyNote}>
              Nenhum culto próximo na agenda sem programação. Use um culto
              avulso para eventos fora da agenda.
            </p>
          ) : (
            <ul className={styles.optionList}>
              {agendaOptions.map((option) => {
                const { display, time: optionTime } = describeStart(
                  option.startsAt,
                );
                const isSelected = agendaEventId === option.id;
                return (
                  <li key={option.id}>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      className={styles.optionCard}
                      onClick={() => setAgendaEventId(option.id)}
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
                        <span className={styles.optionTitle}>
                          {option.name}
                        </span>
                        <span className={styles.optionMeta}>
                          {display.fullDateLabel} · {optionTime} às{" "}
                          {describeStart(option.endsAt).time}
                          {option.location ? ` · ${option.location}` : ""}
                        </span>
                      </span>
                      {isSelected && (
                        <span className={styles.optionCheck} aria-hidden="true">
                          <CheckIcon />
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </fieldset>
      ) : (
        <>
          <div className={styles.fieldGroup}>
            <div className={styles.fieldLabelRow}>
              <label htmlFor={nameId} className={styles.fieldLabel}>
                Nome do culto
              </label>
              <span className={styles.requiredTag}>Obrigatório</span>
            </div>
            <input
              id={nameId}
              type="text"
              value={name}
              maxLength={80}
              placeholder="Ex.: Culto de Jovens"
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
      )}

      <fieldset className={`${styles.fieldGroup} ${styles.sectionDivider}`}>
        <legend className={styles.fieldLabel}>Tela de retorno</legend>
        <p className={styles.fieldHint}>
          A tela só passa a exibir este culto quando o período reservado
          começar. Telas já reservadas no mesmo período ficam indisponíveis.
        </p>
        <ScreenPicker
          screens={screens}
          value={returnScreenId}
          wanted={wanted}
          lead={lead}
          disabled={!period}
          onLeadChange={setLead}
          onChange={setReturnScreenId}
        />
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
