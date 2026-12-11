import { z } from "zod";

export const systemStatus = z.object({
  maintenanceMode: z.boolean().meta({
    description: "Indica se o sistema está em modo de manutenção.",
  }),
});

export const systemConfig = z.object({
  maintenanceMode: z.boolean().meta({
    description: "Indica se o modo de manutenção está ativo.",
  }),
  updatedAt: z.iso.datetime().nullable().meta({
    description: "Data da última atualização da configuração, ou `null` se nunca alterada.",
  }),
});

export const endedSessions = z.object({
  ended: z.number().int().nonnegative().meta({
    description: "Quantidade de sessões encerradas, sem contar a de quem fez a requisição.",
  }),
});

export const checkInQr = z.object({
  code: z.string().meta({
    description: "Código oficial atual exibido no QR Code de check-in da igreja.",
  }),
  updatedAt: z.iso.datetime().nullable().meta({
    description: "Data da última geração/redefinição do QR Code de check-in.",
  }),
});
