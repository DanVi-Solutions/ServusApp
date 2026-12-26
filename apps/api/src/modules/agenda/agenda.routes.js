import { createDocumentedRouter } from "../../shared/docs/documentedRouter.js";
import { markdown } from "../../shared/docs/markdown.js";
import { publicReadRateLimit, tooManyAttemptsResponse } from "../../shared/middlewares/rateLimit.js";
import { createAgendaController } from "./agenda.controller.js";
import * as res from "./agenda.responses.js";
import {
  createBody,
  idParams,
  listQuery,
  publishBody,
  resolveScheduleConflictsBody,
  updateBody,
} from "./agenda.validation.js";

const controller = createAgendaController();

const editRule = markdown(
  "**Quem pode:** líderes gerais (a agenda é compartilhada entre eles), administradores e desenvolvedores.",
  "Líderes gerais só incluem ou retiram os ministérios que gerenciam.",
);

export const agendaRouter = createDocumentedRouter({
  prefix: "/agenda",
  tag: "Agenda",
  tagDescription: markdown(
    "**Agenda Anual**: os eventos do ano, com os ministérios que vão servir em cada um.",
    "",
    "O ciclo é anual: de 1º de janeiro até o primeiro domingo de janeiro do ano seguinte. O próximo ano é liberado " +
      "a partir de 17 de novembro, e os eventos de ciclos anteriores são apagados automaticamente.",
    "",
    "Todo evento nasce como **rascunho**, visível só para quem edita a agenda. Depois de publicado, ele aparece " +
      "para todos e, quando a data entra no período das escalas, cada ministério indicado recebe uma escala por " +
      "horário, marcada uma hora antes do horário do evento, em rascunho e sem ninguém escalado. O nome e o horário " +
      "da escala podem ser ajustados sem alterar o evento. Remarcar ou cancelar " +
      "o evento tira as pessoas das escalas e as avisa.",
  ),
});
const r = agendaRouter;

r.get(
  "/public",
  {
    summary: "Agenda pública",
    description: markdown(
      "Eventos **publicados** dos ciclos visíveis, para a página pública da Agenda Anual. Não traz rascunhos, " +
        "ministérios nem quem criou o evento.",
      "",
      "**Quem pode:** qualquer pessoa, sem login.",
    ),
    auth: false,
    before: [publicReadRateLimit],
    responses: { 200: res.publicAgenda, 429: tooManyAttemptsResponse },
  },
  controller.publicAgenda,
);

r.get(
  "/window",
  {
    summary: "Ciclos da agenda",
    description: markdown(
      "Ciclos visíveis, limite para marcar eventos e se a pessoa pode editar.",
      "",
      "**Quem pode:** qualquer pessoa com a conta ativa.",
    ),
    responses: { 200: res.window },
  },
  controller.window,
);

r.get(
  "/",
  {
    summary: "Listar eventos da agenda",
    description: markdown(
      "Sem `year`, devolve todos os eventos dos ciclos visíveis, em ordem de data. Rascunhos só aparecem para quem edita a agenda.",
      "",
      "**Quem pode:** qualquer pessoa com a conta ativa.",
    ),
    query: listQuery,
    responses: { 200: res.agendaEventList },
  },
  controller.list,
);

r.get(
  "/live-programs",
  {
    summary: "Listar programações avulsas ao vivo",
    description: "Programações criadas fora da agenda que estão atualmente ao vivo no controle da liturgia.",
    responses: { 200: res.liveStandaloneProgramList },
  },
  controller.listLiveStandalonePrograms,
);

r.get(
  "/schedule-conflicts",
  {
    summary: "Listar conflitos entre agenda e escalas",
    description: markdown(
      "Conflitos pendentes entre escalas geradas pela Agenda Anual e escalas criadas fora dela no mesmo ministério e horário.",
      "",
      "**Quem pode:** responsáveis pelas escalas, líderes e administradores.",
    ),
    responses: { 200: res.agendaScheduleConflictList },
  },
  controller.listScheduleConflicts,
);

r.post(
  "/schedule-conflicts/resolve",
  {
    summary: "Resolver conflitos entre agenda e escalas",
    description: markdown(
      "Resolve um ou mais conflitos em lote escolhendo `MERGE` (transfere todos os dados da escala manual para a escala da agenda sem notificar os membros) ou `KEEP_BOTH` (mantém as duas escalas).",
      "",
      "Conflitos cujas escalas já não se sobrepõem são ignorados. `MERGE` é recusado com 409, sem aplicar nada do lote, se uma subescala ficar fora do período da escala da agenda.",
      "",
      "Depois da união, quem já tem outra escala no mesmo horário sai da escala unida, recebe um aviso se ela estiver publicada e aparece em `droppedAssignees`.",
      "",
      "**Quem pode:** responsáveis pelas escalas do ministério, líderes e administradores.",
    ),
    body: resolveScheduleConflictsBody,
    responses: { 200: res.resolveScheduleConflictsResult },
  },
  controller.resolveScheduleConflicts,
);

r.get(
  "/:id",
  {
    summary: "Detalhar evento da agenda",
    description: "**Quem pode:** qualquer pessoa com a conta ativa.",
    params: idParams,
    responses: { 200: res.agendaEventDetail },
  },
  controller.getById,
);

r.post(
  "/",
  {
    summary: "Marcar evento na agenda",
    description: markdown(
      "A data não pode estar no passado nem depois do limite da agenda (veja `GET /agenda/window`).",
      "",
      editRule,
    ),
    body: createBody,
    responses: { 201: res.agendaEvent },
  },
  controller.create,
);

r.post(
  "/publish",
  {
    summary: "Publicar eventos da agenda em lote",
    description: markdown(
      "Publica vários eventos de uma vez e cria as escalas dos que já estão no período liberado.",
      "",
      "Cada responsável recebe **um único aviso**, com o total de escalas adicionadas nos seus ministérios e os " +
        "conflitos encontrados. Um evento que não pode ser publicado vem em `failed` e não impede os demais.",
      "",
      editRule,
    ),
    body: publishBody,
    responses: { 200: res.publishResult },
  },
  controller.publishMany,
);

r.patch(
  "/:id",
  {
    summary: "Editar evento da agenda",
    description: markdown(
      "Trocar nome, descrição ou local não altera as escalas já criadas.",
      "",
      "Ao **remarcar**, as pessoas escaladas saem das escalas do evento e são avisadas. Se a nova data estiver no " +
        "período das escalas, as escalas mudam de data e voltam para rascunho; se não, são apagadas e recriadas quando " +
        "a data entrar no período.",
      "",
      "Ao **retirar um ministério** ou **um horário**, as escalas correspondentes são apagadas e quem estava " +
        "escalado é avisado.",
      "",
      "Eventos que já aconteceram não podem ser alterados (409).",
      "",
      editRule,
    ),
    params: idParams,
    body: updateBody,
    responses: { 200: res.agendaEvent },
  },
  controller.update,
);

r.delete(
  "/:id",
  {
    summary: "Cancelar evento da agenda",
    description: markdown(
      "Apaga o evento e as escalas geradas por ele. Quem estava escalado em escalas futuras é avisado.",
      "",
      "Eventos que já aconteceram também podem ser apagados; nesse caso ninguém é avisado.",
      "",
      editRule,
    ),
    params: idParams,
    responses: { 204: null },
  },
  controller.delete,
);
