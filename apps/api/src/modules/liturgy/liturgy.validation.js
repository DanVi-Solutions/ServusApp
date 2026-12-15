import { z } from "zod";

const uuid = z.uuid("ID inválido");

export const TIMER_ACTIONS = [
  "START",
  "PAUSE",
  "RESUME",
  "NEXT",
  "PREVIOUS",
  "SELECT",
  "ADJUST",
  "RESET",
  "FINISH",
];

export const scheduleIdParams = z.object({
  scheduleId: uuid.meta({ description: "ID da escala (culto) vinculada à liturgia" }),
});

export const blockParams = z.object({
  scheduleId: uuid.meta({ description: "ID da escala (culto)" }),
  blockId: uuid.meta({ description: "ID do bloco da liturgia" }),
});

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

export const updateLiturgyBody = z.object({
  published: z.boolean().meta({ description: "Define se a liturgia está visível para espectadores autorizados" }),
});

export const viewerIdParams = z.object({
  credentialId: uuid.meta({ description: "ID da credencial do usuário" }),
});

export const updateViewerAccessBody = z.object({
  canViewLiturgy: z.boolean().meta({ description: "Autoriza ou revoga o acesso ao modo espectador da liturgia" }),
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
  })
  .refine((data) => data.action !== "SELECT" || Boolean(data.blockId), {
    message: "Informe blockId para selecionar um bloco",
    path: ["blockId"],
  })
  .refine((data) => data.action !== "ADJUST" || (typeof data.deltaSeconds === "number" && data.deltaSeconds !== 0), {
    message: "Informe deltaSeconds diferente de zero para ajustar o tempo",
    path: ["deltaSeconds"],
  });
