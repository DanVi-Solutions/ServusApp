import { z } from "zod";
import { dateTime, uuidParam } from "../../shared/http/schemas.js";

const name = z
  .string()
  .trim()
  .min(2, "Nome muito curto")
  .max(80, "Nome muito longo")
  .meta({ description: "Nome da escala.", example: "Culto de domingo" });

const description = z.string().trim().max(255, "Descrição muito longa").meta({ description: "Descrição livre." });

const selfSignup = z.boolean().meta({
  description:
    "`true` = escala de **inscrição voluntária**: os próprios membros do ministério se inscrevem até completar " +
    "`volunteersNeeded`. `false` = as pessoas são definidas pelos gestores (manualmente ou pela distribuição automática).",
});

const volunteersNeeded = z
  .number()
  .int("Use um número inteiro")
  .min(1, "Mínimo de 1 pessoa")
  .max(100, "Máximo de 100 pessoas")
  .meta({
    description: "Quantidade de pessoas que a escala precisa. Obrigatório quando `selfSignup` é `true`.",
    example: 4,
  });

const requireCheckInQr = z.boolean().meta({
  description: "`true` = exige leitura do QR Code da igreja pela câmera do celular no check-in.",
});

const requireVolunteersWhenSelfSignup = (data) => !data.selfSignup || data.volunteersNeeded !== undefined;

export const idParams = z.object({ id: uuidParam("ID da escala") });

export const assignmentParams = z.object({
  id: uuidParam("ID da escala"),
  credentialId: uuidParam("ID da credencial escalada"),
});

export const ownAssignmentParams = z.object({
  assignmentId: uuidParam("ID da participação (o `id` de cada item de `GET /schedules/me`)"),
});

export const checkInBody = z.object({
  qrCode: z
    .string("Informe o código lido no QR Code de check-in")
    .trim()
    .max(255, "QR Code de check-in inválido")
    .optional()
    .meta({
      description:
        "Conteúdo lido pela câmera no QR Code oficial de check-in da igreja. Obrigatório quando `requireCheckInQr` da escala é `true`.",
    }),
});

export const candidatesQuery = z.object({
  departmentId: z.uuid("ID inválido").meta({ description: "Ministério da escala que está sendo montada." }),
  scheduleAt: dateTime("Data e hora de início da escala que está sendo montada."),
  endsAt: dateTime("Data e hora de fim da escala que está sendo montada.").optional(),
  scheduleId: z.uuid("ID inválido").optional().meta({
    description: "Escala que está sendo editada, para não contar as pessoas dela como já escaladas no horário.",
  }),
});

export const replacementBody = z.object({
  credentialId: z.uuid("ID inválido").meta({ description: "Pessoa que vai assumir a vaga." }),
});

export const listQuery = z.object({
  departmentId: z.uuid("ID inválido").optional().meta({ description: "Filtra por um ministério (department)." }),
  from: dateTime("Início do intervalo. Padrão: agora.").optional(),
  to: dateTime("Fim do intervalo.").optional(),
  includeDetails: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional()
    .meta({
      description: "`true` já retorna `assignments` e `songs` em cada escala, evitando chamadas extras por ID.",
    }),
});

export const mineQuery = z.object({
  from: dateTime(
    "A partir de quando. Padrão: o início de hoje, para incluir as escalas com check-in ainda aberto.",
  ).optional(),
});

const isMultiDay = z.boolean().meta({
  description:
    "`true` transforma a escala em evento de vários dias: ela não recebe pessoas diretamente e é dividida em subescalas por dia. Exige término em data posterior ao início. Sem o campo, a escala é comum, mesmo atravessando a meia-noite.",
});

export const createBody = z
  .object({
    departmentId: z.uuid("ID inválido").meta({ description: "Ministério (department) da escala." }),
    name,
    scheduleAt: dateTime("Data e hora de início da escala."),
    endsAt: dateTime("Data e hora de término da escala.").optional(),
    isMultiDay: isMultiDay.default(false),
    description: description.optional(),
    selfSignup: selfSignup.default(false),
    volunteersNeeded: volunteersNeeded.optional(),
    requireCheckInQr: requireCheckInQr.default(true),
    recurringEventId: z.uuid("ID inválido").optional().meta({ description: "Culto modelo de origem, se houver." }),
  })
  .refine(requireVolunteersWhenSelfSignup, {
    message: "Informe volunteersNeeded para escalas de inscrição voluntária",
    path: ["volunteersNeeded"],
  });

