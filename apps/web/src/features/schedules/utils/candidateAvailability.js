import { worshipServiceLabel } from "@/lib/worshipServices";

export const isUnavailableMember = (availability) =>
  Boolean(
    availability &&
    (!availability.hasWeeklyAvailability || availability.isUnavailable),
  );

export const missesWorship = (availability) =>
  Boolean(availability?.worshipConflict);

export const isBookedNearby = (member) =>
  Boolean(member.availability?.scheduleConflict);

const listFormatter = new Intl.ListFormat("pt-BR", {
  style: "long",
  type: "conjunction",
});

export const describeRemovedAssignees = (removedAssignees) => {
  const names = listFormatter.format(
    removedAssignees.map((removed) => removed.credential.name),
  );
  const reason =
    removedAssignees.length === 1
      ? `${names} saiu da escala porque tem outra escala perto do novo horário.`
      : `${names} saíram da escala porque têm outra escala perto do novo horário.`;
  return `${reason} Escale outra pessoa se precisar.`;
};

export const needsAttention = (availability) =>
  isUnavailableMember(availability) || missesWorship(availability);

export const availabilityRank = (availability) => {
  if (availability?.scheduleConflict) return 6;
  const unavailableRank = !isUnavailableMember(availability)
    ? 0
    : availability?.isUnavailable
      ? 2
      : 1;
  return unavailableRank * 2 + (missesWorship(availability) ? 1 : 0);
};

export const attentionReasons = (availability) => [
  ...(isUnavailableMember(availability)
    ? [
        availability.isUnavailable
          ? "registrou ausência neste horário"
          : "não marcou disponibilidade neste dia e período",
      ]
    : []),
  ...(missesWorship(availability)
    ? [
        `vai deixar de ir ao próprio culto (domingo, ${worshipServiceLabel(availability.worshipService)})`,
      ]
    : []),
];

export const ASSIGNMENT_WARNING_LABELS = {
  NO_WEEKLY_AVAILABILITY: "sem disponibilidade semanal marcada",
  UNAVAILABLE: "com ausência registrada no horário",
  WORSHIP_SERVICE: "no horário do culto da pessoa",
  OVER_CAPACITY: "acima da capacidade informada",
};
