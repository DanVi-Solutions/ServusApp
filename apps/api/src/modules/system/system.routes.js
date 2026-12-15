import { createDocumentedRouter } from "../../shared/docs/documentedRouter.js";
import { markdown } from "../../shared/docs/markdown.js";
import {
  checkInQrRotateRateLimit,
  publicReadRateLimit,
  tooManyAttemptsResponse,
} from "../../shared/middlewares/rateLimit.js";
import { createSystemController } from "./system.controller.js";
import * as res from "./system.responses.js";
import { updateSystemConfigBody } from "./system.validation.js";

const controller = createSystemController();

export const systemRouter = createDocumentedRouter({
  prefix: "/system",
  tag: "System",
  tagDescription: markdown(
    "Status operacional e configurações globais do sistema.",
    "",
    "A consulta pública `/system/status` informa se o sistema está em manutenção. As rotas `/system/config` " +
      "e `POST /system/sessions/end-all` são restritas à conta `DEVELOPER`. `GET /system/check-in-qr` permite que `GENERAL_MANAGER` ou acima " +
      "consultem o QR Code oficial de check-in, enquanto `POST /system/check-in-qr/rotate` é restrita a `ADMINISTRATOR` e `DEVELOPER`.",
  ),
});
const r = systemRouter;

r.get(
  "/status",
  {
    summary: "Consultar status do sistema",
    description: markdown("Informa se o modo de manutenção está ativo. Rota pública usada pela tela de acesso."),
    auth: false,
    before: [publicReadRateLimit],
    responses: { 200: res.systemStatus, 429: tooManyAttemptsResponse },
  },
  controller.getStatus,
);

r.get(
  "/config",
  {
    summary: "Consultar configurações do sistema",
    description: markdown("Retorna o estado atual do modo de manutenção e a data da última alteração."),
    responses: { 200: res.systemConfig },
  },
  controller.getConfig,
);

r.patch(
  "/config",
  {
    summary: "Atualizar configurações do sistema",
    description: markdown("Liga ou desliga o modo de manutenção global do sistema."),
    body: updateSystemConfigBody,
    responses: { 200: res.systemConfig },
  },
  controller.updateConfig,
);

r.post(
  "/sessions/end-all",
  {
    summary: "Encerrar todas as sessões",
    description: markdown(
      "Desconecta **todas as pessoas de todos os dispositivos**, inclusive outros desenvolvedores e aparelhos " +
        "que não estão em uso. Só a sessão de quem fez a requisição continua aberta. Cada pessoa precisa entrar " +
        "de novo com o código de acesso.",
      "",
      "**Quem pode:** `DEVELOPER`.",
    ),
    responses: { 200: res.endedSessions },
  },
  controller.endAllSessions,
);

r.get(
  "/check-in-qr",
  {
    summary: "Consultar QR Code de check-in",
    description: markdown(
      "Retorna o código atual do QR Code oficial exibido na igreja para validação de check-in dos voluntários.",
      "",
      "**Quem pode:** `GENERAL_MANAGER`, `ADMINISTRATOR` e `DEVELOPER`.",
    ),
    responses: { 200: res.checkInQr },
  },
  controller.getCheckInQr,
);

r.post(
  "/check-in-qr/rotate",
  {
    summary: "Redefinir QR Code de check-in",
    description: markdown(
      "Gera um novo código oficial para o QR Code de check-in, invalidando imediatamente o QR Code anterior.",
      "",
      "**Quem pode:** `ADMINISTRATOR` e `DEVELOPER`.",
    ),
    before: [checkInQrRotateRateLimit],
    responses: { 200: res.checkInQr, 429: tooManyAttemptsResponse },
  },
  controller.rotateCheckInQr,
);
