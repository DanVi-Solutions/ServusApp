"use client";

import { useId } from "react";
import { AlertCircleIcon, CheckIcon, MonitorIcon } from "@/components/ui/icons";
import {
  DEFAULT_SCREEN_LEAD_MINUTES,
  MAX_SCREEN_LEAD_MINUTES,
  findScreenConflict,
  formatTimeOfDay,
} from "../utils/programFormat";
import styles from "./LiturgyDrawer.module.css";

export const initialLeadOf = (minutes = 0) => ({
  enabled: minutes > 0,
  minutes: String(minutes > 0 ? minutes : DEFAULT_SCREEN_LEAD_MINUTES),
});

export const leadMinutesOf = (lead) =>
  lead?.enabled ? Number.parseInt(lead.minutes, 10) || 0 : 0;

export function validateLead(lead) {
  if (!lead?.enabled) return "";
  const minutes = Number(lead.minutes);
  if (!Number.isInteger(minutes) || minutes < 1) {
    return "Informe os minutos de antecedência.";
  }
  if (minutes > MAX_SCREEN_LEAD_MINUTES) {
    return `Use no máximo ${MAX_SCREEN_LEAD_MINUTES} minutos.`;
  }
  return "";
}

const describeConflict = (conflict) =>
  `${conflict.name} (${formatTimeOfDay(conflict.from)} às ${formatTimeOfDay(conflict.until)})`;

export function hasScreenProblem(screens, value, wanted, lead, programId) {
  if (!value) return false;
  if (validateLead(lead)) return true;
  const screen = screens.find((item) => item.id === value);
  return Boolean(screen && findScreenConflict(screen, wanted, programId));
}

export function ScreenPicker({
  screens,
  value,
  wanted,
  programId = null,
  lead,
  onLeadChange,
  onChange,
  disabled = false,
  showLead = true,
  allowNone = true,
}) {
  const leadInputId = useId();
  const leadErrorId = `${leadInputId}-error`;

  if (screens.length === 0) {
    return (
      <p className={styles.emptyNote}>
        Nenhuma tela de retorno cadastrada. O gerente ou o líder geral do
        ministério pode criá-las na aba Telas de retorno.
      </p>
    );
  }

  const leadError = validateLead(lead);

  return (
    <ul className={styles.optionList}>
      {allowNone && (
        <li>
          <button
            type="button"
            aria-pressed={!value}
            disabled={disabled}
            className={styles.optionCard}
            onClick={() => onChange("")}
          >
            <span className={styles.optionText}>
              <span className={styles.optionTitle}>Sem tela por enquanto</span>
              <span className={styles.optionMeta}>
                Você pode escolher a tela depois
              </span>
            </span>
            {!value && (
              <span className={styles.optionCheck} aria-hidden="true">
                <CheckIcon />
              </span>
            )}
          </button>
        </li>
      )}
      {screens.map((screen) => {
        const conflict = findScreenConflict(screen, wanted, programId);
        const isSelected = value === screen.id;
        return (
          <li
            key={screen.id}
            className={styles.optionGroup}
            data-selected={isSelected || undefined}
          >
            <button
              type="button"
              aria-pressed={isSelected}
              disabled={disabled || (Boolean(conflict) && !isSelected)}
              className={styles.optionCard}
              onClick={() => onChange(screen.id)}
            >
              <span className={styles.optionIcon} aria-hidden="true">
                <MonitorIcon />
              </span>
              <span className={styles.optionText}>
                <span className={styles.optionTitle}>{screen.name}</span>
                {conflict && (
                  <span className={styles.optionMeta}>
                    {describeConflict(conflict)}
                  </span>
                )}
              </span>
              {isSelected && !conflict ? (
                <span className={styles.optionCheck} aria-hidden="true">
                  <CheckIcon />
                </span>
              ) : (
                <span
                  className={styles.optionPill}
                  data-status={conflict ? "CONFLICT" : "FREE"}
                >
                  {conflict ? "Reservado no período" : "Disponível"}
                </span>
              )}
            </button>
            {isSelected && (showLead || conflict) && (
              <LeadControls
                showLead={showLead}
                screen={screen}
                conflict={conflict}
                lead={lead}
                leadError={leadError}
                leadInputId={leadInputId}
                leadErrorId={leadErrorId}
                disabled={disabled}
                onLeadChange={onLeadChange}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

function LeadControls({
  showLead,
  screen,
  conflict,
  lead,
  leadError,
  leadInputId,
  leadErrorId,
  disabled,
  onLeadChange,
}) {
  return (
    <>
      {showLead && (
        <div className={styles.leadBox}>
          <label className={styles.leadToggle}>
            <input
              type="checkbox"
              role="switch"
              className={styles.switchInput}
              checked={Boolean(lead?.enabled)}
              disabled={disabled}
              onChange={(event) =>
                onLeadChange({ ...lead, enabled: event.currentTarget.checked })
              }
            />
            <span>Reservar a tela com antecedência</span>
          </label>
          {lead?.enabled && (
            <div
              className={`${styles.leadMinutesField} ${leadError ? styles.leadMinutesFieldError : ""}`}
            >
              <input
                id={leadInputId}
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_SCREEN_LEAD_MINUTES}
                step={5}
                value={lead.minutes}
                disabled={disabled}
                aria-label="Minutos de antecedência da reserva"
                aria-invalid={leadError ? "true" : "false"}
                aria-describedby={leadError ? leadErrorId : undefined}
                className={styles.leadMinutesInput}
                onChange={(event) =>
                  onLeadChange({ ...lead, minutes: event.currentTarget.value })
                }
              />
              <span className={styles.leadMinutesSuffix}>min</span>
            </div>
          )}
        </div>
      )}

      {((showLead && leadError) || conflict) && (
        <div id={leadErrorId} className={styles.leadError} role="alert">
          <AlertCircleIcon />
          <span>
            {(showLead && leadError) ||
              `Neste período, a tela ${screen.name} já está reservada para ${describeConflict(conflict)}.`}
          </span>
        </div>
      )}
    </>
  );
}
