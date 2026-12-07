import { z } from "zod";

export const authUrlBody = z
  .object({
    returnTo: z.string().url("URL de retorno inválida").optional().meta({
      description: "URL da tela de perfil no frontend para onde o usuário volta após autorizar.",
    }),
  })
  .optional()
  .default({});

export const syncBody = z.object({
  enabled: z.boolean().meta({
    description: "`true` para sincronizar escalas confirmadas no Google Agenda; `false` para pausar.",
  }),
});

export const callbackQuery = z.object({
  code: z.string().optional(),
  state: z.string().optional(),
  error: z.string().optional(),
});

export const completeBody = z.object({
  completionToken: z.string().min(16, "Token de conclusão inválido").max(256),
});
