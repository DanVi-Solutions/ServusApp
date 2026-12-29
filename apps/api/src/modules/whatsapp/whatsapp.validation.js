import { z } from "zod";
import { WHATSAPP_EVENT_KEYS } from "./whatsapp.catalog.js";

const eventKeySchema = z.enum(WHATSAPP_EVENT_KEYS);
const yearMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use o formato AAAA-MM (ex.: 2026-12)");

export const settingsQuery = z.object({
  departmentId: z.uuid("ID de ministério inválido").optional(),
});

export const departmentParams = z.object({
  departmentId: z.uuid("ID de ministério inválido"),
});

export const updateDeveloperSettingsBody = z.object({
  developerMasterEnabled: z.boolean(),
  developerDisabledEvents: z
    .array(eventKeySchema)
    .max(WHATSAPP_EVENT_KEYS.length)
    .transform((items) => [...new Set(items)]),
  unitCostCents: z.number().int().min(0, "Informe um valor igual ou maior que zero").max(10000),
});

export const updateAdminSettingsBody = z.object({
  adminMasterEnabled: z.boolean(),
  adminDisabledEvents: z
    .array(eventKeySchema)
    .max(WHATSAPP_EVENT_KEYS.length)
    .transform((items) => [...new Set(items)]),
  monthlyBudgetCents: z
    .number()
    .int("Informe o valor em centavos inteiros")
    .min(0, "O limite mensal não pode ser negativo")
    .nullable(),
  applyToAllDepartments: z.boolean().optional().default(false),
  syncMasterToAll: z.boolean().optional().default(false),
  syncedEvents: z
    .array(eventKeySchema)
    .max(WHATSAPP_EVENT_KEYS.length)
    .optional()
    .default([])
    .transform((items) => [...new Set(items)]),
});

export const updateDepartmentSettingsBody = z.object({
  enabled: z.boolean(),
  disabledEvents: z
    .array(eventKeySchema)
    .max(WHATSAPP_EVENT_KEYS.length)
    .transform((items) => [...new Set(items)]),
});

export const reportQuery = z.object({
  yearMonth: yearMonthSchema.optional(),
  historyMonths: z.coerce
    .number()
    .int()
    .refine((value) => value === 3 || value === 6 || value === 12, "Use 3, 6 ou 12 meses")
    .default(6),
});

export const webhookVerifyQuery = z.object({
  "hub.mode": z.string().optional(),
  "hub.verify_token": z.string().optional(),
  "hub.challenge": z.string().optional(),
});
