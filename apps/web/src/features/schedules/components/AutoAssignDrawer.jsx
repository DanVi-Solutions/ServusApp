"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { usePrivateWorkspace } from "@/components/layout/PrivateWorkspaceContext";
import { SaveButton, saveFooterClassName } from "@/components/ui/SaveButton";
import { useToast } from "@/components/ui/ToastProvider";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckIcon,
  CloseIcon,
  ChurchIcon,
  MinusIcon,
  PlusIcon,
  ShuffleIcon,
} from "@/components/ui/icons";
import { autoAssignSchedules } from "@/features/schedules/services/schedulesService";
import { resolveRoleCode, ROLES } from "@/lib/roles";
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
import drawerStyles from "./MonthlyScheduleView.module.css";
import styles from "./AutoAssignDrawer.module.css";

const DEFAULT_VOLUNTEERS = 1;
const MAX_VOLUNTEERS = 100;

function parseVolunteers(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= MAX_VOLUNTEERS
    ? number
    : null;
}

const uniquePeopleIn = (distribution) =>
  new Set(
    distribution.schedules.flatMap((item) =>
      item.assigned.map((pick) => pick.credential.id),
    ),
  ).size;

const LEADERSHIP_OPTIONS = [
  {
    key: "includeGeneralManager",
    label: "Líder geral",
    onlyForGeneralManager: true,
  },
  { key: "includeDepartmentManagers", label: "Gerente de ministério" },
  { key: "includeSchedulerManagers", label: "Gerente de escalas" },
];

const NO_LEADERSHIP = {
  includeGeneralManager: false,
  includeDepartmentManagers: false,
  includeSchedulerManagers: false,
};

function groupByMinistry(schedules) {
  const groups = new Map();
  for (const schedule of schedules) {
    const group = groups.get(schedule.ministryId) ?? {
      id: schedule.ministryId,
      name: schedule.ministryName,
      schedules: [],
    };
    group.schedules.push(schedule);
    groups.set(schedule.ministryId, group);
  }
  return [...groups.values()];
}

