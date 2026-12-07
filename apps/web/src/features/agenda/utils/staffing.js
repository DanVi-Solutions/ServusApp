export const STAFFING = Object.freeze({
  DRAFT: "draft",
  EMPTY: "empty",
  AWAITING_SUBSTITUTION: "awaiting_substitution",
  AWAITING_CONFIRMATION: "awaiting_confirmation",
  CONFIRMED: "confirmed",
});

export const STAFFING_LABEL = Object.freeze({
  [STAFFING.DRAFT]: "Escala em rascunho",
  [STAFFING.EMPTY]: "Publicada, sem voluntários",
  [STAFFING.AWAITING_CONFIRMATION]: "Aguardando confirmação",
  [STAFFING.AWAITING_SUBSTITUTION]: "Aguardando substituição",
  [STAFFING.CONFIRMED]: "Confirmada",
});

export const PERSON_STATUS_LABEL = Object.freeze({
  [STAFFING.AWAITING_CONFIRMATION]: "A confirmar",
  [STAFFING.AWAITING_SUBSTITUTION]: "Não pode ir",
  [STAFFING.CONFIRMED]: "Confirmado",
});

export const STAFFING_LEGEND = [
  STAFFING.DRAFT,
  STAFFING.EMPTY,
  STAFFING.AWAITING_CONFIRMATION,
  STAFFING.AWAITING_SUBSTITUTION,
  STAFFING.CONFIRMED,
];

export const hasStaffing = (event) =>
  event.departments.some((department) => department.staffing);
