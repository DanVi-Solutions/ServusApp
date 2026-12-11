import { createDocumentedRouter } from "../../shared/docs/documentedRouter.js";
import { markdown } from "../../shared/docs/markdown.js";
import {
  authLogoutRateLimit,
  authRefreshRateLimit,
  loginRateLimit,
  qrLoginApproveRateLimit,
  qrLoginStartRateLimit,
  qrLoginStatusRateLimit,
  tooManyAttemptsResponse,
} from "../../shared/middlewares/rateLimit.js";
import { createAuthController } from "./auth.controller.js";
import * as res from "./auth.responses.js";
import { loginBody, qrLoginCodeBody, qrLoginPollBody, refreshTokenBody } from "./auth.validation.js";

const controller = createAuthController();

export const authRouter = createDocumentedRouter({
  prefix: "/auth",
  tag: "Auth",
  tagDescription: markdown(
    "Entrar, manter e encerrar a sessão do dispositivo atual.",
    "",
    "Não há senha: a pessoa entra com o **código da credencial** (`SVS-XXXXXXXXXX`) ou lendo, com o celular " +
      "principal, o **QR Code** exibido na tela de login. Para ver ou encerrar outros dispositivos, use o " +
      "grupo **Sessions**.",
    "",
    "Cada pessoa pode ficar conectada em até **4 dispositivos**. Acima disso, o login responde `409` com " +
      "`details.code = DEVICE_LIMIT`. Administradores e developers não têm limite.",
  ),
});
const r = authRouter;

r.post(
  "/login",
  {
    summary: "Entrar com o código da credencial",
    description: markdown(
      "Abre uma sessão neste dispositivo e devolve os tokens de acesso.",
      "",
      "**Depois do login, confira `credential.status`:**",
      "- `PENDING` → leve a pessoa ao primeiro acesso (`POST /credentials/me/first-access`).",
      "- `RECOVERING` → leve a pessoa a concluir a recuperação (`POST /credentials/me/complete-recovery`).",
      "- `ACTIVE` → acesso normal.",
      "",
      "Se a pessoa já estiver conectada em 4 dispositivos, o login é recusado com `409` (`details.code = " +
        "DEVICE_LIMIT`) até que ela desconecte um deles.",
      "",
      "**Limite:** 10 tentativas a cada 15 minutos por IP.",
      "",
      "**Quem pode:** qualquer pessoa com um código válido e conta não desativada.",
    ),
    auth: false,
    before: [loginRateLimit],
    body: loginBody,
    responses: {
      200: res.session,
      401: { description: "Código de credencial inválido" },
      403: { description: "Conta desativada (INACTIVE)" },
      409: { description: "Limite de 4 dispositivos conectados atingido (`details.code = DEVICE_LIMIT`)" },
      429: tooManyAttemptsResponse,
      503: { description: "Sistema em modo de manutenção" },
    },
  },
  controller.login,
);

r.post(
  "/refresh",
  {
    summary: "Renovar a sessão",
    description: markdown(
      "Troca o `refreshToken` por um par novo de tokens, sem pedir o código de novo. Chame quando o " +
        "`accessToken` expirar (resposta 401).",
      "",
      "O `refreshToken` enviado **deixa de valer** na hora: guarde sempre o novo. Se dois pedidos usarem o " +
        "mesmo refresh ao mesmo tempo, só o primeiro funciona.",
      "",
      "**Quem pode:** quem tiver um refresh token válido (não precisa do `accessToken`).",
    ),
    auth: false,
    before: [authRefreshRateLimit],
    body: refreshTokenBody,
    responses: {
      200: res.session,
      401: { description: "Refresh token inválido, já usado, expirado ou sessão encerrada" },
      403: { description: "Conta desativada (INACTIVE)" },
      429: tooManyAttemptsResponse,
      503: { description: "Sistema em modo de manutenção" },
    },
  },
  controller.refresh,
);

r.post(
  "/logout",
  {
    summary: "Sair deste dispositivo",
    description: markdown(
      "Encerra a sessão do refresh token informado. O `accessToken` dessa sessão também para de funcionar " +
        "na hora.",
      "",
      "Pode ser chamado mais de uma vez sem erro, mesmo com o `accessToken` já expirado.",
      "",
      "Para encerrar outros dispositivos, use `DELETE /sessions` ou `DELETE /sessions/{sessionId}`.",
    ),
    auth: false,
    before: [authLogoutRateLimit],
    body: refreshTokenBody,
    responses: { 204: null, 429: tooManyAttemptsResponse },
  },
  controller.logout,
);

