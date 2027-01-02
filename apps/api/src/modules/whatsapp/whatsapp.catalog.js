import { env } from "../../config/env.js";

export const WHATSAPP_EVENTS = Object.freeze([
  {
    key: "SCHEDULE_ASSIGNED",
    label: "Nova escala atribuída",
    description: "Avisa voluntários escalados quando uma escala ou mais são publicadas.",
    audience: "VOLUNTEER",
    templates: ["servus_nova_escala", "servus_novas_escalas"],
  },
  {
    key: "SCHEDULE_REMINDER",
    label: "Lembrete 24h antes",
    description:
      "Lembra os voluntários cerca de 24 horas antes da escala, pedindo a confirmação de quem ainda está pendente.",
    audience: "VOLUNTEER",
    templates: ["servus_lembrete_escala_pendente", "servus_lembrete_escala_confirmada"],
  },
  {
    key: "SCHEDULE_RESCHEDULED",
    label: "Mudança de horário",
    description: "Avisa escalados quando a data ou horário muda.",
    audience: "VOLUNTEER",
    templates: ["servus_escala_novo_horario"],
  },
  {
    key: "SCHEDULE_CANCELLED",
    label: "Escala cancelada",
    description: "Avisa escalados quando uma escala ou evento da agenda é cancelado.",
    audience: "VOLUNTEER",
    templates: ["servus_escala_cancelada"],
  },
  {
    key: "SCHEDULE_UNASSIGNED",
    label: "Saída ou remoção da escala",
    description: "Avisa quando a pessoa sai por remoção, substituição, conflito ou evento remarcado.",
    audience: "VOLUNTEER",
    templates: ["servus_saida_escala"],
  },
  {
    key: "CHANGE_REQUEST_RECEIVED",
    label: "Pedido de substituição recebido",
    description: "Avisa a pessoa indicada para assumir uma vaga em uma escala.",
    audience: "VOLUNTEER",
    templates: ["servus_pedido_substituicao"],
  },
  {
    key: "CHANGE_REQUEST_ACCEPTED",
    label: "Substituição aceita",
    description: "Avisa quem pediu a troca que o substituto aceitou a vaga.",
    audience: "VOLUNTEER",
    templates: ["servus_substituicao_aceita"],
  },
  {
    key: "CHANGE_REQUEST_REJECTED",
    label: "Substituição recusada",
    description: "Avisa quem pediu a troca que precisa escolher outro substituto.",
    audience: "VOLUNTEER",
    templates: ["servus_substituicao_recusada"],
  },
  {
    key: "ASSIGNMENT_DECLINED",
    label: "Vaga aberta na escala",
    description:
      "Avisa por prioridade (Responsável das Escalas → Gerente → Líder Geral → Administrador) quando alguém recusa sem substituto ou exclui a conta.",
    audience: "LEADERSHIP",
    templates: ["servus_vaga_aberta_lider"],
  },
  {
    key: "UNAVAILABILITY_CONFLICT",
    label: "Ausência em escala publicada",
    description:
      "Avisa por prioridade (Responsável das Escalas → Gerente → Líder Geral → Administrador) quando um voluntário registra ausência sobre uma escala.",
    audience: "LEADERSHIP",
    templates: ["servus_ausencia_escala_lider"],
  },
]);

export const WHATSAPP_EVENT_KEYS = Object.freeze(WHATSAPP_EVENTS.map((event) => event.key));

export const WHATSAPP_LEADERSHIP_EVENT_KEYS = Object.freeze(
  WHATSAPP_EVENTS.filter((event) => event.audience === "LEADERSHIP").map((event) => event.key),
);

export const WHATSAPP_LEADERSHIP_ROLE_PRIORITY = Object.freeze([
  "SCHEDULER_MANAGER",
  "DEPARTMENT_MANAGER",
  "GENERAL_MANAGER",
  "ADMINISTRATOR",
]);

export const WHATSAPP_EVENT_META = Object.freeze(
  Object.fromEntries(WHATSAPP_EVENTS.map((event) => [event.key, event])),
);

