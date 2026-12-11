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

export const systemConfigUpdate = systemConfig.extend({
  closedSessions: z.number().int().nonnegative().meta({
    description:
      "Sessões encerradas por esta atualização. Ao ligar a manutenção, todas as sessões de quem não é " +
      "desenvolvedor são encerradas; ao desligar, é sempre `0`.",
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
