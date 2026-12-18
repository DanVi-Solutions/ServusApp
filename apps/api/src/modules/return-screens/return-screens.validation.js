import { z } from "zod";

export const screenIdParams = z.object({
  id: z.uuid("ID inválido").meta({ description: "ID da tela de retorno" }),
});

export const screenTokenParams = z.object({
  token: z
    .string()
    .regex(/^[A-Za-z0-9_-]{16,64}$/, "Link de tela de retorno inválido")
    .meta({ description: "Código secreto do link fixo da tela de retorno" }),
});

const name = z
  .string()
  .trim()
  .min(2, "Informe o nome da tela")
  .max(60, "O nome pode ter no máximo 60 caracteres")
  .meta({ description: "Nome da tela de retorno", example: "Retorno Templo" });

export const createScreenBody = z.object({ name });

export const updateScreenBody = z.object({ name });
