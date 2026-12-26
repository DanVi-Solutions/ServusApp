import { createDocumentedRouter } from "../../shared/docs/documentedRouter.js";
import { markdown } from "../../shared/docs/markdown.js";
import { checkInRateLimit, tooManyAttemptsResponse } from "../../shared/middlewares/rateLimit.js";
import { createSchedulesController } from "./schedules.controller.js";
import * as res from "./schedules.responses.js";
import {
  assignBody,
  autoAssignBody,
  publishBody,
  assignmentParams,
  checkInBody,
  createBody,
  createSubScheduleBody,
  idParams,
  listQuery,
  candidatesQuery,
  mineQuery,
  ownAssignmentParams,
  replacementBody,
  updateBody,
} from "./schedules.validation.js";

const controller = createSchedulesController();

const manageRule = markdown(
  "**Quem pode:** o administrador, ou scheduler manager ou acima que participe do ministério da escala.",
  "",
  "Só funciona para escalas dentro do período liberado (veja `GET /schedules/window`); fora dele responde 422.",
);

export const schedulesRouter = createDocumentedRouter({
  prefix: "/schedules",
  tag: "Schedules",
  tagDescription: markdown(
    "**Escalas**: cada culto/evento de um ministério, com as pessoas que vão servir nele.",
    "",
    "Uma escala nasce como **rascunho** (`published: false`), visível apenas para quem gerencia as escalas do " +
      "ministério. Ao publicar (`PATCH` com `published: true`), os membros do ministério passam a vê-la.",
    "",
    "Cada ministério só pode ter uma escala por dia e horário.",
    "",
    "Uma mesma pessoa não pode estar em duas escalas (de qualquer ministério) que comecem a menos de **1h40** uma da " +
      "outra. Quem avisou que não vai (`DECLINED`) não conta.",
    "",
    "## Formas de preencher uma escala",
    "- **Manual:** o gestor escala cada pessoa (`POST /schedules/{id}/credentials`).",
    "- **Distribuição automática:** o gestor seleciona várias escalas e a quantidade de pessoas de cada uma " +
      "(`POST /schedules/auto-assign`).",
    "- **Inscrição voluntária** (`selfSignup: true`): os próprios membros se inscrevem até completar " +
      "`volunteersNeeded` (`POST /schedules/{id}/sign-up`). Essas escalas não entram na distribuição automática.",
    "",
    "## Período liberado",
    "Escalas só podem ser criadas, editadas, excluídas ou ter pessoas alteradas dentro de uma janela:",
    "- **de agora** (o passado fica travado)",
    "- **até o 1º domingo do segundo mês seguinte ao ciclo**.",
    "",
    "Um novo ciclo começa quando faltam 14 dias para o mês acabar, liberando mais um mês. Exemplo: até 16/11 vale o " +
      "ciclo de outubro (libera até o 1º domingo de dezembro); a partir de 17/11 vale o de novembro (libera até o " +
      "1º domingo de janeiro).",
    "",
    "A cada novo ciclo, as escalas dos meses anteriores ao mês do ciclo são **apagadas automaticamente**, junto com " +
      "quem estava escalado nelas.",
  ),
});
const r = schedulesRouter;

r.get(
  "/",
  {
    summary: "Listar escalas",
    description: markdown(
      "Lista as escalas a partir de `from` (padrão: agora), em ordem cronológica. Filtre por ministério com " +
        "`departmentId`.",
      "",
      "**O que cada um vê:**",
      "- administrador: todas;",
      "- scheduler manager ou acima: rascunhos e publicadas dos ministérios dos quais participa;",
      "- demais: apenas as publicadas dos seus ministérios.",
    ),
    query: listQuery,
    responses: { 200: res.scheduleList },
  },
  controller.list,
);

r.get(
  "/window",
  {
    summary: "Período liberado para mexer nas escalas",
    description: markdown(
      "Informa de quando até quando as escalas podem ser criadas, editadas ou excluídas agora, e quando o próximo " +
        "mês será liberado. Use para travar as datas no calendário do front.",
      "",
      "**Quem pode:** qualquer pessoa com a conta ativa.",
    ),
    responses: { 200: res.window },
  },
  controller.window,
);

