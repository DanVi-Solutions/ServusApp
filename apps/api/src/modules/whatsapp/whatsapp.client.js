import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../../config/env.js";

const REQUEST_TIMEOUT_MS = 10_000;
const ERROR_MESSAGE_LIMIT = 255;

const truncate = (value) => {
  const text = String(value ?? "").trim();
  return text.length <= ERROR_MESSAGE_LIMIT ? text : `${text.slice(0, ERROR_MESSAGE_LIMIT - 1)}…`;
};

const normalizeRecipientDigits = (phone) => String(phone ?? "").replace(/\D/g, "");

export const whatsappConfig = Object.freeze({
  enabled: Boolean(env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID),
  webhookConfigured: Boolean(env.WHATSAPP_WEBHOOK_VERIFY_TOKEN && env.WHATSAPP_APP_SECRET),
  apiVersion: env.WHATSAPP_API_VERSION,
  defaultUnitCostCents: env.WHATSAPP_DEFAULT_UNIT_COST_CENTS,
  maxMonthlyLimitCents: env.WHATSAPP_MAX_MONTHLY_LIMIT_CENTS,
});

export function hashRecipientPhone(phone, secret = env.CREDENTIAL_NUMBER_SECRET) {
  const digits = normalizeRecipientDigits(phone);
  return createHmac("sha256", secret).update(digits).digest("hex");
}

export function verifyWebhookSignature(rawBody, signatureHeader, appSecret = env.WHATSAPP_APP_SECRET) {
  if (!appSecret || !signatureHeader || !rawBody) return false;
  const match = /^sha256=([a-f0-9]{64})$/i.exec(String(signatureHeader).trim());
  if (!match) return false;

  const expectedHex = createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const expected = Buffer.from(expectedHex, "hex");
  const received = Buffer.from(match[1], "hex");
  if (expected.length !== received.length) return false;
  return timingSafeEqual(expected, received);
}

export function createWhatsAppClient({ fetchImpl = globalThis.fetch, envConfig = env } = {}) {
  const accessToken = envConfig.WHATSAPP_ACCESS_TOKEN || "";
  const phoneNumberId = envConfig.WHATSAPP_PHONE_NUMBER_ID || "";
  const apiVersion = envConfig.WHATSAPP_API_VERSION || "v27.0";
  const webhookVerifyToken = envConfig.WHATSAPP_WEBHOOK_VERIFY_TOKEN || "";
  const appSecret = envConfig.WHATSAPP_APP_SECRET || "";
  const isConfigured = Boolean(accessToken && phoneNumberId);
  const webhookConfigured = Boolean(webhookVerifyToken && appSecret);
  const defaultUnitCostCents = envConfig.WHATSAPP_DEFAULT_UNIT_COST_CENTS ?? 5;
  const maxMonthlyLimitCents = envConfig.WHATSAPP_MAX_MONTHLY_LIMIT_CENTS ?? 1_000_000;

  return {
    isConfigured,
    webhookConfigured,
    apiVersion,
    defaultUnitCostCents,
    maxMonthlyLimitCents,
    webhookVerifyToken,
    appSecret,

    async sendTemplateMessage({ to, templateName, bodyParameters }) {
      if (!isConfigured) {
        return {
          ok: false,
          providerMessageId: null,
          errorCode: "NOT_CONFIGURED",
          errorMessage: "Integração com WhatsApp não configurada no servidor",
        };
      }

      const recipient = normalizeRecipientDigits(to);
      if (!recipient) {
        return {
          ok: false,
          providerMessageId: null,
          errorCode: "INVALID_PHONE",
          errorMessage: "Telefone do destinatário ausente ou inválido",
        };
      }

      const url = `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(phoneNumberId)}/messages`;
      const payload = {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: `+${recipient}`,
        type: "template",
        template: {
          name: templateName,
          language: { code: "pt_BR" },
          components: [{ type: "body", parameters: bodyParameters }],
        },
      };

      try {
        const response = await fetchImpl(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        let body = null;
        try {
          body = await response.json();
        } catch {
          body = null;
        }

        if (!response.ok) {
          const metaError = body?.error;
          return {
            ok: false,
            providerMessageId: null,
            errorCode: String(metaError?.code ?? response.status),
            errorMessage: truncate(metaError?.message ?? `Erro HTTP ${response.status} ao enviar mensagem`),
          };
        }

        const providerMessageId = body?.messages?.[0]?.id ?? null;
        if (!providerMessageId) {
          return {
            ok: false,
            providerMessageId: null,
            errorCode: "MISSING_MESSAGE_ID",
            errorMessage: "Resposta da Meta sem identificador de mensagem",
          };
        }

        return { ok: true, providerMessageId, errorCode: null, errorMessage: null };
      } catch (error) {
        return {
          ok: false,
          providerMessageId: null,
          errorCode: error?.name === "TimeoutError" ? "TIMEOUT" : "NETWORK_ERROR",
          errorMessage: truncate(error?.message ?? "Falha de rede ao enviar mensagem no WhatsApp"),
        };
      }
    },
  };
}

export const whatsappClient = createWhatsAppClient();
