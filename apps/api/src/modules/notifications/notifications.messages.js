import { formatClock, formatDay, formatMoment, formatMonthName } from "../../shared/time/formatting.js";
import { localDateOf } from "../../shared/time/zonedTime.js";
import { formatWhatsAppClock, formatWhatsAppMoment } from "../whatsapp/whatsapp.catalog.js";

const ROLE_LABELS = {
  DEVELOPER: "Desenvolvedor",
  ADMINISTRATOR: "Administrador",
  GENERAL_MANAGER: "Líder Geral",
  DEPARTMENT_MANAGER: "Gerente do Ministério",
  SCHEDULER_MANAGER: "Responsável das Escalas",
  VOLUNTEER: "Membro Voluntário",
};

const SCHEDULE_PAGE = "/schedule";
const CONFLICTS_PAGE = `${SCHEDULE_PAGE}?conflicts=1`;
const CONFIRM_PRESENCE = "Confirme sua presença no app.";
const PARTICIPANTS_PAGE = "/participants";
const PROFILE_PAGE = "/profile";
const DEMANDS_PAGE = "/demands";
const AVAILABILITY_PAGE = "/availability";
const AGENDA_PAGE = "/agenda";
const programPage = (id) => `/liturgy?programacao=${encodeURIComponent(id)}`;