r.get(
  "/me",
  {
    summary: "Minhas escalas",
    description: markdown(
      "Lista as escalas **publicadas** em que a pessoa logada está e que terminam depois de `from` (padrão: o " +
        "início de hoje, para incluir as que já começaram e ainda aceitam confirmação e check-in). Cada item traz " +
        "o `id` da participação, a situação da presença (`confirmedAt`, `checkedInAt`) e a janela de check-in " +
        "(`checkIn`).",
      "",
      "**Quem pode:** qualquer pessoa com a conta ativa.",
    ),
    query: mineQuery,
    responses: { 200: res.myAssignments },
  },
  controller.listMine,
);

r.post(
  "/me/:assignmentId/confirmation",
  {
    summary: "Confirmar presença",
    description: markdown(
      "A pessoa escalada confirma que vai participar. Só depois da confirmação o check-in é liberado.",
      "",
      "Para indicar que **não** vai participar: com substituto, `POST /change-requests` (o pedido desfaz a " +
        "confirmação; se o substituto aceitar, a participação passa para ele já confirmada); sem substituto, " +
        "`POST /schedules/me/{assignmentId}/decline`. Confirmar depois de avisar que não vai desfaz o aviso.",
      "",
      "Se a escala começar sem a confirmação, os responsáveis pelas escalas, gerentes do ministério e líderes " +
        "gerais são avisados para verificar se a pessoa está no local.",
      "",
      "- Confirmar de novo não muda nada.",
      "- Uma substituição recusada é encerrada ao confirmar: a pessoa assume que vai.",
      "- Se o horário da escala mudar, a confirmação é desfeita e precisa ser feita de novo.",
      "",
      "**Quem pode:** a própria pessoa escalada, até o fim do último dia da escala (23:59), o mesmo prazo do " +
        "check-in. Confirmando depois do início, o check-in já fica disponível.",
    ),
    params: ownAssignmentParams,
    responses: {
      200: res.myAssignment,
      409: {
        description: "O prazo para confirmar terminou ou há um pedido de substituição aguardando resposta",
      },
    },
  },
  controller.confirmPresence,
);

r.post(
  "/me/:assignmentId/decline",
  {
    summary: "Avisar que não vou participar (sem substituto)",
    description: markdown(
      "A pessoa escalada avisa que não vai participar, sem indicar substituto. Ela **continua na escala** " +
        "(`changeStatus: DECLINED`) até um responsável pelas escalas do ministério colocar outra pessoa no " +
        "lugar (`POST /schedules/{id}/credentials/{credentialId}/replacement`). Os dois são avisados.",
      "",
      "Se mudar de ideia antes disso, a pessoa pode confirmar presença de novo ou indicar um substituto.",
      "",
      "Para indicar um substituto, use `POST /change-requests`: aí quem é avisado é o substituto.",
      "",
      "**Quem pode:** a própria pessoa escalada, até o início da escala e sem pedido de substituição aguardando " +
        "resposta.",
    ),
    params: ownAssignmentParams,
    responses: {
      204: null,
      409: {
        description: "A escala já começou ou há um pedido de substituição aguardando resposta",
      },
    },
  },
  controller.decline,
);

r.get(
  "/me/:assignmentId/substitutes",
  {
    summary: "Quem posso indicar como substituto",
    description: markdown(
      "Lista as pessoas do ministério da escala que podem ser indicadas em `POST /change-requests`, com a " +
        "disponibilidade de cada uma no horário. Só entram contas ativas (que já fizeram o primeiro acesso) e " +
        "quem ainda não está na escala; o líder geral não aparece.",
      "",
      "Quem tem `scheduleConflict` já está em outra escala a menos de 1h40 e **não pode** ser indicado. " +
        "A lista vem ordenada: disponíveis primeiro e quem tem conflito de horário por último.",
      "",
      "**Quem pode:** a própria pessoa escalada.",
    ),
    params: ownAssignmentParams,
    responses: {
      200: res.candidates,
      404: { description: "Participação não encontrada (ou não é sua)" },
    },
  },
  controller.substituteCandidates,
);

r.post(
  "/me/:assignmentId/check-in",
  {
    summary: "Fazer check-in",
    description: markdown(
      "Registra que a pessoa chegou para servir. Quando `requireCheckInQr` da escala é `true` (padrão), exige o " +
        "código lido pela câmera no QR Code oficial exibido na igreja.",
      "",
      "**Regras:**",
      "- a presença precisa ter sido confirmada antes (`POST /schedules/me/{assignmentId}/confirmation`);",
      "- abre 10 minutos antes do início e fecha às 23:59 do último dia da escala (veja `checkIn` em " +
        "`GET /schedules/me`);",
      "- se `requireCheckInQr` for `true`, exige o código atual do QR Code oficial (`qrCode`);",
      "- só uma vez por escala.",
      "",
      "Quando o check-in abre, quem ainda não fez recebe a notificação **Check-in liberado**.",
      "",
      "**Quem pode:** a própria pessoa escalada.",
    ),
    before: [checkInRateLimit],
    params: ownAssignmentParams,
    body: checkInBody,
    responses: {
      200: res.myAssignment,
      409: {
        description: "Presença não confirmada, check-in fora do horário ou já realizado",
      },
      422: { description: "QR Code de check-in inválido ou desatualizado" },
      429: tooManyAttemptsResponse,
    },
  },
  controller.checkIn,
);

