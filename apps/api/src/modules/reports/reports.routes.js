import { createDocumentedRouter } from "../../shared/docs/documentedRouter.js";
import { markdown } from "../../shared/docs/markdown.js";
import { createReportsController } from "./reports.controller.js";
import * as res from "./reports.responses.js";
import { overviewQuery } from "./reports.validation.js";

const controller = createReportsController();

export const reportsRouter = createDocumentedRouter({
  prefix: "/reports",
  tag: "Reports",
  tagDescription: markdown(
    "**Relatórios operacionais para liderança** (responsável pelas escalas, gerente do ministério, líder geral e administradores).",
    "",
    "Consolida comparecimento real (check-in), confirmação explícita, cobertura das escalas, gargalos de disponibilidade, " +
      "equilíbrio de carga da equipe, demandas e série histórica mensal (com snapshots preservados antes da limpeza de ciclos). " +
      "A conta `DEVELOPER` consulta apenas `/whatsapp/report` e recebe `403` neste módulo.",
  ),
});

reportsRouter.get(
  "/",
  {
    summary: "Obter relatório consolidado da liderança",
    description: markdown(
      "Retorna os indicadores consolidados dos ministérios gerenciados pelo usuário autenticado. " +
        "Voluntários e contas `DEVELOPER` não possuem acesso a este endpoint (`403`).",
    ),
    query: overviewQuery,
    responses: { 200: res.overviewResponse },
  },
  controller.overview,
);
