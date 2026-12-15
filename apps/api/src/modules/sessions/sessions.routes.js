import { createDocumentedRouter } from "../../shared/docs/documentedRouter.js";
import { markdown } from "../../shared/docs/markdown.js";
import { createSessionsController } from "./sessions.controller.js";
import * as res from "./sessions.responses.js";
import { credentialIdParams, renameSessionBody, sessionIdParams } from "./sessions.validation.js";

const controller = createSessionsController();

const notPrimaryDevice = {
  description: "Este dispositivo não é o celular principal (`details.code = NOT_PRIMARY_DEVICE`)",
};

const managerRule = markdown(
  "**Quem pode:**",
  "- a própria pessoa;",
  "- department manager ou acima, sobre quem tem papel abaixo do seu e participa de um ministério em comum;",
  "- o administrador, sobre qualquer pessoa.",
);

export const sessionsRouter = createDocumentedRouter({
  prefix: "/sessions",
  tag: "Sessions",
  tagDescription: markdown(
    "Dispositivos em que a pessoa está logada. Cada login abre uma sessão; renovar o token mantém a mesma sessão.",
    "",
    "Cada pessoa pode ficar conectada em **até 4 dispositivos** ao mesmo tempo. No quinto, o login é recusado " +
      "(`409`, `details.code = DEVICE_LIMIT`) até que ela desconecte um dos outros. Administradores e developers " +
      "não têm limite.",
    "",
    "O **celular principal** é o celular escolhido pela pessoa; enquanto ela não escolher, é o primeiro celular em " +
      "que entrou (a sessão aberta mais antiga vinda de um celular). **Computador nunca é principal.** Só o principal " +
      "vê e desconecta os outros dispositivos, aprova login por QR Code e passa o posto para outro celular; os demais " +
      "recebem `403` (`details.code = NOT_PRIMARY_DEVICE`, com `details.primaryUserAgent`). Se o principal sair, o " +
      "celular conectado há mais tempo assume.",
    "",
    "**Administradores e developers não têm celular principal:** qualquer celular deles vê e desconecta os outros " +
      "dispositivos e aprova login por QR Code. Computadores deles recebem `422` (`details.code = NOT_A_PHONE`). " +
      "Para eles, `primary` é sempre `false` e as rotas de tornar principal não fazem nada.",
    "",
    "Ao entrar em um celular novo, o app pergunta se a pessoa quer torná-lo o principal (`GET /sessions/current` " +
      "e `POST /sessions/current/primary`).",
    "",
    "Encerrar uma sessão bloqueia aquele dispositivo **na hora**: o `accessToken` dele para de funcionar e a " +
      "pessoa precisa entrar de novo.",
  ),
});
const r = sessionsRouter;

r.get(
  "/",
  {
    summary: "Listar meus dispositivos conectados",
    description: markdown(
      "Retorna as sessões abertas da pessoa logada, da usada mais recentemente para a mais antiga. `current: true` " +
        "marca o dispositivo que fez esta requisição e `primary: true`, o celular principal.",
      "",
      "**Quem pode:** o celular principal da pessoa logada; para administradores e developers, qualquer celular.",
    ),
    statuses: null,
    responses: { 200: res.mySessions, 403: notPrimaryDevice },
  },
  controller.listMine,
);

r.get(
  "/current",
  {
    summary: "Ver este dispositivo",
    description: markdown(
      "Diz se este dispositivo é celular, se é o celular principal e se pode passar a ser o principal agora.",
      "",
      "**Quem pode:** qualquer pessoa logada.",
    ),
    statuses: null,
    responses: { 200: res.currentSession },
  },
  controller.current,
);

