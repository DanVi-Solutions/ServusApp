import { z } from "zod";

const cycle = z.object({
  year: z.number().int(),
  from: z.string().meta({ example: "2027-01-01" }),
  until: z.string().meta({ example: "2028-01-02" }),
});

export const window = z.object({
  cycleYear: z.number().int().meta({ description: "Ciclo anual em andamento." }),
  cycles: z.array(cycle).meta({
    description: "Ciclos visíveis agora (o próximo aparece a partir de 17 de novembro).",
  }),
  lastEditableDay: z.string().meta({
    description: "Último dia em que é possível marcar eventos.",
    example: "2028-01-02",
  }),
  nextReleaseOn: z.string().meta({
    description: "Quando o próximo ciclo anual será liberado.",
    example: "2027-11-17",
  }),
  canEdit: z.boolean().meta({
    description: "`true` se a pessoa pode criar, editar e cancelar eventos.",
  }),
});

const songSummary = z.object({
  id: z.uuid(),
  title: z.string(),
  artist: z.string().nullable(),
  album: z.string().nullable(),
  coverUrl: z.string().nullable(),
  durationSeconds: z.number().int().nullable(),
  musicalKey: z.string().nullable(),
  deezerLink: z.string().nullable(),
});

const songSet = z.object({
  scheduleId: z.uuid(),
  time: z.string().meta({ example: "18:00" }),
  department: z.object({ id: z.uuid(), name: z.string() }),
  songs: z.array(songSummary),
});

const staffingStatus = z.enum(["draft", "empty", "awaiting_substitution", "awaiting_confirmation", "confirmed"]).meta({
  description:
    "`draft` (escala em rascunho ou não gerada), `empty` (publicada sem ninguém), `awaiting_substitution`, " +
    "`awaiting_confirmation` ou `confirmed`. No ministério, vale o estado mais urgente entre os horários.",
});

const staffing = z.object({
  status: staffingStatus,
  slots: z.array(
    z.object({
      time: z.string(),
      scheduleId: z.uuid().nullable(),
      status: staffingStatus,
      people: z.array(
        z.object({
          id: z.uuid(),
          name: z.string(),
          status: staffingStatus,
          indicated: z.object({ id: z.uuid(), name: z.string() }).nullable(),
        }),
      ),
    }),
  ),
});

export const agendaEvent = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  location: z.string().nullable(),
  date: z.string().meta({ example: "2026-12-12" }),
  endDate: z.string().meta({ example: "2026-12-14" }),
  startTime: z.string().meta({ example: "07:30" }),
  endTime: z.string().meta({ example: "18:00" }),
  isMultiDay: z.boolean(),
  times: z.array(z.string()).meta({ example: ["07:30"] }),
  startsAt: z.iso.datetime().meta({ description: "Início do evento." }),
  endsAt: z.iso.datetime().meta({ description: "Término do evento." }),
  published: z.boolean().meta({
    description: "`false` = rascunho, visível só para quem edita a agenda e sem escalas.",
  }),
  liturgyLive: z.boolean(),
  createdBy: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  departments: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      scheduled: z.boolean().meta({
        description: "`true` quando a escala deste ministério já foi criada.",
      }),
      leadMinutes: z.number().int().nonnegative().meta({
        description: "Minutos de antecedência da escala do ministério em relação ao início do evento.",
        example: 30,
      }),
      staffing: staffing.optional().meta({
        description: "Estado das escalas do ministério. Só para quem edita a agenda, nos ministérios que gerencia.",
      }),
    }),
  ),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const agendaEventList = z.array(agendaEvent);

export const publishResult = z.object({
  published: z.array(z.uuid()).meta({ description: "Eventos que estão publicados após a chamada." }),
  failed: z
    .array(z.object({ id: z.uuid(), error: z.string() }))
    .meta({ description: "Eventos que não puderam ser publicados, com o motivo." }),
});

export const liveStandaloneProgram = z.object({
  id: z.uuid(),
  name: z.string(),
  date: z.string(),
  endDate: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  isMultiDay: z.boolean(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  liturgyLive: z.boolean(),
  isStandaloneLiturgy: z.boolean(),
});

export const liveStandaloneProgramList = z.array(liveStandaloneProgram);

export const agendaEventDetail = agendaEvent.extend({
  songSets: z.array(songSet).meta({ description: "Músicas escolhidas pelo louvor, por horário." }),
});

export const publicAgenda = z.object({
  cycleYear: z.number().int(),
  cycles: z.array(cycle),
  lastEditableDay: z.string(),
  events: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      description: z.string().nullable(),
      location: z.string().nullable(),
      startsAt: z.iso.datetime(),
      endsAt: z.iso.datetime(),
      times: z.array(z.string()),
    }),
  ),
});

const conflictScheduleSummary = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  scheduleAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  isMultiDay: z.boolean(),
  subSchedulesCount: z.number().int(),
  published: z.boolean(),
  agendaEventId: z.uuid().nullable(),
  agendaSlot: z.string().nullable(),
  selfSignup: z.boolean(),
  volunteersNeeded: z.number().int().nullable(),
  assignedCount: z.number().int(),
  confirmedCount: z.number().int(),
  songsCount: z.number().int(),
  department: z.object({
    id: z.uuid(),
    name: z.string(),
    hasSongs: z.boolean(),
  }),
});

export const agendaScheduleConflictList = z.array(
  z.object({
    id: z.uuid(),
    department: z.object({
      id: z.uuid(),
      name: z.string(),
      hasSongs: z.boolean(),
    }),
    createdAt: z.iso.datetime(),
    agendaSchedule: conflictScheduleSummary,
    manualSchedule: conflictScheduleSummary,
  }),
);

export const resolveScheduleConflictsResult = z.object({
  merged: z.number().int(),
  keptBoth: z.number().int(),
  remaining: z.number().int(),
  droppedAssignees: z
    .array(
      z.object({
        id: z.uuid(),
        name: z.string(),
        scheduleName: z.string(),
      }),
    )
    .meta({
      description: "Quem saiu da escala unida por já ter outra escala no mesmo horário.",
    }),
});