r.get(
  "/candidates",
  {
    summary: "Disponibilidade para uma escala em montagem",
    description: markdown(
      "Lista os membros do ministério com a disponibilidade deles no dia e horário informados, antes mesmo de a " +
        "escala existir. Use ao montar uma escala nova para mostrar quem está indisponível.",
      "",
      "- `hasWeeklyAvailability`: marcou disponibilidade no dia da semana e período (manhã/tarde/noite);",
      "- `isUnavailable`: registrou uma ausência que cobre o horário;",
      "- `available`: as duas condições favoráveis;",
      "- `scheduleConflict`: outra escala da pessoa que começa a menos de 1h40 deste horário. Essa pessoa **não pode** " +
        "ser escalada. Ao editar uma escala, envie `scheduleId` para não contar as pessoas dela.",
      "",
      "Os disponíveis vêm primeiro e quem tem `scheduleConflict` vem por último. Quem está indisponível **pode** ser " +
        "escalado mesmo assim. O líder geral só " +
        "aparece na lista para ele mesmo e para administradores e desenvolvedores, respeitando a disponibilidade, " +
        "ausências e culto dele.",
      "",
      manageRule,
    ),
    query: candidatesQuery,
    responses: { 200: res.candidates },
  },
  controller.candidatesAt,
);

r.get(
  "/open",
  {
    summary: "Escalas abertas para inscrição",
    description: markdown(
      "Lista as escalas de **inscrição voluntária** publicadas e futuras dos ministérios da pessoa logada, com as " +
        "vagas restantes (`freeSlots`) e se ela já está inscrita (`signedUp`).",
      "",
      "**Quem pode:** qualquer pessoa com a conta ativa.",
    ),
    responses: { 200: res.openSchedules },
  },
  controller.listOpen,
);

r.get(
  "/:id",
  {
    summary: "Detalhar uma escala",
    description: markdown(
      "Retorna a escala com todas as pessoas escaladas e os pedidos de troca em andamento.",
      "",
      "**Quem pode:** quem gerencia as escalas do ministério; ou membros do ministério, se a escala estiver " +
        "publicada (rascunhos respondem 404 para eles).",
    ),
    params: idParams,
    responses: { 200: res.schedule },
  },
  controller.getById,
);

r.get(
  "/:id/available-credentials",
  {
    summary: "Sugerir pessoas para a escala",
    description: markdown(
      "Lista os membros do ministério que **ainda não estão** na escala, indicando se podem servir no horário dela:",
      "- `hasWeeklyAvailability`: marcou disponibilidade no dia da semana e período (manhã/tarde/noite) da escala;",
      "- `isUnavailable`: registrou uma ausência que cobre o horário;",
      "- `available`: as duas condições favoráveis;",
      "- `scheduleConflict`: outra escala da pessoa que começa a menos de 1h40 desta. Essa pessoa **não pode** ser escalada.",
      "",
      "Os disponíveis vêm primeiro e quem tem `scheduleConflict` vem por último. Contas desativadas ficam de fora.",
      "",
      manageRule,
    ),
    params: idParams,
    responses: { 200: res.candidates },
  },
  controller.availableCredentials,
);

r.post(
  "/",
  {
    summary: "Criar escala",
    description: markdown(
      "Cria uma escala avulsa, como rascunho e sem pessoas. Para gerar as escalas do mês a partir de um modelo, " +
        "use `POST /recurring-events/{id}/apply`.",
      "",
      "Para uma escala de inscrição voluntária, envie `selfSignup: true` e `volunteersNeeded`.",
      "",
      manageRule,
    ),
    body: createBody,
    responses: { 201: res.schedule },
  },
  controller.create,
);

r.post(
  "/:id/sub-schedules",
  {
    summary: "Criar subescala em um evento de vários dias",
    description: markdown(
      "Adiciona uma subescala em um dia dentro do período de um evento de vários dias (`isMultiDay: true`). " +
        "Os horários de término das subescalas do mesmo dia são ajustados automaticamente.",
      "",
      manageRule,
    ),
    params: idParams,
    body: createSubScheduleBody,
    responses: { 201: res.schedule },
  },
  controller.createSubSchedule,
);

