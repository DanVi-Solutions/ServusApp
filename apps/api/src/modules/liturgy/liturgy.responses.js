import { z } from "zod";

const uuid = z.uuid();
const dateTime = z.iso.datetime();

export const liturgyTimerStatus = z.enum(["IDLE", "RUNNING", "PAUSED", "FINISHED"]);
export const programStatus = z
  .enum(["RESERVED", "LIVE", "FINISHED"])
  .meta({ description: "RESERVED: em montagem; LIVE: ao vivo; FINISHED: encerrado" });

export const reservation = z
  .object({ from: dateTime, until: dateTime })
  .meta({ description: "Período em que a tela de retorno fica reservada para a programação" });

export const liturgyBlock = z.object({
  id: uuid,
  liturgyId: uuid,
  position: z.number().int(),
  title: z.string(),
  durationSeconds: z.number().int(),
  varianceSeconds: z
    .number()
    .int()
    .nullable()
    .meta({ description: "Atraso (positivo) ou adiantamento (negativo) registrado ao concluir o bloco" }),
  responsible: z.string().nullable(),
  notes: z.string().nullable(),
  createdAt: dateTime,
  updatedAt: dateTime,
});

const timerState = {
  timerStatus: liturgyTimerStatus,
  activeBlockId: uuid.nullable(),
  blockStartedAt: dateTime.nullable(),
  blockElapsedSeconds: z.number().int(),
  finishedAt: dateTime.nullable(),
  screenReleaseAt: dateTime.nullable().meta({ description: "Quando a tela de retorno será liberada automaticamente" }),
  displayFocus: z.enum(["TIMER", "CLOCK"]),
};

const notice = z.object({ text: z.string(), sentAt: dateTime }).nullable();

export const program = z.object({
  id: uuid,
  name: z.string(),
  startsAt: dateTime,
  endsAt: dateTime,
  agendaEventId: uuid.nullable(),
  isStandalone: z.boolean().meta({ description: "Culto avulso (fora da agenda)" }),
  status: programStatus,
  ...timerState,
  autoAdvance: z.boolean().meta({
    description: "Avanço automático armado: ao chegar a zero, passa para o próximo bloco e se desliga",
  }),
  controlRevision: z
    .number()
    .int()
    .meta({ description: "Revisão do controle ao vivo; envie em expectedRevision para evitar ações sobrepostas" }),
  notice,
  screenLeadMinutes: z.number().int(),
  returnScreen: z
    .object({
      id: uuid,
      name: z.string(),
      inUse: z.boolean().meta({ description: "A tela está exibindo esta programação agora" }),
      connectedDisplays: z.number().int().meta({ description: "Quantas telas estão conectadas ao link agora" }),
      reservation,
    })
    .nullable(),
  viewerCount: z.number().int(),
  runCount: z.number().int().meta({ description: "Quantas vezes a programação já foi feita (histórico)" }),
  expiresAt: dateTime.meta({ description: "Quando a programação e o histórico são apagados, se não estiver ao vivo" }),
  blocks: z.array(liturgyBlock),
  createdAt: dateTime,
  updatedAt: dateTime,
});

export const programListResponse = z.object({
  canManage: z.boolean(),
  canViewReturnScreens: z.boolean(),
  hasLiturgyDepartment: z.boolean(),
  items: z.array(program),
  serverNow: dateTime,
});

export const programDetailResponse = z.object({
  canManage: z.boolean(),
  program,
  serverNow: dateTime,
});

const programRun = z.object({
  id: uuid,
  startedAt: dateTime,
  finishedAt: dateTime,
  plannedSeconds: z.number().int(),
  varianceSeconds: z
    .number()
    .int()
    .meta({ description: "Soma dos atrasos (positivo) e adiantamentos (negativo) dos blocos realizados" }),
  blocks: z.array(
    liturgyBlock
      .pick({ id: true, position: true, title: true, durationSeconds: true, responsible: true, notes: true })
      .extend({
        varianceSeconds: z
          .number()
          .int()
          .nullable()
          .meta({ description: "`null` quando o bloco não foi realizado" }),
      }),
  ),
});

export const programHistoryResponse = z.object({
  canManage: z.boolean(),
  program,
  items: z.array(programRun),
  serverNow: dateTime,
});

export const agendaOptionsResponse = z.array(
  z.object({
    id: uuid,
    name: z.string(),
    startsAt: dateTime,
    endsAt: dateTime,
    location: z.string().nullable(),
    published: z.boolean(),
  }),
);

const viewerDepartment = z.object({ id: uuid, name: z.string(), hasLiturgy: z.boolean() });

export const liturgyViewerItem = z.object({
  id: uuid,
  name: z.string(),
  username: z.string().nullable(),
  role: z.string(),
  isViewer: z.boolean(),
  managesByDepartment: z.boolean().meta({ description: "Já organiza as programações pelo ministério" }),
  departments: z.array(viewerDepartment),
});

export const liturgyViewerListResponse = z.array(liturgyViewerItem);

export const liturgyViewerUpdatedResponse = z.object({
  id: uuid,
  name: z.string(),
  username: z.string().nullable(),
  role: z.string(),
  isViewer: z.boolean(),
});


export const screenFeed = z.object({
  screen: z.object({ name: z.string() }),
  program: z
    .object({
      name: z.string(),
      startsAt: dateTime,
      endsAt: dateTime,
      status: programStatus,
      ...timerState,
      notice,
      blocks: z.array(z.object({ id: uuid, title: z.string(), durationSeconds: z.number().int() })),
    })
    .nullable()
    .meta({ description: "`null` quando a tela está livre" }),
  nextReservation: z
    .object({ name: z.string(), startsAt: dateTime, endsAt: dateTime, from: dateTime })
    .nullable()
    .meta({ description: "Próxima reserva da tela (início/fim do culto e início da reserva)" }),
  serverNow: dateTime,
});
