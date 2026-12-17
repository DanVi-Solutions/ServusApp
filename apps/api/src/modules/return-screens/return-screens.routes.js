import { createDocumentedRouter } from "../../shared/docs/documentedRouter.js";
import { markdown } from "../../shared/docs/markdown.js";
import {
  publicReadRateLimit,
  returnScreenStreamRateLimit,
  tooManyAttemptsResponse,
} from "../../shared/middlewares/rateLimit.js";
import { createReturnScreensController } from "./return-screens.controller.js";
import * as res from "./return-screens.responses.js";
import { createScreenBody, screenIdParams, screenTokenParams, updateScreenBody } from "./return-screens.validation.js";

const controller = createReturnScreensController();

const viewRule = markdown(
  "**Quem pode:** administradores, desenvolvedores e membros dos ministérios que organizam a programação " +
    "ou têm permissão de visualizar as telas de retorno.",
);
const manageRule = markdown(
  "**Quem pode:** administradores, desenvolvedores e o gerente ou líder geral do ministério responsável pela programação.",
);
const publicRule = markdown(
  "**Quem pode:** qualquer pessoa com o link da tela, sem login. " +
    "Exibe apenas título e duração dos blocos, timer, relógio e avisos.",
);

export const returnScreensRouter = createDocumentedRouter({
  prefix: "/return-screens",
  tag: "Telas de retorno",
  tagDescription: markdown(
    "**Telas de retorno** com link fixo. Cada tela exibe a programação cujo período reservado está em andamento; " +
      "fora das reservas, mostra o relógio e aguarda o próximo culto.",
  ),
});
const r = returnScreensRouter;

r.get(
  "/",
  {
    summary: "Listar telas de retorno",
    description: viewRule,
    responses: { 200: res.returnScreenListResponse },
  },
  controller.list,
);

r.post(
  "/",
  {
    summary: "Criar tela de retorno",
    description: manageRule,
    body: createScreenBody,
    responses: { 201: res.returnScreen },
  },
  controller.create,
);

r.patch(
  "/:id",
  {
    summary: "Renomear tela de retorno",
    description: manageRule,
    params: screenIdParams,
    body: updateScreenBody,
    responses: { 200: res.returnScreen },
  },
  controller.update,
);

r.delete(
  "/:id",
  {
    summary: "Excluir tela de retorno",
    description: markdown("Telas em uso precisam ser liberadas antes. Reservas futuras ficam sem tela.", "", manageRule),
    params: screenIdParams,
    responses: { 204: { description: "Tela excluída" } },
  },
  controller.remove,
);

r.get(
  "/public/:token",
  {
    summary: "Estado atual da tela de retorno",
    description: publicRule,
    auth: false,
    before: [publicReadRateLimit],
    params: screenTokenParams,
    responses: { 200: res.returnScreenFeedResponse, 429: tooManyAttemptsResponse },
  },
  controller.publicFeed,
);

r.get(
  "/public/:token/stream",
  {
    summary: "Acompanhar a tela de retorno em tempo real (SSE)",
    description: markdown(
      "Fluxo Server-Sent Events (`text/event-stream`). Eventos: `snapshot` ao conectar, `update` a cada mudança " +
        "e `removed` se a tela for excluída.",
      "",
      publicRule,
    ),
    auth: false,
    before: [returnScreenStreamRateLimit],
    params: screenTokenParams,
    responses: { 200: { description: "Fluxo SSE (`text/event-stream`)" }, 429: tooManyAttemptsResponse },
  },
  controller.publicStream,
);
