import { createDocumentedRouter } from "../../shared/docs/documentedRouter.js";
import { markdown } from "../../shared/docs/markdown.js";
import { createLiturgyController } from "./liturgy.controller.js";
import * as res from "./liturgy.responses.js";
import {
  blockParams,
  copyBlocksBody,
  createBlockBody,
  createProgramBody,
  noticeBody,
  programIdParams,
  reorderBlocksBody,
  runParams,
  timerActionBody,
  updateBlockBody,
  updateProgramBody,
  updateViewerAccessBody,
  viewerParams,
} from "./liturgy.validation.js";

const controller = createLiturgyController();

const manageRule = markdown(
  "**Quem pode:** desenvolvedores, administradores, líderes gerais e membros do ministério responsável pela programação.",
);
const viewRule = markdown(
  "**Quem pode:** quem organiza as programações e os espectadores definidos em cada programação (somente leitura).",
  "Espectadores não recebem avisos, atrasos e adiantamentos dos blocos nem o foco no relógio.",
);

export const liturgyRouter = createDocumentedRouter({
  prefix: "/liturgy",
  tag: "Programação",
  tagDescription: markdown(
    "**Programação dos cultos**: blocos com duração planejada, timer ao vivo e avisos exibidos nas telas de retorno.",
    "",
    "Cada programação nasce de um culto da agenda ou de um culto avulso e pode reservar uma tela de retorno " +
      "no período do culto, com antecedência opcional. Duas programações não podem reservar a mesma tela em " +
      "períodos sobrepostos. A tela só passa a exibir a programação quando o período reservado começa. " +
      "Encerrada dentro do horário previsto, a tela é liberada no fim previsto do culto; se o culto passar do " +
      "horário, a tela continua com ele e é liberada manualmente ou 30 minutos depois do encerramento.",
    "",
    "Ao encerrar, os blocos vão para o histórico e a programação volta vazia para o planejamento. A programação e o " +
      "histórico são apagados 24 horas depois do fim do culto, ou do encerramento, se ele passar do horário.",
  ),
});
const r = liturgyRouter;

r.get(
  "/",
  {
    summary: "Listar programações",
    description: markdown(
      "Programações em andamento e próximas. Espectadores recebem só as programações em que foram incluídos.",
      "",
      viewRule,
    ),
    responses: { 200: res.programListResponse },
  },
  controller.list,
);

r.get(
  "/agenda-options",
  {
    summary: "Cultos da agenda disponíveis para uma nova programação",
    description: markdown("Próximos cultos da agenda que ainda não têm programação.", "", manageRule),
    responses: { 200: res.agendaOptionsResponse },
  },
  controller.listAgendaOptions,
);

r.get(
  "/watching/stream",
  {
    summary: "Acompanhar as programações ao vivo (SSE)",
    description: markdown(
      "Fluxo Server-Sent Events (`text/event-stream`) autenticado pelo cabeçalho `Authorization`, com as programações " +
        "ao vivo: todas para quem organiza as programações e, para espectadores, aquelas em que foram incluídos.",
      "Eventos: `snapshot` ao conectar, `update` quando uma delas muda ou entra ao vivo e `removed` quando sai do ar " +
        "ou o acesso é retirado.",
      "",
      viewRule,
    ),
    responses: { 200: { description: "Fluxo SSE (`text/event-stream`)" } },
  },
  controller.watch,
);

r.post(
  "/",
  {
    summary: "Programar um culto",
    description: markdown(
      "Cria a programação a partir de um culto da agenda (`agendaEventId`) ou avulso (`name`, `startsAt` e `endsAt`), " +
        "opcionalmente reservando uma tela de retorno no período, com `screenLeadMinutes` de antecedência. " +
        "Responde 409 se a tela já estiver reservada em um período sobreposto.",
      "",
      manageRule,
    ),
    body: createProgramBody,
    responses: { 201: res.programDetailResponse },
  },
  controller.create,
);

r.get(
  "/:id",
  {
    summary: "Detalhar programação",
    description: viewRule,
    params: programIdParams,
    responses: { 200: res.programDetailResponse },
  },
  controller.getById,
);

r.get(
  "/:id/stream",
  {
    summary: "Acompanhar a programação em tempo real (SSE)",
    description: markdown(
      "Fluxo Server-Sent Events (`text/event-stream`) autenticado pelo cabeçalho `Authorization`.",
      "Eventos: `snapshot` ao conectar (com `activeControllers` para quem organiza a programação), `update` a cada " +
        "alteração, `presence` quando entra ou sai alguém da equipe de controle (enviado apenas para quem organiza) " +
        "e `removed` se a programação for excluída.",
      "",
      viewRule,
    ),
    params: programIdParams,
    responses: { 200: { description: "Fluxo SSE (`text/event-stream`)" } },
  },
  controller.stream,
);

