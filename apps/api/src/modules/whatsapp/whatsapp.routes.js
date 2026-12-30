import { createDocumentedRouter } from "../../shared/docs/documentedRouter.js";
import { markdown } from "../../shared/docs/markdown.js";
import {
  tooManyAttemptsResponse,
  whatsappSettingsRateLimit,
  whatsappWebhookRateLimit,
} from "../../shared/middlewares/rateLimit.js";
import { createWhatsAppController } from "./whatsapp.controller.js";
import * as res from "./whatsapp.responses.js";
import {
  departmentParams,
  reportQuery,
  settingsQuery,
  updateAdminSettingsBody,
  updateDepartmentSettingsBody,
  updateDeveloperSettingsBody,
  webhookVerifyQuery,
} from "./whatsapp.validation.js";

const controller = createWhatsAppController();

export const whatsappRouter = createDocumentedRouter({
  prefix: "/whatsapp",
  tag: "WhatsApp",
  tagDescription: markdown(
    "Controle hierárquico de envio de notificações via WhatsApp Cloud API, limite mensal de gastos, webhook da Meta e relatório financeiro.",
    "",
    "**Hierarquia:** `DEVELOPER` controla apenas travas técnicas e tarifa unitária de referência; `ADMINISTRATOR` controla o limite mensal em R$, a política global (`Todos os ministérios`) e cada ministério individualmente; `GENERAL_MANAGER` configura apenas os próprios ministérios.",
  ),
});
const r = whatsappRouter;

r.get(
  "/webhook",
  {
    summary: "Validar webhook da Meta",
    description: markdown("Responde ao desafio inicial (`hub.challenge`) da Meta Cloud API."),
    auth: false,
    before: [whatsappWebhookRateLimit],
    query: webhookVerifyQuery,
    responses: { 200: { description: "Desafio confirmado em texto puro" }, 429: tooManyAttemptsResponse },
  },
  controller.verifyWebhook,
);

r.post(
  "/webhook",
  {
    summary: "Receber status de entrega da Meta",
    description: markdown(
      "Atualiza o status (`sent`, `delivered`, `read`, `failed`) e os metadados de tarifação usando validação HMAC-SHA256.",
    ),
    auth: false,
    before: [whatsappWebhookRateLimit],
    responses: { 200: res.webhookAckResponse, 429: tooManyAttemptsResponse },
  },
  controller.handleWebhook,
);

r.get(
  "/settings",
  {
    summary: "Consultar configurações de WhatsApp",
    description: markdown(
      "Retorna o estado em cascata dos 10 tipos de aviso, permissões de edição, gasto do mês atual e políticas dos ministérios permitidos.",
    ),
    query: settingsQuery,
    responses: { 200: res.whatsappSettingsResponse },
  },
  controller.getSettings,
);

r.patch(
  "/settings/developer",
  {
    summary: "Atualizar travas técnicas e tarifa estimada",
    description: markdown("**Quem pode:** apenas `DEVELOPER`."),
    before: [whatsappSettingsRateLimit],
    body: updateDeveloperSettingsBody,
    responses: { 200: res.whatsappSettingsResponse, 429: tooManyAttemptsResponse },
  },
  controller.updateDeveloperSettings,
);

r.patch(
  "/settings/admin",
  {
    summary: "Atualizar política global e limite mensal da igreja",
    description: markdown("**Quem pode:** apenas `ADMINISTRATOR` (a conta `DEVELOPER` recebe `403`)."),
    before: [whatsappSettingsRateLimit],
    body: updateAdminSettingsBody,
    responses: { 200: res.whatsappSettingsResponse, 429: tooManyAttemptsResponse },
  },
  controller.updateAdminSettings,
);

r.patch(
  "/settings/departments/:departmentId",
  {
    summary: "Atualizar avisos de WhatsApp de um ministério",
    description: markdown(
      "**Quem pode:** `ADMINISTRATOR` (qualquer ministério) e `GENERAL_MANAGER` (próprios ministérios).",
    ),
    before: [whatsappSettingsRateLimit],
    params: departmentParams,
    body: updateDepartmentSettingsBody,
    responses: { 200: res.whatsappSettingsResponse, 429: tooManyAttemptsResponse },
  },
  controller.updateDepartmentSettings,
);

r.get(
  "/report",
  {
    summary: "Obter relatório de gastos e envios do WhatsApp",
    description: markdown("**Quem pode:** `ADMINISTRATOR` (com edição de limite) e `DEVELOPER` (somente leitura)."),
    query: reportQuery,
    responses: { 200: res.whatsappReportResponse },
  },
  controller.getReport,
);