r.post(
  "/publish",
  {
    summary: "Publicar escalas em lote",
    description: markdown(
      "Publica vários rascunhos de uma vez. Eventos de vários dias publicam também as subescalas.",
      "",
      "Cada pessoa escalada recebe **um único aviso**, com a lista das suas escalas, e quem pode se inscrever recebe " +
        "um só aviso com as vagas abertas. Uma escala que não pode ser publicada vem em `failed` e não impede as demais.",
      "",
      "**Quem pode:** o administrador, ou scheduler manager ou acima, em escalas dos ministérios dos quais participa.",
    ),
    body: publishBody,
    responses: { 200: res.publishResult },
  },
  controller.publishMany,
);

r.post(
  "/auto-assign",
  {
    summary: "Distribuição automática de pessoas nas escalas",
    description: markdown(
      "Preenche as escalas selecionadas com membros do ministério de cada uma, até a quantidade pedida em " +
        "`volunteers` (quem já está escalado conta). Envie `dryRun: true` para ver a proposta sem salvar.",
      "",
      "**Regras obrigatórias** — só entra quem:",
      "- participa do ministério da escala e tem a conta ativa (ou em recuperação);",
      "- marcou disponibilidade no dia da semana e período (manhã/tarde/noite) da escala;",
      "- não registrou ausência que cubra o horário;",
      "- não tem outra escala, de qualquer ministério, começando a menos de 1h40 do horário desta.",
      "",
      "Administradores e desenvolvedores nunca entram na distribuição. Por padrão só os voluntários entram. " +
        "`includeDepartmentManagers: true` inclui os gerentes do ministério e `includeSchedulerManagers: true` inclui " +
        "os responsáveis das escalas. `includeGeneralManager: true` só vale quando o líder geral executa e inclui " +
        "apenas ele próprio; outros líderes gerais nunca entram.",
      "",
      "**Critérios de preferência:**",
      "1. evitar escalar a pessoa no horário do culto de domingo que ela frequenta — se não houver alternativa, " +
        "vem marcado em `worshipConflict`;",
      "2. evitar a mesma pessoa mais de uma vez no mesmo dia (contando escalas que ela já tem) — ainda pode " +
        "acontecer se não houver alternativa, e vem marcado em `sameDayConflict`;",
      "3. distribuir a carga: quem tem menos escalas pela frente tem prioridade;",
      "4. empates são sorteados. A resposta traz o `seed` do sorteio: reenvie-o ao confirmar uma prévia para " +
        "salvar exatamente as mesmas pessoas, ou envie-o em `differentFromSeed` com `dryRun: true` para ver outra " +
        "combinação.",
      "",
      "As escalas com menos pessoas disponíveis são preenchidas primeiro. Vagas sem candidatos aparecem em `missing`.",
      "",
      "Não aceita escalas de inscrição voluntária, nem escalas fora do período liberado.",
      "",
      "**Quem pode:** o administrador, ou scheduler manager ou acima, em escalas dos ministérios dos quais participa.",
    ),
    body: autoAssignBody,
    responses: {
      200: {
        description: "Prévia (`dryRun: true`), nada foi salvo",
        schema: res.distribution,
      },
      201: { description: "Distribuição salva", schema: res.distribution },
      422: {
        description: "Escala de inscrição voluntária, fora do período liberado ou dados inválidos",
      },
    },
  },
  controller.autoAssign,
);

r.post(
  "/:id/sign-up",
  {
    summary: "Inscrever-me numa escala",
    description: markdown(
      "A pessoa logada entra numa escala de **inscrição voluntária**, se ainda houver vaga. Vagas são disputadas: " +
        "se duas pessoas se inscreverem ao mesmo tempo na última vaga, só uma consegue.",
      "",
      "Quem se inscreve já fica com a **presença confirmada**: o próximo passo é o check-in no dia.",
      "",
      "**Quem pode:** membros do ministério da escala, com a conta ativa, enquanto a escala estiver publicada e " +
        "não tiver começado.",
    ),
    params: idParams,
    responses: {
      201: res.schedule,
      409: {
        description:
          "Escala completa, não aceita inscrições, já começou, você já está nela ou tem outra escala a menos de 1h40",
      },
    },
  },
  controller.signUp,
);