const notPrimaryDevice = {
  description: "Este dispositivo não é o celular principal (`details.code = NOT_PRIMARY_DEVICE`)",
};

const qrLoginFlow = markdown(
  "**Fluxo do login por QR Code:**",
  "1. o navegador que quer entrar chama `POST /auth/qr-login` e exibe `qrCode` como QR Code;",
  "2. a pessoa, no **celular principal**, lê o código em **Meus dispositivos → Conectar dispositivo**, confere o " +
    "navegador com `POST /auth/qr-login/preview` e confirma com `POST /auth/qr-login/approve`;",
  "3. enquanto isso, o navegador consulta `POST /auth/qr-login/status` a cada 2 segundos e, quando vier " +
    "`APPROVED`, guarda os tokens da sessão.",
  "",
  "O QR Code vale 2 minutos e só pode ser usado uma vez.",
);

r.post(
  "/qr-login",
  {
    summary: "Gerar QR Code de login",
    description: markdown(
      "Cria um pedido de login por QR Code para este navegador.",
      "",
      qrLoginFlow,
      "",
      "**Limite:** 20 QR Codes a cada 15 minutos por IP.",
      "",
      "**Quem pode:** qualquer pessoa, sem estar logada.",
    ),
    auth: false,
    before: [qrLoginStartRateLimit],
    responses: { 201: res.qrLoginStarted, 429: tooManyAttemptsResponse },
  },
  controller.startQrLogin,
);

r.post(
  "/qr-login/status",
  {
    summary: "Acompanhar o login por QR Code",
    description: markdown(
      "Informa se o celular já aprovou o login. Quando aprovado, abre a sessão neste navegador e devolve os " +
        "tokens em `session`; o pedido é apagado em seguida.",
      "",
      "A sessão só é aberta se a pessoa ainda estiver abaixo do limite de 4 dispositivos.",
      "",
      "**Limite:** 400 consultas a cada 15 minutos por IP.",
      "",
      "**Quem pode:** o navegador que tem o `pollToken`.",
    ),
    auth: false,
    before: [qrLoginStatusRateLimit],
    body: qrLoginPollBody,
    responses: {
      200: res.qrLoginStatus,
      403: { description: "Conta desativada (INACTIVE)" },
      409: { description: "Limite de 4 dispositivos conectados atingido (`details.code = DEVICE_LIMIT`)" },
      429: tooManyAttemptsResponse,
      503: { description: "Sistema em modo de manutenção" },
    },
  },
  controller.qrLoginStatus,
);

r.post(
  "/qr-login/preview",
  {
    summary: "Conferir um QR Code de login",
    description: markdown(
      "Mostra qual navegador pediu o login, para a pessoa confirmar no celular antes de aprovar. Não aprova nada.",
      "",
      "**Quem pode:** o celular principal da pessoa logada.",
    ),
    before: [qrLoginApproveRateLimit],
    body: qrLoginCodeBody,
    responses: {
      200: res.qrLoginPreview,
      403: notPrimaryDevice,
      404: { description: "QR Code inválido, já usado ou expirado" },
      429: tooManyAttemptsResponse,
    },
  },
  controller.previewQrLogin,
);

r.post(
  "/qr-login/approve",
  {
    summary: "Aprovar um login por QR Code",
    description: markdown(
      "Libera o navegador que exibiu o QR Code para entrar na conta da pessoa logada.",
      "",
      "**Regras:**",
      "- o QR Code precisa estar válido e ainda não aprovado;",
      "- a pessoa precisa ter menos de 4 dispositivos conectados.",
      "",
      "**Quem pode:** o celular principal da pessoa logada.",
    ),
    before: [qrLoginApproveRateLimit],
    body: qrLoginCodeBody,
    responses: {
      204: null,
      403: notPrimaryDevice,
      404: { description: "QR Code inválido, já usado ou expirado" },
      409: { description: "Limite de 4 dispositivos conectados atingido (`details.code = DEVICE_LIMIT`)" },
      429: tooManyAttemptsResponse,
    },
  },
  controller.approveQrLogin,
);
