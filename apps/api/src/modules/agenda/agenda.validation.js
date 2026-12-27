import { z } from "zod";
import { uuidParam } from "../../shared/http/schemas.js";
import { MAX_LEAD_MINUTES } from "../../shared/time/agendaSlots.js";

const name = z.string().trim().min(2, "Nome muito curto").max(80, "Nome muito longo").meta({
  description: "Nome do evento na agenda. As escalas geradas começam com este nome.",
  example: "Profetizando",
});

const description = z.string().trim().max(255, "Descrição muito longa").meta({ description: "Descrição livre." });

const location = z.string().trim().max(120, "Local muito longo").meta({
  description: "Onde o evento acontece.",
  example: "Templo principal",
});

const date = z.iso
  .date("Use a data no formato AAAA-MM-DD")
  .meta({ description: "Data de início do evento.", example: "2026-12-12" });

const endDate = z.iso.date("Use a data no formato AAAA-MM-DD").meta({
  description: "Data de término do evento (padrão: mesma data de início).",
  example: "2026-12-14",
});

const wallTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use o formato HH:mm");

const startTime = wallTime.meta({
  description: "Horário de início do evento na data inicial (HH:mm).",
  example: "19:00",
});
const endTime = wallTime.meta({
  description: "Horário de término do evento na data final (HH:mm).",
  example: "21:00",
});

const departmentIds = z
  .array(z.uuid("ID inválido"))
  .max(50)
  .transform((ids) => [...new Set(ids)])
  .meta({
    description:
      "Ministérios que vão servir no evento. Cada um recebe uma escala quando a data entra no período das escalas.",
  });

const leadMinutesByDepartment = z
  .record(
    z.uuid("ID inválido"),
    z
      .number()
      .int("Use minutos inteiros")
      .min(0, "A antecedência não pode ser negativa")
      .max(MAX_LEAD_MINUTES, `Use no máximo ${MAX_LEAD_MINUTES} minutos de antecedência`),
  )
  .meta({
    description:
      "Minutos de antecedência da escala de cada ministério em relação ao início do evento, por ID do ministério. Ministérios ausentes usam 0 (a escala começa junto com o evento).",
    example: { "0197a5d2-1111-7000-8000-000000000001": 30 },
  });

export const idParams = z.object({ id: uuidParam("ID do evento da agenda") });

export const listQuery = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional().meta({
    description: "Ciclo anual: de 1º de janeiro até o primeiro domingo de janeiro do ano seguinte.",
  }),
});

export const createBody = z
  .object({
    name,
    description: description.optional(),
    location: location.optional(),
    date,
    endDate: endDate.optional(),
    startTime,
    endTime,
    leadMinutesByDepartment: leadMinutesByDepartment.default({}),
    departmentIds: departmentIds.default([]),
  })
  .superRefine((data, ctx) => {
    const finalEndDate = data.endDate ?? data.date;
    if (finalEndDate < data.date) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "A data de término não pode ser anterior à data de início",
      });
      return;
    }
    if (finalEndDate === data.date && data.endTime <= data.startTime) {
      ctx.addIssue({
        code: "custom",
        path: ["endTime"],
        message: "No mesmo dia, o horário de término deve ser depois do início",
      });
    }
  });

export const publishBody = z.object({
  eventIds: z
    .array(uuidParam("ID do evento da agenda"))
    .min(1, "Selecione ao menos um evento")
    .max(500)
    .transform((ids) => [...new Set(ids)])
    .meta({ description: "Eventos em rascunho que serão publicados." }),
});

export const updateBody = z
  .object({
    name: name.optional(),
    description: description.nullable().optional().meta({ description: "Envie `null` para apagar." }),
    location: location.nullable().optional().meta({ description: "Envie `null` para apagar." }),
    date: date.optional(),
    endDate: endDate.optional(),
    startTime: startTime.optional(),
    endTime: endTime.optional(),
    published: z.boolean().optional().meta({
      description:
        "`true` publica o evento: ele aparece para todos e os ministérios passam a receber as escalas. Um evento publicado não volta para rascunho.",
    }),
    leadMinutesByDepartment: leadMinutesByDepartment.optional().meta({
      description: "Antecedência por ministério. Envie só os ministérios que mudaram; os demais mantêm o valor atual.",
    }),
    departmentIds: departmentIds.optional().meta({
      description:
        "Lista completa dos ministérios do evento. Quem não é administrador só pode incluir ou retirar os ministérios que gerencia.",
    }),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), "Informe ao menos um campo");

export const resolveScheduleConflictsBody = z.object({
  resolutions: z
    .array(
      z.object({
        conflictId: uuidParam("ID do conflito"),
        action: z.enum(["MERGE", "KEEP_BOTH"]),
      }),
    )
    .min(1, "Informe ao menos uma resolução")
    .max(100),
});
