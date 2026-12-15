import { createDocumentedRouter } from "../../shared/docs/documentedRouter.js";
import { markdown } from "../../shared/docs/markdown.js";
import { publicReadRateLimit, tooManyAttemptsResponse } from "../../shared/middlewares/rateLimit.js";
import { createLiturgyController } from "./liturgy.controller.js";
import * as res from "./liturgy.responses.js";
import {
  blockParams,
  createBlockBody,
  reorderBlocksBody,
  scheduleIdParams,
  timerActionBody,
  updateBlockBody,
  updateLiturgyBody,
  updateViewerAccessBody,
  viewerIdParams,
} from "./liturgy.validation.js";

const controller = createLiturgyController();

const manageRule = markdown(
  "**Quem pode:** desenvolvedores, administradores, líderes gerais e voluntários do ministério com liturgia habilitada (Produção).",
);

export const liturgyRouter = createDocumentedRouter({
  prefix: "/liturgy",
  tag: "Liturgia",
  tagDescription: markdown(
    "**Liturgia dos cultos**: blocos do culto com duração planejada e timer sincronizado em tempo real.",
    "",
    "Programadores (liderança geral, administradores, desenvolvedores e ministério de Produção) editam os blocos, " +
      "ajustam tempos e controlam o timer ao vivo. Espectadores acompanham a liturgia publicada em tempo real, mesmo sem login.",
  ),
});
const r = liturgyRouter;

r.get(
  "/public",
  {
    summary: "Liturgias públicas",
    description: markdown(
      "Lista as liturgias **publicadas** dos cultos recentes e próximos.",
      "",
      "**Quem pode:** qualquer pessoa, sem login.",
    ),
    auth: false,
    before: [publicReadRateLimit],
    responses: { 200: res.publicLiturgyListResponse, 429: tooManyAttemptsResponse },
  },
  controller.listPublic,
);

r.get(
  "/public/:scheduleId",
  {
    summary: "Detalhar liturgia pública",
    description: "**Quem pode:** qualquer pessoa, sem login (apenas se publicada).",
    auth: false,
    before: [publicReadRateLimit],
    params: scheduleIdParams,
    responses: { 200: res.publicLiturgyDetailResponse, 429: tooManyAttemptsResponse },
  },
  controller.getPublicByScheduleId,
);

r.get(
  "/public/:scheduleId/stream",
  {
    summary: "Acompanhar liturgia em tempo real (SSE)",
    description: markdown(
      "Abre um fluxo Server-Sent Events (`text/event-stream`) com atualizações em tempo real dos blocos e do timer.",
      "",
      "**Quem pode:** qualquer pessoa, sem login (apenas se publicada).",
    ),
    auth: false,
    before: [publicReadRateLimit],
    params: scheduleIdParams,
    responses: { 200: { description: "Fluxo SSE (`text/event-stream`)" }, 429: tooManyAttemptsResponse },
  },
  controller.streamPublic,
);

r.get(
  "/",
  {
    summary: "Listar cultos com liturgia",
    description: markdown(
      "Programadores veem todos os cultos do ministério de Produção; espectadores autorizados veem apenas liturgias publicadas.",
      "",
      "**Quem pode:** programadores e espectadores autorizados pela liderança geral ou desenvolvedores.",
    ),
    responses: { 200: res.liturgyListResponse },
  },
  controller.list,
);

r.get(
  "/viewers",
  {
    summary: "Listar candidatos e espectadores autorizados da liturgia",
    description: "**Quem pode:** desenvolvedores, administradores e líderes gerais.",
    responses: { 200: res.liturgyViewerListResponse },
  },
  controller.listViewers,
);

r.patch(
  "/viewers/:credentialId",
  {
    summary: "Autorizar ou revogar modo espectador de uma credencial",
    description: "**Quem pode:** desenvolvedores, administradores e líderes gerais.",
    params: viewerIdParams,
    body: updateViewerAccessBody,
    responses: { 200: res.liturgyViewerUpdatedResponse },
  },
  controller.setViewerAccess,
);

r.get(
  "/:scheduleId",
  {
    summary: "Detalhar liturgia de um culto",
    description: "**Quem pode:** qualquer pessoa com a conta ativa (rascunhos apenas para programadores).",
    params: scheduleIdParams,
    responses: { 200: res.liturgyDetailResponse },
  },
  controller.getByScheduleId,
);

r.patch(
  "/:scheduleId",
  {
    summary: "Publicar ou ocultar liturgia",
    description: manageRule,
    params: scheduleIdParams,
    body: updateLiturgyBody,
    responses: { 200: res.liturgyDetailResponse },
  },
  controller.updateSettings,
);

r.post(
  "/:scheduleId/blocks",
  {
    summary: "Adicionar bloco à liturgia",
    description: manageRule,
    params: scheduleIdParams,
    body: createBlockBody,
    responses: { 201: res.liturgyDetailResponse },
  },
  controller.createBlock,
);

r.patch(
  "/:scheduleId/blocks/:blockId",
  {
    summary: "Editar bloco da liturgia",
    description: manageRule,
    params: blockParams,
    body: updateBlockBody,
    responses: { 200: res.liturgyDetailResponse },
  },
  controller.updateBlock,
);

r.delete(
  "/:scheduleId/blocks/:blockId",
  {
    summary: "Remover bloco da liturgia",
    description: manageRule,
    params: blockParams,
    responses: { 200: res.liturgyDetailResponse },
  },
  controller.deleteBlock,
);

r.put(
  "/:scheduleId/blocks/reorder",
  {
    summary: "Reordenar blocos da liturgia",
    description: manageRule,
    params: scheduleIdParams,
    body: reorderBlocksBody,
    responses: { 200: res.liturgyDetailResponse },
  },
  controller.reorderBlocks,
);

r.post(
  "/:scheduleId/timer",
  {
    summary: "Controlar timer da liturgia em tempo real",
    description: manageRule,
    params: scheduleIdParams,
    body: timerActionBody,
    responses: { 200: res.liturgyDetailResponse },
  },
  controller.controlTimer,
);
