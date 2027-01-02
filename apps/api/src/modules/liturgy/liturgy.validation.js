import { z } from "zod";
import { MAX_SCREEN_LEAD_MINUTES } from "./liturgy.state.js";

const uuid = z.uuid("ID inválido");

export const TIMER_ACTIONS = [
  "START",
  "PAUSE",
  "RESUME",
  "NEXT",
  "PREVIOUS",
  "SELECT",
  "ADJUST",
  "RESTART_BLOCK",
  "AUTO_ADVANCE",
  "FINISH",
];

export const DISPLAY_FOCUS = ["TIMER", "CLOCK"];

export const programIdParams = z.object({
  id: uuid.meta({ description: "ID da programação" }),
});

export const blockParams = z.object({
  id: uuid.meta({ description: "ID da programação" }),
  blockId: uuid.meta({ description: "ID do bloco da programação" }),
});

export const runParams = z.object({
  id: uuid.meta({ description: "ID da programação" }),
  runId: uuid.meta({ description: "ID da programação feita, no histórico" }),
});

export const viewerParams = z.object({
  id: uuid.meta({ description: "ID da programação" }),
  credentialId: uuid.meta({ description: "ID da credencial do usuário" }),
});

const programName = z
  .string()
  .trim()
  .min(2, "Informe o nome do culto")
  .max(80, "Nome muito longo")
  .meta({ description: "Nome do culto avulso", example: "Culto de Jovens" });

const isoDateTime = (description, example) =>
  z.iso.datetime({ offset: true, error: "Data e hora inválidas" }).meta({ description, example });

const startsAt = isoDateTime("Início do culto avulso (ISO 8601)", "2026-12-20T22:00:00.000Z");
const endsAt = isoDateTime("Fim do culto avulso (ISO 8601)", "2026-12-21T00:00:00.000Z");

const returnScreenId = uuid.meta({ description: "Tela de retorno reservada para a programação" });

const screenLeadMinutes = z
  .number()
  .int("Informe os minutos de antecedência")
  .min(0, "A antecedência não pode ser negativa")
  .max(MAX_SCREEN_LEAD_MINUTES, `Use no máximo ${MAX_SCREEN_LEAD_MINUTES} minutos de antecedência`)
  .meta({ description: "Minutos antes do início em que a tela de retorno passa a ficar reservada", example: 60 });

const endsAfterStart = (data) => !data.startsAt || !data.endsAt || new Date(data.endsAt) > new Date(data.startsAt);
const endsAfterStartIssue = { message: "O fim do culto precisa ser depois do início", path: ["endsAt"] };

export const createProgramBody = z
  .object({
    agendaEventId: uuid.optional().meta({ description: "Culto da agenda vinculado à programação" }),
    name: programName.optional(),
    startsAt: startsAt.optional(),
    endsAt: endsAt.optional(),
    returnScreenId: returnScreenId.optional(),
    screenLeadMinutes: screenLeadMinutes.optional(),
  })
  .refine(
    (data) => Boolean(data.agendaEventId) || (Boolean(data.name) && Boolean(data.startsAt) && Boolean(data.endsAt)),
    {
      message: "Escolha um culto da agenda ou informe nome, início e fim do culto avulso",
      path: ["agendaEventId"],
    },
  )
  .refine(endsAfterStart, endsAfterStartIssue);

export const updateProgramBody = z
  .object({
    name: programName.optional(),
    startsAt: startsAt.optional(),
    endsAt: endsAt.optional(),
    returnScreenId: returnScreenId.nullable().optional().meta({ description: "Envie `null` para liberar a tela" }),
    screenLeadMinutes: screenLeadMinutes.optional(),
    displayFocus: z
      .enum(DISPLAY_FOCUS)
      .optional()
      .meta({ description: "Destaque das telas de retorno: timer ou relógio" }),
  })
  .refine(
    (data) => Object.values(data).some((value) => value !== undefined),
    "Informe ao menos um campo para atualizar a programação",
  )
  .refine(endsAfterStart, endsAfterStartIssue);

