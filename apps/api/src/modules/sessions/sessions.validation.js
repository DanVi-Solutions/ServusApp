import { z } from "zod";

export const sessionIdParams = z.object({
  sessionId: z.uuid("ID inválido").meta({ description: "ID da sessão (veja `GET /sessions`)" }),
});

export const DEVICE_NAME_MAX_LENGTH = 40;

export const renameSessionBody = z.object({
  name: z
    .string()
    .trim()
    .max(DEVICE_NAME_MAX_LENGTH, `Use no máximo ${DEVICE_NAME_MAX_LENGTH} caracteres`)
    .nullable()
    .meta({
      description: "Nome escolhido para o dispositivo. Vazio ou `null` volta ao nome automático (navegador e sistema).",
      example: "Celular da Ana",
    }),
});

export const credentialIdParams = z.object({
  credentialId: z.uuid("ID inválido").meta({ description: "ID da credencial" }),
});