r.post(
  "/current/primary",
  {
    summary: "Tornar este celular o principal",
    description: markdown(
      "Transfere o posto de celular principal para este dispositivo. Se ele já for o principal, não faz nada.",
      "",
      "**Regras:**",
      "- precisa ser um celular (`422`, `details.code = NOT_A_PHONE`);",
      "- só vale logo depois de entrar, nos primeiros 10 minutos da sessão (`403`, `details.code = " +
        "PRIMARY_CLAIM_EXPIRED`). Depois disso, a troca é feita pelo celular principal atual.",
      "",
      "**Quem pode:** qualquer pessoa logada, para a própria sessão.",
    ),
    statuses: null,
    responses: {
      204: null,
      403: { description: "Passou o prazo para assumir o posto (`details.code = PRIMARY_CLAIM_EXPIRED`)" },
      422: { description: "Este dispositivo não é um celular (`details.code = NOT_A_PHONE`)" },
    },
  },
  controller.claimPrimary,
);

r.post(
  "/:sessionId/primary",
  {
    summary: "Escolher outro celular como principal",
    description: markdown(
      "O celular principal passa o posto para outro celular conectado da mesma pessoa. Depois disso, este " +
        "dispositivo deixa de gerenciar os dispositivos.",
      "",
      "**Quem pode:** o celular principal da pessoa logada.",
    ),
    statuses: null,
    params: sessionIdParams,
    responses: {
      204: null,
      403: notPrimaryDevice,
      404: { description: "Sessão não encontrada" },
      422: { description: "A sessão escolhida não é de um celular (`details.code = NOT_A_PHONE`)" },
    },
  },
  controller.transferPrimary,
);

r.patch(
  "/:sessionId",
  {
    summary: "Renomear um dispositivo",
    description: markdown(
      "Dá um nome ao dispositivo para a pessoa reconhecê-lo mais fácil, como \"Celular da Ana\". Mandar `name` " +
        "vazio ou `null` volta ao nome automático.",
      "",
      "**Quem pode:** o celular principal da pessoa logada, para qualquer um dos dispositivos dela.",
    ),
    statuses: null,
    params: sessionIdParams,
    body: renameSessionBody,
    responses: { 204: null, 403: notPrimaryDevice, 404: { description: "Sessão não encontrada" } },
  },
  controller.rename,
);

r.get(
  "/credentials/:credentialId",
  {
    summary: "Listar os dispositivos conectados de uma pessoa",
    description: markdown(
      "Retorna as sessões abertas da credencial informada. Útil para o suporte verificar onde a pessoa está logada.",
      "",
      managerRule,
    ),
    params: credentialIdParams,
    responses: { 200: res.sessions },
  },
  controller.listOf,
);

r.delete(
  "/",
  {
    summary: "Sair de todos os outros dispositivos",
    description: markdown(
      "Encerra todas as sessões da pessoa logada, **exceto** a deste dispositivo. Para sair também deste, " +
        "chame `POST /auth/logout` em seguida.",
      "",
      "**Quem pode:** o celular principal da pessoa logada.",
    ),
    statuses: null,
    responses: { 200: res.endedSessions, 403: notPrimaryDevice },
  },
  controller.endMyOthers,
);

r.delete(
  "/:sessionId",
  {
    summary: "Sair de um dispositivo específico",
    description: markdown(
      "Encerra uma das sessões da pessoa logada, por exemplo a de um celular perdido. Pode ser a sessão atual.",
      "",
      "Só encerra sessões da própria pessoa: o ID de uma sessão de outra pessoa responde 404.",
      "",
      "**Quem pode:** o celular principal, para qualquer sessão; os demais dispositivos, só para a própria sessão.",
    ),
    statuses: null,
    params: sessionIdParams,
    responses: { 204: null, 403: notPrimaryDevice },
  },
  controller.endMine,
);

r.delete(
  "/credentials/:credentialId",
  {
    summary: "Desconectar uma pessoa de todos os dispositivos",
    description: markdown(
      "Encerra todas as sessões da credencial informada. A pessoa continua podendo entrar com o código dela; " +
        "para impedir isso, desative a conta ou gere um código novo.",
      "",
      managerRule,
    ),
    params: credentialIdParams,
    responses: { 200: res.endedSessions },
  },
  controller.endAllOf,
);
