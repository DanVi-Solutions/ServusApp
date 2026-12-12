import { z } from "zod";
import { uuidParam } from "../../shared/http/schemas.js";

export const PERIOD_OPTIONS = [
  "cycle",
  "current_month",
  "last_30_days",
  "last_90_days",
  "last_6_months",
];

export const overviewQuery = z.object({
  departmentId: uuidParam("ID do ministério").optional(),
  period: z
    .enum(
      PERIOD_OPTIONS,
      "Use cycle, current_month, last_30_days, last_90_days ou last_6_months",
    )
    .default("cycle")
    .meta({ description: "Janela de análise do relatório." }),
  historyMonths: z.coerce
    .number()
    .int()
    .refine((value) => [3, 6, 12].includes(value), "Use 3, 6 ou 12 meses")
    .default(6)
    .meta({
      description: "Quantidade de meses na série histórica (3, 6 ou 12).",
    }),
});