r.patch(
  "/:id",
  {
    summary: "Editar programação, trocar ou liberar a tela de retorno",
    description: markdown(
      "Nome, início e fim só podem ser alterados em cultos avulsos. Envie `returnScreenId: null` para liberar a tela. " +
        "Responde 409 se a nova reserva se sobrepuser a outra na mesma tela.",
      "",
      manageRule,
    ),
    params: programIdParams,
    body: updateProgramBody,
    responses: { 200: res.programDetailResponse },
  },
  controller.update,
);

r.delete(
  "/:id",
  {
    summary: "Excluir programação",
    description: markdown("Não é possível excluir uma programação ao vivo.", "", manageRule),
    params: programIdParams,
    responses: { 204: { description: "Programação excluída" } },
  },
  controller.remove,
);

r.get(
  "/:id/viewers",
  {
    summary: "Listar candidatos e espectadores da programação",
    description: manageRule,
    params: programIdParams,
    responses: { 200: res.liturgyViewerListResponse },
  },
  controller.listViewers,
);

r.patch(
  "/:id/viewers/:credentialId",
  {
    summary: "Incluir ou remover um espectador da programação",
    description: manageRule,
    params: viewerParams,
    body: updateViewerAccessBody,
    responses: { 200: res.liturgyViewerUpdatedResponse },
  },
  controller.setViewerAccess,
);

r.post(
  "/:id/blocks",
  {
    summary: "Adicionar bloco à programação",
    description: manageRule,
    params: programIdParams,
    body: createBlockBody,
    responses: { 201: res.programDetailResponse },
  },
  controller.createBlock,
);

r.put(
  "/:id/blocks/reorder",
  {
    summary: "Reordenar blocos da programação",
    description: manageRule,
    params: programIdParams,
    body: reorderBlocksBody,
    responses: { 200: res.programDetailResponse },
  },
  controller.reorderBlocks,
);

r.post(
  "/:id/blocks/copy",
  {
    summary: "Copiar blocos de outra programação",
    description: markdown(
      "Copia um, vários ou todos os blocos de outra programação (do planejamento atual ou do histórico) para esta " +
        "programação. `APPEND` adiciona ao final (permitido ao vivo) e `REPLACE` substitui os blocos atuais (recusado " +
        "com 409 ao vivo).",
      "",
      manageRule,
    ),
    params: programIdParams,
    body: copyBlocksBody,
    responses: { 200: res.programDetailResponse },
  },
  controller.copyBlocks,
);

r.patch(
  "/:id/blocks/:blockId",
  {
    summary: "Editar bloco da programação",
    description: manageRule,
    params: blockParams,
    body: updateBlockBody,
    responses: { 200: res.programDetailResponse },
  },
  controller.updateBlock,
);

r.delete(
  "/:id/blocks/:blockId",
  {
    summary: "Remover bloco da programação",
    description: manageRule,
    params: blockParams,
    responses: { 200: res.programDetailResponse },
  },
  controller.deleteBlock,
);

r.post(
  "/:id/timer",
  {
    summary: "Controlar o timer ao vivo",
    description: markdown(
      "`FINISH`, ou `NEXT` no último bloco, encerra o controle: os blocos vão para o histórico e a programação volta " +
        "vazia para o planejamento.",
      "",
      "`AUTO_ADVANCE` com `enabled: true` arma o avanço automático: quando o timer chegar a zero, o servidor passa " +
        "para o próximo bloco e desliga o avanço. Qualquer troca de bloco também desliga. Responde 409 no último " +
        "bloco ou se o tempo do bloco já acabou.",
      "",
      manageRule,
    ),
    params: programIdParams,
    body: timerActionBody,
    responses: { 200: res.programDetailResponse },
  },
  controller.controlTimer,
);

r.get(
  "/:id/history",
  {
    summary: "Histórico das programações feitas neste culto",
    description: markdown(
      "Da mais recente para a mais antiga, com o atraso ou adiantamento de cada bloco.",
      "",
      manageRule,
    ),
    params: programIdParams,
    responses: { 200: res.programHistoryResponse },
  },
  controller.listHistory,
);

r.post(
  "/:id/history/:runId/copy",
  {
    summary: "Copiar um planejamento do histórico",
    description: markdown(
      "Substitui os blocos atuais pelos blocos daquela programação. Responde 409 se a programação estiver ao vivo.",
      "",
      manageRule,
    ),
    params: runParams,
    responses: { 200: res.programDetailResponse },
  },
  controller.copyRun,
);

r.put(
  "/:id/notice",
  {
    summary: "Emitir aviso nas telas de retorno",
    description: manageRule,
    params: programIdParams,
    body: noticeBody,
    responses: { 200: res.programDetailResponse },
  },
  controller.sendNotice,
);

r.delete(
  "/:id/notice",
  {
    summary: "Remover aviso das telas de retorno",
    description: manageRule,
    params: programIdParams,
    responses: { 200: res.programDetailResponse },
  },
  controller.clearNotice,
);