const title = z
  .string()
  .trim()
  .min(1, "Informe o título do bloco")
  .max(120, "Título muito longo")
  .meta({ description: "Nome do bloco do culto", example: "Louvor e Adoração" });

const durationSeconds = z
  .number()
  .int("A duração deve ser um número inteiro de segundos")
  .min(30, "A duração mínima de um bloco é 30 segundos")
  .max(14400, "A duração máxima de um bloco é 4 horas")
  .meta({ description: "Duração planejada do bloco em segundos", example: 1200 });

const responsible = z
  .string()
  .trim()
  .max(80, "Nome do responsável muito longo")
  .nullable()
  .optional()
  .meta({ description: "Quem conduz o bloco (opcional)", example: "Ministério de Louvor" });

const notes = z
  .string()
  .trim()
  .max(255, "Observação muito longa")
  .nullable()
  .optional()
  .meta({ description: "Observações operacionais do bloco (opcional)" });

export const createBlockBody = z.object({
  title,
  durationSeconds,
  responsible,
  notes,
});

export const updateBlockBody = z
  .object({
    title: title.optional(),
    durationSeconds: durationSeconds.optional(),
    responsible,
    notes,
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.durationSeconds !== undefined ||
      data.responsible !== undefined ||
      data.notes !== undefined,
    "Informe ao menos um campo para atualizar o bloco",
  );

export const reorderBlocksBody = z.object({
  blockIds: z.array(uuid).min(1, "Informe a ordem dos blocos"),
});

export const COPY_BLOCKS_MODES = ["APPEND", "REPLACE"];

export const copyBlocksBody = z.object({
  sourceProgramId: uuid.meta({ description: "ID da programação de origem" }),
  sourceRunId: uuid.optional().meta({
    description: "ID de uma execução no histórico da origem (opcional; sem ele, copia os blocos planejados atuais)",
  }),
  blockIds: z
    .array(uuid)
    .min(1, "Selecione ao menos um bloco para copiar")
    .optional()
    .meta({ description: "IDs específicos dos blocos a copiar (opcional; sem eles, copia todos)" }),
  mode: z
    .enum(COPY_BLOCKS_MODES)
    .default("APPEND")
    .meta({ description: "APPEND adiciona os blocos ao final; REPLACE substitui os blocos atuais" }),
});

export const noticeBody = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Escreva o aviso")
    .max(160, "O aviso pode ter no máximo 160 caracteres")
    .meta({ description: "Mensagem exibida em destaque na tela de retorno", example: "Encerrar em 2 minutos" }),
});

export const updateViewerAccessBody = z.object({
  canView: z.boolean().meta({ description: "Autoriza ou revoga o acompanhamento desta programação (somente leitura)" }),
});

export const timerActionBody = z
  .object({
    action: z.enum(TIMER_ACTIONS).meta({ description: "Comando de controle do timer ao vivo" }),
    blockId: uuid.optional().meta({ description: "Obrigatório para SELECT; opcional para START" }),
    deltaSeconds: z
      .number()
      .int()
      .min(-3600)
      .max(3600)
      .optional()
      .meta({ description: "Ajuste em segundos para ADJUST (ex.: 60 ou -60)" }),
    enabled: z.boolean().optional().meta({ description: "Obrigatório para AUTO_ADVANCE: liga ou desliga" }),
    expectedRevision: z.number().int().min(0).optional().meta({
      description: "controlRevision que o controlador estava vendo; se outra pessoa agiu antes, a ação é recusada",
    }),
  })
  .refine((data) => data.action !== "SELECT" || Boolean(data.blockId), {
    message: "Informe blockId para selecionar um bloco",
    path: ["blockId"],
  })
  .refine((data) => data.action !== "ADJUST" || (typeof data.deltaSeconds === "number" && data.deltaSeconds !== 0), {
    message: "Informe deltaSeconds diferente de zero para ajustar o tempo",
    path: ["deltaSeconds"],
  })
  .refine((data) => data.action !== "AUTO_ADVANCE" || typeof data.enabled === "boolean", {
    message: "Informe enabled para ligar ou desligar o avanço automático",
    path: ["enabled"],
  });