const scheduleLabel = (schedule) => `${schedule.name} (${schedule.department.name})`;
const when = (schedule) => formatMoment(schedule.scheduleAt);
const countOf = (count, singular, plural) => `${count} ${count === 1 ? singular : plural}`;
const listNames = (names) =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`;

const BODY_LIMIT = 255;

function listSchedules(schedules, closing) {
  const lines = schedules.map((schedule) => `• ${when(schedule)}: ${scheduleLabel(schedule)}`);
  const compose = (shown) =>
    [
      ...lines.slice(0, shown),
      ...(shown < lines.length ? [`e mais ${countOf(lines.length - shown, "escala", "escalas")}`] : []),
      closing,
    ].join("\n");

  let shown = lines.length;
  while (shown > 1 && compose(shown).length > BODY_LIMIT) shown -= 1;
  return compose(shown);
}

function aboutSchedules(type, schedules, title, closing) {
  return {
    type,
    title,
    body: listSchedules(schedules, closing),
    summary: closing,
    link: SCHEDULE_PAGE,
    scheduleId: null,
    scheduleIds: schedules.map((schedule) => schedule.id),
  };
}

function aboutSchedule(type, schedule, title, body) {
  return { type, title, body, link: SCHEDULE_PAGE, scheduleId: schedule.id };
}

function aboutDemand(type, title, body) {
  return { type, title, body, link: DEMANDS_PAGE, scheduleId: null };
}

function isTomorrowInAppTimeZone(scheduleAt, referenceNow) {
  const targetDay = localDateOf(scheduleAt instanceof Date ? scheduleAt : new Date(scheduleAt));
  const tomorrow = Temporal.PlainDate.from(
    localDateOf(referenceNow instanceof Date ? referenceNow : new Date(referenceNow)),
  )
    .add({ days: 1 })
    .toString();
  return targetDay === tomorrow;
}

export const messages = {
  scheduleAssigned: (schedule) => ({
    ...aboutSchedule(
      "SCHEDULE_ASSIGNED",
      schedule,
      "Você está em uma nova escala",
      `${scheduleLabel(schedule)} — ${when(schedule)}. ${CONFIRM_PRESENCE}`,
    ),
    whatsapp: {
      eventKey: "SCHEDULE_ASSIGNED",
      templateName: "servus_nova_escala",
      departmentId: schedule.department.id,
      params: {
        escala: schedule.name,
        ministerio: schedule.department.name,
        data_hora: formatWhatsAppMoment(schedule.scheduleAt),
      },
    },
  }),

  schedulesAssigned: (schedules) => {
    const ordered = [...schedules].sort((a, b) => new Date(a.scheduleAt) - new Date(b.scheduleAt));
    const next = ordered[0];
    return {
      ...aboutSchedules(
        "SCHEDULE_ASSIGNED",
        schedules,
        `Você está em ${schedules.length} novas escalas`,
        CONFIRM_PRESENCE,
      ),
      ...(next && {
        whatsapp: {
          eventKey: "SCHEDULE_ASSIGNED",
          templateName: "servus_novas_escalas",
          departmentId: next.department.id,
          params: {
            quantidade: String(schedules.length),
            escala: next.name,
            ministerio: next.department.name,
            data_hora: formatWhatsAppMoment(next.scheduleAt),
          },
        },
      }),
    };
  },

  scheduleUnassigned: (schedule) => ({
    ...aboutSchedule(
      "SCHEDULE_UNASSIGNED",
      schedule,
      "Você não está mais em uma escala",
      `Os líderes tiraram você de ${scheduleLabel(schedule)} — ${when(schedule)}.`,
    ),
    whatsapp: {
      eventKey: "SCHEDULE_UNASSIGNED",
      templateName: "servus_saida_escala",
      departmentId: schedule.department.id,
      params: {
        escala: schedule.name,
        ministerio: schedule.department.name,
        data_hora: formatWhatsAppMoment(schedule.scheduleAt),
        motivo: "remoção pela liderança",
      },
    },
  }),

  scheduleReplaced: (schedule) => ({
    ...aboutSchedule(
      "SCHEDULE_UNASSIGNED",
      schedule,
      "Sua vaga foi preenchida",
      `Os líderes escolheram outra pessoa para o seu lugar em ${scheduleLabel(schedule)} — ${when(schedule)}.`,
    ),
    whatsapp: {
      eventKey: "SCHEDULE_UNASSIGNED",
      templateName: "servus_saida_escala",
      departmentId: schedule.department.id,
      params: {
        escala: schedule.name,
        ministerio: schedule.department.name,
        data_hora: formatWhatsAppMoment(schedule.scheduleAt),
        motivo: "sua vaga foi preenchida por outra pessoa",
      },
    },
  }),

  scheduleLeftAfterReschedule: (schedule, conflict) => ({
    ...aboutSchedule(
      "SCHEDULE_UNASSIGNED",
      schedule,
      "Você saiu de uma escala",
      `${scheduleLabel(schedule)} mudou para ${when(schedule)} e ficou perto de outra escala sua: ` +
        `${scheduleLabel(conflict)} — ${when(conflict)}. Os líderes vão escolher outra pessoa.`,
    ),
    whatsapp: {
      eventKey: "SCHEDULE_UNASSIGNED",
      templateName: "servus_saida_escala",
      departmentId: schedule.department.id,
      params: {
        escala: schedule.name,
        ministerio: schedule.department.name,
        data_hora: formatWhatsAppMoment(schedule.scheduleAt),
        motivo: "novo horário coincidiu com outra escala sua",
      },
    },
  }),

  scheduleMoved: (schedule) => ({
    ...aboutSchedule(
      "SCHEDULE_CHANGED",
      schedule,
      "Escala com novo horário",
      `${scheduleLabel(schedule)} agora será ${when(schedule)}. ${CONFIRM_PRESENCE}`,
    ),
    whatsapp: {
      eventKey: "SCHEDULE_RESCHEDULED",
      templateName: "servus_escala_novo_horario",
      departmentId: schedule.department.id,
      params: {
        escala: schedule.name,
        ministerio: schedule.department.name,
        data_hora: formatWhatsAppMoment(schedule.scheduleAt),
      },
    },
  }),

  scheduleRenamed: (schedule, previousName) =>
    aboutSchedule(
      "SCHEDULE_CHANGED",
      schedule,
      "Escala atualizada",
      `A escala "${previousName}" agora se chama "${schedule.name}" — ${when(schedule)}.`,
    ),

  scheduleCancelled: (schedule) => ({
    type: "SCHEDULE_CANCELLED",
    title: "Escala cancelada",
    body: `${scheduleLabel(schedule)} — ${when(schedule)} foi cancelada.`,
    link: SCHEDULE_PAGE,
    scheduleId: null,
    whatsapp: {
      eventKey: "SCHEDULE_CANCELLED",
      templateName: "servus_escala_cancelada",
      departmentId: schedule.department.id,
      params: {
        escala: schedule.name,
        ministerio: schedule.department.name,
        data_hora: formatWhatsAppMoment(schedule.scheduleAt),
      },
    },
  }),

  agendaEventCancelled: (schedule) => ({
    type: "SCHEDULE_CANCELLED",
    title: "Evento cancelado",
    body: `O evento de ${scheduleLabel(schedule)} — ${when(schedule)} foi cancelado na Agenda Anual e você saiu da escala.`,
    link: SCHEDULE_PAGE,
    scheduleId: null,
    whatsapp: {
      eventKey: "SCHEDULE_CANCELLED",
      templateName: "servus_escala_cancelada",
      departmentId: schedule.department.id,
      params: {
        escala: schedule.name,
        ministerio: schedule.department.name,
        data_hora: formatWhatsAppMoment(schedule.scheduleAt),
      },
    },
  }),

  agendaEventMoved: (schedule, startsAt) => ({
    type: "SCHEDULE_UNASSIGNED",
    title: "Evento remarcado",
    body: `O evento de ${scheduleLabel(schedule)} foi remarcado para ${formatMoment(startsAt)}. Você saiu da escala, que será montada de novo.`,
    link: SCHEDULE_PAGE,
    scheduleId: null,
    whatsapp: {
      eventKey: "SCHEDULE_UNASSIGNED",
      templateName: "servus_saida_escala",
      departmentId: schedule.department.id,
      params: {
        escala: schedule.name,
        ministerio: schedule.department.name,
        data_hora: formatWhatsAppMoment(schedule.scheduleAt),
        motivo: "o evento foi remarcado e a escala será montada novamente",
      },
    },
  }),

  scheduleReminder: (schedule, { confirmed, now } = {}) => {
    const canSendWhatsApp = !now || isTomorrowInAppTimeZone(schedule.scheduleAt, now);
    return {
      ...aboutSchedule(
        "SCHEDULE_REMINDER",
        schedule,
        "Sua escala está chegando",
        `${scheduleLabel(schedule)} — ${when(schedule)}.${confirmed ? "" : ` ${CONFIRM_PRESENCE}`}`,
      ),
      ...(canSendWhatsApp && {
        whatsapp: {
          eventKey: "SCHEDULE_REMINDER",
          templateName: confirmed ? "servus_lembrete_escala_confirmada" : "servus_lembrete_escala_pendente",
          departmentId: schedule.department.id,
          params: {
            escala: schedule.name,
            ministerio: schedule.department.name,
            hora: formatWhatsAppClock(schedule.scheduleAt),
          },
        },
      }),
    };
  },

  checkInOpened: (schedule, { confirmed }) =>
    aboutSchedule(
      "CHECK_IN_REMINDER",
      schedule,
      "Check-in liberado",
      `O check-in de ${scheduleLabel(schedule)} já está liberado. A escala começa às ${formatClock(schedule.scheduleAt)}. ` +
        (confirmed ? "Faça seu check-in no app." : "Confirme sua presença e faça o check-in no app."),
    ),

  selfSignupOpened: (schedule) =>
    aboutSchedule(
      "SELF_SIGNUP_OPENED",
      schedule,
      "Vagas abertas para inscrição",
      `${scheduleLabel(schedule)} — ${when(schedule)} aceita inscrições. Garanta sua vaga!`,
    ),

  selfSignupsOpened: (schedules) =>
    aboutSchedules(
      "SELF_SIGNUP_OPENED",
      schedules,
      `Vagas abertas em ${schedules.length} escalas`,
      "Inscreva-se no app e garanta sua vaga!",
    ),

  changeRequestReceived: (requesterName, schedule) => ({
    ...aboutSchedule(
      "CHANGE_REQUEST_RECEIVED",
      schedule,
      "Pedido de substituição",
      `${requesterName} pediu para você assumir a vaga em ${scheduleLabel(schedule)} — ${when(schedule)}.`,
    ),
    whatsapp: {
      eventKey: "CHANGE_REQUEST_RECEIVED",
      templateName: "servus_pedido_substituicao",
      departmentId: schedule.department.id,
      params: {
        solicitante: requesterName,
        escala: schedule.name,
        ministerio: schedule.department.name,
        data_hora: formatWhatsAppMoment(schedule.scheduleAt),
      },
    },
  }),

  changeRequestAccepted: (substituteName, schedule) => ({
    ...aboutSchedule(
      "CHANGE_REQUEST_ACCEPTED",
      schedule,
      "Substituição aceita",
      `${substituteName} assumiu o seu lugar em ${scheduleLabel(schedule)} — ${when(schedule)}.`,
    ),
    whatsapp: {
      eventKey: "CHANGE_REQUEST_ACCEPTED",
      templateName: "servus_substituicao_aceita",
      departmentId: schedule.department.id,
      params: {
        substituto: substituteName,
        escala: schedule.name,
        ministerio: schedule.department.name,
        data_hora: formatWhatsAppMoment(schedule.scheduleAt),
      },
    },
  }),

  changeRequestRejected: (substituteName, schedule) => ({
    ...aboutSchedule(
      "CHANGE_REQUEST_REJECTED",
      schedule,
      "Substituição recusada",
      `${substituteName} não pode assumir ${scheduleLabel(schedule)} — ${when(schedule)}. Escolha outra pessoa.`,
    ),
    whatsapp: {
      eventKey: "CHANGE_REQUEST_REJECTED",
      templateName: "servus_substituicao_recusada",
      departmentId: schedule.department.id,
      params: {
        substituto: substituteName,
        escala: schedule.name,
        ministerio: schedule.department.name,
        data_hora: formatWhatsAppMoment(schedule.scheduleAt),
      },
    },
  }),

  changeRequestClosedByLeaders: (requesterName, schedule) =>
    aboutSchedule(
      "CHANGE_REQUEST_CANCELLED",
      schedule,
      "Pedido de substituição encerrado",
      `Os líderes escolheram outra pessoa para o lugar de ${requesterName} em ${scheduleLabel(schedule)} — ${when(schedule)}.`,
    ),

  changeRequestCancelled: (requesterName, schedule) =>
    aboutSchedule(
      "CHANGE_REQUEST_CANCELLED",
      schedule,
      "Pedido de substituição cancelado",
      `${requesterName} cancelou o pedido para ${scheduleLabel(schedule)} — ${when(schedule)}.`,
    ),

  transferRequested: (transfer) => ({
    type: "TRANSFER_REQUESTED",
    title: "Transferência aguardando aprovação",
    body: `Pedido para ${transfer.credential.name} sair de ${transfer.from.name} e entrar em ${transfer.to.name}.`,
    link: PARTICIPANTS_PAGE,
    scheduleId: null,
  }),

  transferRejected: (transfer) => ({
    type: "TRANSFER_REJECTED",
    title: "Transferência recusada",
    body: `A transferência de ${transfer.credential.name} para ${transfer.to.name} não foi aprovada.`,
    link: PARTICIPANTS_PAGE,
    scheduleId: null,
  }),

  departmentChanged: (departmentNames) => ({
    type: "DEPARTMENT_CHANGED",
    title: "Seus ministérios mudaram",
    body:
      departmentNames.length > 0
        ? `Agora você faz parte de ${listNames(departmentNames)}.`
        : "Você não faz mais parte de nenhum ministério.",
    link: PROFILE_PAGE,
    scheduleId: null,
  }),

  roleChanged: (role) => ({
    type: "ROLE_CHANGED",
    title: "Seu papel mudou",
    body: `Agora você é ${ROLE_LABELS[role] ?? role}.`,
    link: PROFILE_PAGE,
    scheduleId: null,
  }),

  unavailabilityConflict: (personName, schedule) => ({
    ...aboutSchedule(
      "UNAVAILABILITY_CONFLICT",
      schedule,
      "Ausência em uma escala",
      `${personName} informou que estará ausente em ${scheduleLabel(schedule)} — ${when(schedule)}.`,
    ),
    whatsapp: {
      eventKey: "UNAVAILABILITY_CONFLICT",
      templateName: "servus_ausencia_escala_lider",
      departmentId: schedule.department.id,
      params: {
        voluntario: personName,
        escala: schedule.name,
        ministerio: schedule.department.name,
        data_hora: formatWhatsAppMoment(schedule.scheduleAt),
      },
    },
  }),

  assignmentDeclined: (personName, schedule) => ({
    ...aboutSchedule(
      "ASSIGNMENT_DECLINED",
      schedule,
      "Escala precisa de outra pessoa",
      `${personName} não poderá participar de ${scheduleLabel(schedule)} — ${when(schedule)} e não indicou substituto. Escolha alguém para a vaga.`,
    ),
    whatsapp: {
      eventKey: "ASSIGNMENT_DECLINED",
      templateName: "servus_vaga_aberta_lider",
      departmentId: schedule.department.id,
      params: {
        voluntario: personName,
        escala: schedule.name,
        ministerio: schedule.department.name,
        data_hora: formatWhatsAppMoment(schedule.scheduleAt),
      },
    },
  }),

  memberAccountDeleted: (personName, schedule) => ({
    ...aboutSchedule(
      "ASSIGNMENT_DECLINED",
      schedule,
      "Escala precisa de outra pessoa",
      `A conta de ${personName} foi excluída e a vaga em ${scheduleLabel(schedule)} — ${when(schedule)} ficou aberta. Escolha alguém para a vaga.`,
    ),
    whatsapp: {
      eventKey: "ASSIGNMENT_DECLINED",
      templateName: "servus_vaga_aberta_lider",
      departmentId: schedule.department.id,
      params: {
        voluntario: personName,
        escala: schedule.name,
        ministerio: schedule.department.name,
        data_hora: formatWhatsAppMoment(schedule.scheduleAt),
      },
    },
  }),

  presenceNotConfirmed: (names, schedule) =>
    aboutSchedule(
      "PRESENCE_NOT_CONFIRMED",
      schedule,
      "Presença não confirmada",
      names.length === 1
        ? `${names[0]} não confirmou presença em ${scheduleLabel(schedule)} — ${when(schedule)}. Verifique se está no local.`
        : `${listNames(names)} não confirmaram presença em ${scheduleLabel(schedule)} — ${when(schedule)}. Verifique se estão no local.`,
    ),

  cycleOpened: ({ releasedMonth, lastEditableDay }) => ({
    type: "SCHEDULE_CYCLE_OPENED",
    title: `Escalas de ${formatMonthName(releasedMonth)} liberadas`,
    body: `Já é possível montar as escalas de ${formatMonthName(releasedMonth)} (até ${formatDay(lastEditableDay)}). Organize a equipe do seu ministério.`,
    link: SCHEDULE_PAGE,
    scheduleId: null,
  }),

  availabilityUpdateReminder: ({ nextMonth }) => ({
    type: "AVAILABILITY_UPDATE_REMINDER",
    title: "Atualize sua disponibilidade",
    body: `O mês de ${formatMonthName(nextMonth)} está chegando. Revise seus dias, períodos, culto e ausências para as próximas escalas.`,
    link: AVAILABILITY_PAGE,
    scheduleId: null,
  }),

  programViewGranted: (program) => ({
    type: "PROGRAM_VIEW_GRANTED",
    title: "Você pode acompanhar uma programação",
    body: `Agora você pode acompanhar ao vivo a programação de ${program.name} — ${formatMoment(program.startsAt)}.`,
    link: programPage(program.id),
    scheduleId: null,
  }),

  programViewRevoked: (program) => ({
    type: "PROGRAM_VIEW_REVOKED",
    title: "Acesso à programação retirado",
    body: `Você não acompanha mais a programação de ${program.name} — ${formatMoment(program.startsAt)}.`,
    link: SCHEDULE_PAGE,
    scheduleId: null,
  }),

  agendaEventPublished: (event, departmentNames) => ({
    type: "AGENDA_EVENT_PUBLISHED",
    title: "Novo evento na agenda",
    body: `${event.name} — ${formatMoment(event.startsAt)}. Organize os voluntários de ${listNames(departmentNames)}.`,
    link: event.schedules.length > 0 ? SCHEDULE_PAGE : AGENDA_PAGE,
    scheduleId: null,
  }),

  agendaBatchPublished: ({ departmentNames, scheduleCount, eventCount, conflictCount }) => {
    const ministries = listNames(departmentNames);
    if (scheduleCount === 0) {
      return {
        type: "AGENDA_EVENT_PUBLISHED",
        title: "Novos eventos na agenda",
        body:
          `${countOf(eventCount, "evento foi publicado", "eventos foram publicados")} para ${ministries}. ` +
          "As escalas aparecem quando as datas entrarem no período liberado.",
        link: AGENDA_PAGE,
        scheduleId: null,
      };
    }
    const sentences = [
      `${countOf(scheduleCount, "escala foi adicionada", "escalas foram adicionadas")} por alterações na agenda.`,
      conflictCount > 0 && `Há ${countOf(conflictCount, "conflito", "conflitos")} com escalas já criadas.`,
      `Organize os voluntários de ${ministries}.`,
    ];
    return {
      type: "AGENDA_EVENT_PUBLISHED",
      title: "Novas escalas da agenda",
      body: sentences.filter(Boolean).join(" "),
      link: conflictCount > 0 ? CONFLICTS_PAGE : SCHEDULE_PAGE,
      scheduleId: null,
    };
  },

  agendaScheduleConflicts: (count) => ({
    type: "AGENDA_SCHEDULE_CONFLICT",
    title: "Conflito entre escalas",
    body: `${countOf(count, "conflito", "conflitos")} entre escalas da agenda e escalas já criadas. Revise na aba Escalas.`,
    link: CONFLICTS_PAGE,
    scheduleId: null,
  }),

  agendaScheduleConflict: (agendaSchedule, manualSchedule) => ({
    type: "AGENDA_SCHEDULE_CONFLICT",
    title: "Conflito entre escalas",
    body:
      `A escala "${agendaSchedule.name}" (${agendaSchedule.department.name}) — ${formatMoment(agendaSchedule.scheduleAt)} ` +
      `conflita com "${manualSchedule.name}" — ${formatMoment(manualSchedule.scheduleAt)}. Revise na aba Escalas.`,
    link: CONFLICTS_PAGE,
    scheduleId: agendaSchedule.id,
  }),

  demandAssigned: (demand) =>
    aboutDemand(
      "DEMAND_ASSIGNED",
      "Nova demanda atribuída a você",
      `Agora você é responsável pela demanda "${demand.title}" (${demand.department.name}).`,
    ),

  demandUnassigned: (demand) =>
    aboutDemand(
      "DEMAND_UNASSIGNED",
      "Você saiu de uma demanda",
      `Você não é mais responsável pela demanda "${demand.title}" (${demand.department.name}).`,
    ),

  demandUpdated: (demand) =>
    aboutDemand(
      "DEMAND_UPDATED",
      "Demanda atualizada",
      `A demanda "${demand.title}" (${demand.department.name}) foi atualizada.`,
    ),

  demandCompleted: (demand) =>
    aboutDemand(
      "DEMAND_COMPLETED",
      "Demanda finalizada",
      `A demanda "${demand.title}" (${demand.department.name}) foi marcada como finalizada.`,
    ),

  demandReopened: (demand) =>
    aboutDemand(
      "DEMAND_REOPENED",
      "Demanda reaberta",
      `A demanda "${demand.title}" (${demand.department.name}) voltou para em progresso.`,
    ),

  demandDeleted: (demand) =>
    aboutDemand(
      "DEMAND_DELETED",
      "Demanda excluída",
      `A demanda "${demand.title}" (${demand.department.name}) foi excluída.`,
    ),
};

export const pushTestMessage = {
  title: "Notificações ativadas",
  body: "Tudo certo! Você receberá os avisos das suas escalas neste dispositivo.",
  link: "/profile",
};
