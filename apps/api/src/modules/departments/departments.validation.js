import { z } from "zod";

const uuid = z.uuid("ID inválido");

const name = z
  .string()
  .trim()
  .min(2, "Nome muito curto")
  .max(80, "Nome muito longo")
  .meta({ description: "Nome do ministério. Único no sistema.", example: "Mídia" });

const description = z
  .string()
  .trim()
  .max(255, "Descrição muito longa")
  .meta({ description: "Descrição livre do ministério.", example: "Transmissão e projeção dos cultos" });

export const idParams = z.object({ id: uuid.meta({ description: "ID do ministério (department)" }) });

export const credentialIdParams = z.object({
  credentialId: uuid.meta({ description: "ID da credencial" }),
});

const hasDemands = z.boolean().meta({
  description: "Indica se o ministério utiliza a página de demandas.",
});

const hasSongs = z.boolean().meta({
  description: "Indica se os membros do ministério podem gerenciar as músicas dos cultos.",
});

const hasLiturgy = z.boolean().meta({
  description: "Indica se os membros do ministério podem gerenciar a liturgia e o timer dos cultos.",
});

const hasReturnScreens = z.boolean().meta({
  description: "Indica se os membros do ministério podem visualizar as telas de retorno (ex.: Telão).",
});

export const createBody = z.object({
  name,
  description: description.optional(),
  hasDemands: hasDemands.optional(),
  hasSongs: hasSongs.optional(),
  hasLiturgy: hasLiturgy.optional(),
  hasReturnScreens: hasReturnScreens.optional(),
});

export const updateBody = z
  .object({
    name: name.optional(),
    description: description.nullable().optional().meta({
      description: "Descrição livre do ministério. Envie `null` para apagar.",
    }),
    hasDemands: hasDemands.optional(),
    hasSongs: hasSongs.optional(),
    hasLiturgy: hasLiturgy.optional(),
    hasReturnScreens: hasReturnScreens.optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.hasDemands !== undefined ||
      data.hasSongs !== undefined ||
      data.hasLiturgy !== undefined ||
      data.hasReturnScreens !== undefined,
    "Informe name, description, hasDemands, hasSongs, hasLiturgy e/ou hasReturnScreens",
  );