export const WHATSAPP_TEMPLATES = Object.freeze({
  servus_nova_escala: {
    eventKey: "SCHEDULE_ASSIGNED",
    parameters: ["nome", "escala", "ministerio", "data_hora"],
  },
  servus_novas_escalas: {
    eventKey: "SCHEDULE_ASSIGNED",
    parameters: ["nome", "quantidade", "escala", "ministerio", "data_hora"],
  },
  servus_lembrete_escala_pendente: {
    eventKey: "SCHEDULE_REMINDER",
    parameters: ["nome", "escala", "ministerio", "hora"],
  },
  servus_lembrete_escala_confirmada: {
    eventKey: "SCHEDULE_REMINDER",
    parameters: ["nome", "escala", "ministerio", "hora"],
  },
  servus_escala_novo_horario: {
    eventKey: "SCHEDULE_RESCHEDULED",
    parameters: ["nome", "escala", "ministerio", "data_hora"],
  },
  servus_escala_cancelada: {
    eventKey: "SCHEDULE_CANCELLED",
    parameters: ["nome", "escala", "ministerio", "data_hora"],
  },
  servus_saida_escala: {
    eventKey: "SCHEDULE_UNASSIGNED",
    parameters: ["nome", "escala", "ministerio", "data_hora", "motivo"],
  },
  servus_pedido_substituicao: {
    eventKey: "CHANGE_REQUEST_RECEIVED",
    parameters: ["nome", "solicitante", "escala", "ministerio", "data_hora"],
  },
  servus_substituicao_aceita: {
    eventKey: "CHANGE_REQUEST_ACCEPTED",
    parameters: ["nome", "substituto", "escala", "ministerio", "data_hora"],
  },
  servus_substituicao_recusada: {
    eventKey: "CHANGE_REQUEST_REJECTED",
    parameters: ["nome", "substituto", "escala", "ministerio", "data_hora"],
  },
  servus_vaga_aberta_lider: {
    eventKey: "ASSIGNMENT_DECLINED",
    parameters: ["nome", "voluntario", "escala", "ministerio", "data_hora"],
  },
  servus_ausencia_escala_lider: {
    eventKey: "UNAVAILABILITY_CONFLICT",
    parameters: ["nome", "voluntario", "escala", "ministerio", "data_hora"],
  },
});

const SHORT_WEEKDAY_AND_TIME = new Intl.DateTimeFormat("pt-BR", {
  timeZone: env.APP_TIME_ZONE,
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

const TIME_ONLY = new Intl.DateTimeFormat("pt-BR", {
  timeZone: env.APP_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

export function formatWhatsAppMoment(date) {
  const value = date instanceof Date ? date : new Date(date);
  const parts = Object.fromEntries(SHORT_WEEKDAY_AND_TIME.formatToParts(value).map((part) => [part.type, part.value]));
  const rawWeekday = String(parts.weekday ?? "").trim();
  const weekday = rawWeekday.endsWith(".") ? rawWeekday : `${rawWeekday}.`;
  return `${weekday}, ${parts.day}/${parts.month} às ${parts.hour}:${parts.minute}`;
}

export function formatWhatsAppClock(date) {
  const value = date instanceof Date ? date : new Date(date);
  return TIME_ONLY.format(value);
}

export function sanitizeTemplateParam(value, maxLength = 200) {
  const cleaned = String(value ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!cleaned) return "-";
  return cleaned.length <= maxLength ? cleaned : `${cleaned.slice(0, maxLength - 1)}…`;
}

export function buildTemplateBodyParameters(templateName, values) {
  const template = WHATSAPP_TEMPLATES[templateName];
  if (!template) {
    throw new Error(`Template WhatsApp desconhecido: ${templateName}`);
  }
  return template.parameters.map((parameterName) => ({
    type: "text",
    parameter_name: parameterName,
    text: sanitizeTemplateParam(values[parameterName]),
  }));
}
