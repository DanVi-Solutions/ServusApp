"use client";

import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ChevronDownIcon, SwapIcon } from "@/components/ui/icons";
import styles from "./ScheduleTeam.module.css";

const STACK_LIMIT = 5;
const STAGGER_STEPS = 6;

const TONE_WORDS = {
  confirmed: ["confirmado", "confirmados"],
  present: ["presente", "presentes"],
  pending: ["a confirmar", "a confirmar"],
  swap: ["em troca", "em troca"],
  declined: ["não vai", "não vão"],
};

const countLabel = (count, [singular, plural]) =>
  `${count} ${count === 1 ? singular : plural}`;

function countByTone(members) {
  return members.reduce((counts, member) => {
    counts[member.tone] = (counts[member.tone] ?? 0) + 1;
    return counts;
  }, {});
}

function describeTeam({ total, counts, isDraft, capacity }) {
  if (isDraft) {
    return {
      headline: countLabel(total, ["escalado", "escalados"]),
      detail: "Status aparece após publicar",
    };
  }

  const confirmedTotal = (counts.confirmed ?? 0) + (counts.present ?? 0);
  const headline = capacity
    ? `${total} de ${capacity} vagas preenchidas`
    : `${confirmedTotal} de ${countLabel(total, ["confirmado", "confirmados"])}`;
  const detailTones = capacity
    ? ["confirmed", "present", "pending", "swap", "declined"]
    : ["present", "pending", "swap", "declined"];
  const detail = detailTones
    .filter((tone) => counts[tone])
    .map((tone) => countLabel(counts[tone], TONE_WORDS[tone]))
    .join(" · ");

  return { headline, detail: detail || "Equipe confirmada" };
}

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function ScheduleTeam({ members, isDraft, capacity, onReplace }) {
  const listId = useId();
  const transitionPrefix = `team${listId.replace(/[^a-zA-Z0-9]/g, "")}`;
  const rootRef = useRef(null);
  const [isExpanded, setIsExpanded] = useState(() =>
    members.some((member) => member.canReplace),
  );

  const counts = countByTone(members);
  const { headline, detail } = describeTeam({
    total: members.length,
    counts,
    isDraft,
    capacity,
  });
  const stackMembers = members.slice(0, STACK_LIMIT);
  const hiddenCount = members.length - stackMembers.length;

  const nameAvatars = (clear = false) => {
    rootRef.current
      ?.querySelectorAll("[data-team-avatar]")
      .forEach((avatar, index) => {
        avatar.style.viewTransitionName = clear
          ? ""
          : `${transitionPrefix}-${index}`;
        avatar.style.viewTransitionClass = clear
          ? ""
          : `team-avatar team-step-${Math.min(index, STAGGER_STEPS - 1)}`;
      });
  };

  const toggle = () => {
    const next = !isExpanded;
    if (
      typeof document.startViewTransition !== "function" ||
      prefersReducedMotion()
    ) {
      setIsExpanded(next);
      return;
    }

    nameAvatars();
    const transition = document.startViewTransition(() => {
      flushSync(() => setIsExpanded(next));
      nameAvatars();
    });
    transition.finished.finally(() => nameAvatars(true));
  };

  return (
    <div
      ref={rootRef}
      className={styles.team}
      data-expanded={isExpanded ? "true" : undefined}
    >
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={isExpanded}
        aria-controls={listId}
        onClick={toggle}
      >
        {!isExpanded && (
          <span className={styles.stack} aria-hidden="true">
            {stackMembers.map((member) => (
              <span
                key={member.id}
                data-team-avatar=""
                data-tone={member.tone}
                className={styles.avatar}
              >
                {member.initials}
              </span>
            ))}
            {hiddenCount > 0 && (
              <span className={styles.stackMore}>+{hiddenCount}</span>
            )}
          </span>
        )}

        <span className={styles.summary}>
          <strong className={styles.headline}>{headline}</strong>
          <span className={styles.detail}>{detail}</span>
        </span>

        <span className={styles.chevron} aria-hidden="true">
          <ChevronDownIcon />
        </span>
      </button>

      {isExpanded && (
        <ul id={listId} className={styles.list}>
          {members.map((member, index) => (
            <li
              key={member.id}
              data-tone={member.tone}
              data-has-action={member.canReplace ? "true" : undefined}
              className={styles.member}
              style={{ "--i": index }}
            >
              <span data-team-avatar="" className={styles.avatar}>
                {member.initials}
              </span>
              <span className={styles.memberText}>
                <span className={styles.memberName}>{member.name}</span>
                <span className={styles.memberStatus}>
                  <span className={styles.memberStatusLabel}>
                    {member.label}
                  </span>
                </span>
              </span>
              {member.canReplace && (
                <button
                  type="button"
                  className={styles.replaceButton}
                  onClick={() => onReplace(member)}
                >
                  <SwapIcon />
                  <span>Substituir</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
