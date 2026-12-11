import { z } from "zod";

export const loginBody = z.object({
  credentialNumber: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, "Informe o código da credencial")
    .max(30)
    .meta({
      description: "Código da credencial. Maiúsculas e minúsculas são aceitas.",
      example: "SVS-7KQ4M2XPRA",
    }),
});

export const refreshTokenBody = z.object({
  refreshToken: z
    .string()
    .min(1, "Informe o refresh token")
    .max(200)
    .meta({ description: "O `refreshToken` recebido no login ou na última renovação." }),
});

export const qrLoginPollBody = z.object({
  pollToken: z
    .string()
    .min(1, "Informe o token de acompanhamento")
    .max(100)
    .meta({ description: "O `pollToken` recebido em `POST /auth/qr-login`. Fica só no navegador que pediu o login." }),
});

export const qrLoginCodeBody = z.object({
  qrCode: z
    .string()
    .trim()
    .min(1, "Leia o QR Code exibido no computador")
    .max(200, "QR Code de login inválido")
    .meta({
      description: "Conteúdo lido pela câmera no QR Code exibido na tela de login (`SERVUS:LOGIN:...`).",
      example: "SERVUS:LOGIN:3q2-7wEAAAAAAAAAAAAAAAAAAAAAAAAA",
    }),
});