r.post(
  "/:id/credentials",
  {
    summary: "Escalar uma pessoa",
    description: markdown(
      "Adiciona a pessoa à escala. Ela precisa participar do ministério da escala e não pode estar com a conta " +
        "desativada.",
      "",
      "Se a pessoa não marcou disponibilidade nesse período, registrou ausência ou a escala coincide com o culto " +
        "dela, a escalação acontece mesmo assim e a resposta traz `warnings` para o front avisar o gestor.",
      "",
      "O líder geral só entra numa escala quando **ele mesmo** se coloca ou quando um administrador ou desenvolvedor " +
        "o escala. Os demais gestores não podem escalá-lo, e ninguém pode indicá-lo como substituto.",
      "",
      manageRule,
    ),
    params: idParams,
    body: assignBody,
    responses: {
      201: res.assigned,
      409: {
        description: "A pessoa já está nesta escala ou tem outra escala a menos de 1h40",
      },
      422: {
        description: "A pessoa não participa do ministério ou está com a conta desativada",
      },
    },
  },
  controller.assign,
);

r.post(
  "/:id/credentials/:credentialId/replacement",
  {
    summary: "Substituir quem avisou que não vai",
    description: markdown(
      "Coloca outra pessoa no lugar de quem avisou que não vai participar (`changeStatus: DECLINED`) ou pediu troca " +
        "indicando alguém (`REQUESTED`). A substituição manual pode ser por qualquer membro do ministério, não só " +
        "pela pessoa indicada; nesse caso o pedido de troca é encerrado e a pessoa indicada é avisada. Quem saiu é " +
        "avisado; quem entra recebe o aviso de escala (se publicada) e precisa confirmar presença.",
      "",
      "**Quem pode:** o administrador, ou quem é responsável das escalas ou acima e participa do ministério.",
    ),
    params: assignmentParams,
    body: replacementBody,
    responses: {
      200: res.schedule,
      409: {
        description:
          "A pessoa não avisou que não vai nem pediu troca, a escala já começou, o substituto já está nela ou tem " +
          "outra escala a menos de 1h40",
      },
      422: {
        description: "O substituto não participa do ministério ou está com a conta desativada",
      },
    },
  },
  controller.replaceDeclined,
);

r.patch(
  "/:id",
  {
    summary: "Editar ou publicar uma escala",
    description: markdown(
      "Altera nome, descrição, data/hora ou publicação. Envie apenas os campos que quer mudar. O ministério da " +
        "escala não pode ser trocado. Escalas geradas pela Agenda Anual (`agendaEventId`) não permitem trocar a data " +
        "por aqui (apenas o horário na mesma data; a data só pode ser alterada na aba Agenda).",
      "",
      "Ao mudar o horário, quem ficar a menos de 1h40 de outra escala sua sai desta escala e é avisado " +
        "(`removedAssignees`). A reescala é manual: escolha outra pessoa depois, se precisar.",
      "",
      manageRule,
    ),
    params: idParams,
    body: updateBody,
    responses: { 200: res.updatedSchedule },
  },
  controller.update,
);

r.delete(
  "/:id",
  {
    summary: "Excluir uma escala",
    description: markdown(
      "Remove a escala e todas as participações (inclusive pedidos de troca).",
      "",
      manageRule,
      "",
      "Escalas geradas pela Agenda Anual (`agendaEventId`) só podem ser apagadas pelo líder geral ou acima.",
      "Escalas fora do período editável (inclusive as que já passaram) só podem ser apagadas pelo gerente de " +
        "ministério ou acima.",
    ),
    params: idParams,
    responses: { 204: null },
  },
  controller.delete,
);

r.delete(
  "/:id/sign-up",
  {
    summary: "Cancelar minha inscrição numa escala",
    description: markdown(
      "Sai de uma escala de inscrição voluntária, liberando a vaga. Para escalas definidas pelos gestores, use a " +
        "troca de escala (`POST /change-requests`).",
      "",
      "**Quem pode:** a própria pessoa, antes de a escala começar.",
    ),
    params: idParams,
    responses: {
      204: null,
      409: {
        description: "A escala não é de inscrição voluntária ou já começou",
      },
    },
  },
  controller.withdraw,
);

r.delete(
  "/:id/credentials/:credentialId",
  {
    summary: "Tirar uma pessoa da escala",
    description: markdown(
      "Remove a participação da pessoa, inclusive um pedido de troca em andamento.",
      "",
      manageRule,
    ),
    params: assignmentParams,
    responses: { 204: null },
  },
  controller.unassign,
);