export function AutoAssignDrawer({ schedules = [], onClose }) {
  const { currentUser, notifySchedulesChanged } = usePrivateWorkspace();
  const toast = useToast();

  const isGeneralManager =
    resolveRoleCode(currentUser) === ROLES.GENERAL_MANAGER;
  const leadershipOptions = LEADERSHIP_OPTIONS.filter(
    (option) => isGeneralManager || !option.onlyForGeneralManager,
  );

  const titleId = useId();
  const leadershipLegendId = useId();
  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const isCleaningUpRef = useRef(false);

  const [counts, setCounts] = useState(() => new Map());
  const [inclusion, setInclusion] = useState(NO_LEADERSHIP);
  const [preview, setPreview] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const [isRedistributing, setIsRedistributing] = useState(false);
  const [redistributionNotice, setRedistributionNotice] = useState("");
  const [formError, setFormError] = useState("");
  const isWorking = isBusy || isRedistributing;

  const groups = useMemo(() => groupByMinistry(schedules), [schedules]);
  const showMinistryHeadings = groups.length > 1;
  const scheduleById = useMemo(
    () => new Map(schedules.map((schedule) => [schedule.id, schedule])),
    [schedules],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    isCleaningUpRef.current = false;
    openRightDrawer(dialog);
    const rafId = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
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
      canCollapse: () => !isWorking,
    });
  }, [isWorking]);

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

  const closeDrawer = () => closeAnimatedRightDrawer(dialogRef.current);

  const toggleSchedule = (schedule) => {
    setFormError("");
    setCounts((prev) => {
      const next = new Map(prev);
      if (next.has(schedule.id)) {
        next.delete(schedule.id);
      } else {
        next.set(
          schedule.id,
          String(Math.max(schedule.assignedCount, DEFAULT_VOLUNTEERS)),
        );
      }
      return next;
    });
  };

  const setCount = (scheduleId, value) => {
    setFormError("");
    setCounts((prev) => new Map(prev).set(scheduleId, value));
  };

  const stepCount = (scheduleId, delta) => {
    const current =
      parseVolunteers(counts.get(scheduleId)) ?? DEFAULT_VOLUNTEERS;
    const next = Math.min(MAX_VOLUNTEERS, Math.max(1, current + delta));
    setCount(scheduleId, String(next));
  };

  const allSelected = schedules.length > 0 && counts.size === schedules.length;

  const toggleAll = () => {
    setFormError("");
    setCounts(
      allSelected
        ? new Map()
        : new Map(
            schedules.map((schedule) => [
              schedule.id,
              counts.get(schedule.id) ??
                String(Math.max(schedule.assignedCount, DEFAULT_VOLUNTEERS)),
            ]),
          ),
    );
  };

  const buildRequest = () => {
    const requests = [];
    for (const [scheduleId, value] of counts) {
      const volunteers = parseVolunteers(value);
      if (!volunteers) return null;
      requests.push({ scheduleId, volunteers });
    }
    return requests;
  };

  const handlePreview = async () => {
    if (counts.size === 0) {
      setFormError("Selecione ao menos uma escala.");
      return;
    }
    const requests = buildRequest();
    if (!requests) {
      setFormError(
        `Informe um número de voluntários entre 1 e ${MAX_VOLUNTEERS} em cada escala selecionada.`,
      );
      return;
    }

    const effectiveInclusion = {
      ...inclusion,
      includeGeneralManager:
        isGeneralManager && inclusion.includeGeneralManager,
    };
    setIsBusy(true);
    const res = await autoAssignSchedules({
      schedules: requests,
      dryRun: true,
      ...effectiveInclusion,
    });
    setIsBusy(false);

    if (!res.ok || !res.data) {
      setFormError(res.error || "Não foi possível calcular a distribuição.");
      return;
    }
    setFormError("");
    setPreview({
      requests,
      inclusion: effectiveInclusion,
      result: res.data,
    });
  };

  const handleRedistribute = async () => {
    if (!preview) return;
    setFormError("");
    setRedistributionNotice("");
    setIsRedistributing(true);
    const res = await autoAssignSchedules({
      schedules: preview.requests,
      dryRun: true,
      differentFromSeed: preview.result.seed,
      ...preview.inclusion,
    });
    setIsRedistributing(false);

    if (!res.ok || !res.data) {
      setFormError(res.error || "Não foi possível refazer a distribuição.");
      return;
    }
    setRedistributionNotice(
      res.data.seed === preview.result.seed
        ? "Não encontramos outra combinação com as regras e a disponibilidade atuais."
        : "Nova distribuição pronta.",
    );
    setPreview({ ...preview, result: res.data });
  };

  const handleConfirm = async () => {
    if (!preview) return;
    setIsBusy(true);
    const res = await autoAssignSchedules({
      schedules: preview.requests,
      seed: preview.result.seed,
      ...preview.inclusion,
    });
    setIsBusy(false);

    if (!res.ok || !res.data) {
      setFormError(res.error || "Não foi possível salvar a distribuição.");
      return;
    }

    notifySchedulesChanged();
    const people = uniquePeopleIn(res.data);
    await closeDrawerAfterSave(dialogRef.current, {
      label: people === 1 ? "1 escalada" : `${people} escaladas`,
    });
    toast.success(
      people === 1
        ? "1 pessoa escalada pela distribuição automática."
        : `${people} pessoas escaladas pela distribuição automática.`,
    );
  };

  const result = preview?.result;

  return (
    <dialog
      ref={dialogRef}
      data-side-drawer="right"
      aria-labelledby={titleId}
      className={drawerStyles.scheduleDrawer}
      onCancel={(event) => {
        if (event.cancelable) {
          event.preventDefault();
          if (!isWorking) closeDrawer();
        }
      }}
      onClose={handleDialogClose}
    >
      <div className={formStyles.header}>
        <button
          ref={closeBtnRef}
          type="button"
          aria-label="Fechar distribuição automática"
          disabled={isWorking}
          className={actionStyles.closeButton}
          onClick={closeDrawer}
        >
          <CloseIcon />
        </button>

        <h2 id={titleId} className={actionStyles.title}>
          {result ? "Confira a distribuição" : "Distribuição automática"}
        </h2>
      </div>

      <div className={drawerStyles.scheduleDrawerForm}>
        <div className={drawerStyles.scheduleDrawerBody}>
          {!result ? (
            schedules.length === 0 ? (
              <p className={drawerStyles.recurringEmptyNote}>
                Nenhuma escala disponível para distribuir no período liberado.
              </p>
            ) : (
              <>
                <p className={styles.intro}>
                  O sistema escolhe quem está disponível, respeitando ausências
                  e sem repetir a pessoa no mesmo dia.
                </p>

                <fieldset
                  aria-labelledby={leadershipLegendId}
                  className={styles.section}
                >
                  <legend
                    id={leadershipLegendId}
                    className={styles.sectionTitle}
                  >
                    Incluir também
                  </legend>
                  <p className={styles.hint}>
                    Por padrão, só os voluntários entram.
                  </p>
                  <div className={styles.chipRow}>
                    {leadershipOptions.map((option) => {
                      const isChecked = inclusion[option.key];
                      return (
                        <label
                          key={option.key}
                          className={`${styles.chip} ${
                            isChecked ? styles.chipActive : ""
                          }`}
                        >
                          <input
                            type="checkbox"
                            name={option.key}
                            checked={isChecked}
                            disabled={isWorking}
                            className={styles.chipInput}
                            onChange={(event) => {
                              const { checked } = event.currentTarget;
                              setInclusion((prev) => ({
                                ...prev,
                                [option.key]: checked,
                              }));
                              setFormError("");
                            }}
                          />
                          {isChecked ? (
                            <CheckIcon className={styles.chipIcon} />
                          ) : (
                            <PlusIcon className={styles.chipIcon} />
                          )}
                          <span>{option.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                <section
                  aria-labelledby={`${titleId}-schedules`}
                  className={styles.section}
                >
                  <div className={styles.listToolbar}>
                    <h3
                      id={`${titleId}-schedules`}
                      className={styles.sectionTitle}
                    >
                      Escalas
                      {counts.size > 0 && (
                        <span className={styles.countBadge}>
                          {counts.size}/{schedules.length}
                        </span>
                      )}
                    </h3>
                    <button
                      type="button"
                      className={styles.textButton}
                      onClick={toggleAll}
                    >
                      {allSelected ? "Limpar" : "Selecionar todas"}
                    </button>
                  </div>
                  <p className={styles.hint}>
                    Marque as escalas e quantas pessoas cada uma precisa.
                  </p>

                  {groups.map((group) => (
                    <div
                      key={group.id}
                      role="group"
                      aria-label={group.name}
                      className={styles.group}
                    >
                      {showMinistryHeadings && (
                        <h4 className={styles.groupTitle}>{group.name}</h4>
                      )}
                      <ul className={styles.scheduleList}>
                        {group.schedules.map((schedule) => {
                          const value = counts.get(schedule.id);
                          const isSelected = value !== undefined;
                          const parsed = parseVolunteers(value);

                          return (
                            <li
                              key={schedule.id}
                              className={`${styles.scheduleRow} ${
                                isSelected ? styles.scheduleRowSelected : ""
                              }`}
                            >
                              <label className={styles.scheduleMain}>
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  className={styles.checkbox}
                                  onChange={() => toggleSchedule(schedule)}
                                />
                                <span
                                  className={styles.dateTile}
                                  aria-hidden="true"
                                >
                                  <span className={styles.dateDay}>
                                    {schedule.day}
                                  </span>
                                  <span className={styles.dateMonth}>
                                    {schedule.monthShort}
                                  </span>
                                </span>
                                <span className={styles.scheduleText}>
                                  <span className={styles.scheduleName}>
                                    {schedule.title}
                                    {!schedule.published && (
                                      <span className={styles.draftTag}>
                                        Rascunho
                                      </span>
                                    )}
                                  </span>
                                  <span className={styles.scheduleMeta}>
                                    <span className="visually-hidden">
                                      {schedule.fullDateLabel},{" "}
                                    </span>
                                    <span aria-hidden="true">
                                      {schedule.weekdayFull} •{" "}
                                    </span>
                                    {schedule.time}
                                  </span>
                                </span>
                              </label>

                              {isSelected && (
                                <div
                                  role="group"
                                  aria-label={`Pessoas em ${schedule.title}`}
                                  className={styles.stepper}
                                >
                                  <button
                                    type="button"
                                    aria-label="Uma pessoa a menos"
                                    disabled={isWorking || (parsed ?? 1) <= 1}
                                    className={styles.stepperButton}
                                    onClick={() => stepCount(schedule.id, -1)}
                                  >
                                    <MinusIcon />
                                  </button>
                                  <input
                                    type="number"
                                    inputMode="numeric"
                                    min={1}
                                    max={MAX_VOLUNTEERS}
                                    step={1}
                                    value={value}
                                    aria-label="Quantidade de pessoas"
                                    aria-invalid={parsed ? "false" : "true"}
                                    className={`${styles.stepperInput} ${
                                      parsed ? "" : styles.stepperInputError
                                    }`}
                                    onChange={(event) =>
                                      setCount(
                                        schedule.id,
                                        event.currentTarget.value,
                                      )
                                    }
                                  />
                                  <button
                                    type="button"
                                    aria-label="Uma pessoa a mais"
                                    disabled={
                                      isWorking ||
                                      (parsed ?? 0) >= MAX_VOLUNTEERS
                                    }
                                    className={styles.stepperButton}
                                    onClick={() => stepCount(schedule.id, 1)}
                                  >
                                    <PlusIcon />
                                  </button>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </section>
              </>
            )
          ) : (
            <>
              <p className={styles.intro}>
                Nada é salvo até você confirmar. Redistribua para ver outra
                combinação de pessoas.
              </p>

              <dl className={styles.stats}>
                <div className={styles.stat}>
                  <dt>Preenchidas</dt>
                  <dd>{result.assignedTotal}</dd>
                </div>
                <div className={styles.stat}>
                  <dt>Pessoas</dt>
                  <dd>{uniquePeopleIn(result)}</dd>
                </div>
                {result.missingTotal > 0 && (
                  <div className={`${styles.stat} ${styles.statWarning}`}>
                    <dt>Sem ninguém</dt>
                    <dd>{result.missingTotal}</dd>
                  </div>
                )}
              </dl>

              <div className={styles.redistribute}>
                <button
                  type="button"
                  disabled={isWorking || result.assignedTotal === 0}
                  className={styles.redistributeButton}
                  onClick={handleRedistribute}
                >
                  <ShuffleIcon className={styles.redistributeIcon} />
                  {isRedistributing ? "Redistribuindo…" : "Redistribuir"}
                </button>
                <p role="status" className={styles.redistributeNotice}>
                  {redistributionNotice}
                </p>
              </div>

              <ul className={styles.resultList}>
                {result.schedules.map((item) => {
                  const original = scheduleById.get(item.schedule.id);
                  return (
                    <li key={item.schedule.id} className={styles.resultCard}>
                      <div className={styles.resultHeader}>
                        {original && (
                          <span className={styles.dateTile} aria-hidden="true">
                            <span className={styles.dateDay}>
                              {original.day}
                            </span>
                            <span className={styles.dateMonth}>
                              {original.monthShort}
                            </span>
                          </span>
                        )}
                        <span className={styles.scheduleText}>
                          <span className={styles.scheduleName}>
                            {original?.title ?? item.schedule.name}
                          </span>
                          <span className={styles.scheduleMeta}>
                            {original
                              ? `${original.weekdayFull} • ${original.time}`
                              : item.schedule.department?.name}
                          </span>
                        </span>
                        {item.missing > 0 && (
                          <span className={styles.missingTag}>
                            <AlertTriangleIcon className={styles.missingIcon} />
                            Faltam {item.missing}
                          </span>
                        )}
                      </div>

                      {item.assigned.length === 0 ? (
                        <p className={styles.resultEmpty}>
                          {item.missing > 0
                            ? "Ninguém disponível"
                            : "Nada a adicionar"}
                        </p>
                      ) : (
                        <ul className={styles.pickList}>
                          {item.assigned.map((pick) => (
                            <li
                              key={pick.credential.id}
                              className={styles.pickItem}
                            >
                              <CheckIcon className={styles.pickIcon} />
                              <span>{pick.credential.name}</span>
                              {pick.worshipConflict && (
                                <span
                                  className={styles.worshipTag}
                                  title="Horário do culto que a pessoa frequenta"
                                >
                                  <ChurchIcon className={styles.worshipIcon} />
                                  Culto
                                </span>
                              )}
                              {pick.sameDayConflict && (
                                <span
                                  className={styles.sameDayTag}
                                  title="Outra escala no mesmo dia"
                                >
                                  Mesmo dia
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {formError && (
            <div className={drawerStyles.formBannerError} role="alert">
              <AlertCircleIcon className={drawerStyles.fieldErrorIcon} />
              <span>{formError}</span>
            </div>
          )}
        </div>

        <div className={`${formStyles.footer} ${saveFooterClassName}`}>
          {result ? (
            <>
              <button
                type="button"
                disabled={isWorking}
                className={actionStyles.cancelButton}
                onClick={() => {
                  setPreview(null);
                  setRedistributionNotice("");
                  setFormError("");
                }}
              >
                Voltar
              </button>
              <SaveButton
                key="confirm"
                type="button"
                isSaving={isBusy}
                disabled={isWorking || result.assignedTotal === 0}
                className={actionStyles.confirmButton}
                onClick={handleConfirm}
              >
                <span>Confirmar</span>
              </SaveButton>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={isWorking}
                className={actionStyles.cancelButton}
                onClick={closeDrawer}
              >
                Cancelar
              </button>
              <SaveButton
                key="preview"
                type="button"
                isSaving={isBusy}
                disabled={isWorking || schedules.length === 0}
                className={actionStyles.confirmButton}
                onClick={handlePreview}
              >
                <span>Ver distribuição</span>
              </SaveButton>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
