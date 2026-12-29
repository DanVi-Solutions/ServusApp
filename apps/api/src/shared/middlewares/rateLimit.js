import { rateLimit } from "express-rate-limit";
import { env } from "../../config/env.js";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

function createLimiter(limit, message) {
  return rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => env.NODE_ENV === "test",
    handler: (req, res) => res.status(429).json({ error: message }),
  });
}

export const globalApiRateLimit = rateLimit({
  windowMs: FIFTEEN_MINUTES,
  limit: 1500,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: (req) => env.NODE_ENV === "test" || req.path === "/health",
  handler: (req, res) =>
    res.status(429).json({ error: "Muitas requisições vindas desta rede. Tente novamente em alguns minutos." }),
});

export const loginRateLimit = createLimiter(10, "Muitas tentativas de login. Tente novamente em alguns minutos.");

export const authRefreshRateLimit = createLimiter(
  120,
  "Muitas renovações de sessão. Tente novamente em alguns minutos.",
);

export const authLogoutRateLimit = createLimiter(
  120,
  "Muitas solicitações de saída. Tente novamente em alguns minutos.",
);

export const qrLoginStartRateLimit = createLimiter(
  20,
  "Muitos QR Codes de login gerados. Tente novamente em alguns minutos.",
);

export const qrLoginStatusRateLimit = createLimiter(
  400,
  "Muitas consultas ao login por QR Code. Tente novamente em alguns minutos.",
);

export const qrLoginApproveRateLimit = createLimiter(
  30,
  "Muitas tentativas de conectar dispositivos. Tente novamente em alguns minutos.",
);

export const publicReadRateLimit = createLimiter(300, "Muitas requisições. Tente novamente em alguns minutos.");

export const musicCatalogRateLimit = createLimiter(
  120,
  "Muitas consultas ao catálogo de músicas. Tente novamente em alguns minutos.",
);

export const pushTestRateLimit = createLimiter(
  10,
  "Muitos envios de notificação de teste. Tente novamente em alguns minutos.",
);

export const pushSubscriptionRateLimit = createLimiter(
  30,
  "Muitas alterações de inscrição de notificação. Tente novamente em alguns minutos.",
);

export const checkInRateLimit = createLimiter(30, "Muitas tentativas de check-in. Tente novamente em alguns minutos.");

export const checkInQrRotateRateLimit = createLimiter(
  10,
  "Muitas redefinições de QR Code. Tente novamente em alguns minutos.",
);

export const tooManyAttemptsResponse = { description: "Muitas tentativas; aguarde alguns minutos" };

export const returnScreenStreamRateLimit = createLimiter(
  120,
  "Muitas conexões da tela de retorno. Tente novamente em alguns minutos.",
);

export const whatsappWebhookRateLimit = createLimiter(
  600,
  "Muitas notificações de webhook recebidas. Tente novamente em alguns minutos.",
);

export const whatsappSettingsRateLimit = createLimiter(
  60,
  "Muitas alterações de configuração do WhatsApp. Tente novamente em alguns minutos.",
);