export const createSubScheduleBody = z
  .object({
    scheduleAt: dateTime("Data e hora de início da subescala."),
    description: description.optional(),
    selfSignup: selfSignup.default(false),
    volunteersNeeded: volunteersNeeded.optional(),
    requireCheckInQr: requireCheckInQr.default(true),
  })
  .refine(requireVolunteersWhenSelfSignup, {
    message: "Informe volunteersNeeded para escalas de inscrição voluntária",
    path: ["volunteersNeeded"],
  });

export const updateBody = z
  .object({
    name: name.optional(),
    scheduleAt: dateTime("Data e hora de início da escala.").optional(),
    endsAt: dateTime("Data e hora de término da escala.").optional(),
    isMultiDay: isMultiDay.optional().meta({
      description:
        "`true` transforma em evento de vários dias (a escala não pode ter pessoas escaladas). `false` volta a ser escala comum e cancela as subescalas.",
    }),
    description: description.nullable().optional().meta({ description: "Envie `null` para apagar." }),
    published: z.boolean().optional().meta({
      description: "`true` publica a escala (os voluntários passam a vê-la); `false` volta para rascunho.",
    }),
    selfSignup: selfSignup.optional(),
    volunteersNeeded: volunteersNeeded.nullable().optional().meta({
      description: "Envie `null` para remover (não permitido enquanto `selfSignup` for `true`).",
    }),
    requireCheckInQr: requireCheckInQr.optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), "Informe ao menos um campo");

export const publishBody = z.object({
  scheduleIds: z
    .array(uuidParam("ID da escala"))
    .min(1, "Selecione ao menos uma escala")
    .max(200)
    .transform((ids) => [...new Set(ids)])
    .meta({ description: "Escalas em rascunho que serão publicadas." }),
});

export const assignBody = z.object({
  credentialId: z.uuid("ID inválido").meta({ description: "Pessoa a escalar." }),
});

const distributionSeed = z
  .number()
  .int()
  .min(0)
  .max(2 ** 31 - 1);

export const autoAssignBody = z.object({
  schedules: z
    .array(
      z.object({
        scheduleId: z.uuid("ID inválido").meta({ description: "Escala selecionada para a distribuição." }),
        volunteers: z
          .number()
          .int("Use um número inteiro")
          .min(1, "Mínimo de 1 pessoa")
          .max(100, "Máximo de 100 pessoas")
          .meta({
            description: "Quantidade total de pessoas desejada na escala (quem já está escalado conta).",
            example: 3,
          }),
      }),
    )
    .min(1, "Selecione ao menos uma escala")
    .max(200)
    .refine((items) => new Set(items.map((item) => item.scheduleId)).size === items.length, "Escala repetida"),
  dryRun: z.boolean().default(false).meta({
    description: "`true` só calcula e devolve a proposta, sem salvar. Use para mostrar uma prévia ao usuário.",
  }),
  includeGeneralManager: z.boolean().default(false).meta({
    description:
      "Quando `true` e quem executa é `GENERAL_MANAGER`, ele próprio entra na distribuição. Outros líderes gerais nunca entram.",
  }),
  includeDepartmentManagers: z.boolean().default(false).meta({
    description: "Quando `true`, os gerentes do ministério (`DEPARTMENT_MANAGER`) de cada escala podem ser escolhidos.",
  }),
  includeSchedulerManagers: z.boolean().default(false).meta({
    description:
      "Quando `true`, os responsáveis das escalas (`SCHEDULER_MANAGER`) do ministério de cada escala podem ser escolhidos.",
  }),
  seed: distributionSeed.optional().meta({
    description:
      "Semente dos sorteios de desempate. Envie o `seed` devolvido pela prévia para salvar exatamente a mesma " +
      "proposta (se nada mudou nas escalas e nas pessoas desde então).",
  }),
  differentFromSeed: distributionSeed.optional().meta({
    description:
      "`seed` de uma prévia anterior. Sorteia uma proposta com pessoas diferentes daquela, com as mesmas regras. " +
      "Se não encontrar outra combinação, a resposta repete o mesmo `seed`. Ignorado quando `seed` é enviado.",
  }),
});
