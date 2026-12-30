import { ROLES, isAdmin, isAtLeast, isDeveloper } from "../../shared/auth/roles.js";
import { AppError } from "../../shared/errors/AppError.js";

export const isStrictAdmin = (actor) => actor?.role === ROLES.ADMINISTRATOR;

export const isGeneralManager = (actor) => actor?.role === ROLES.GENERAL_MANAGER;

export const canManageAnyDepartmentPolicy = (actor) => isGeneralManager(actor) || isStrictAdmin(actor);

export function assertCanViewSettings(actor) {
  if (!isAtLeast(actor?.role, ROLES.GENERAL_MANAGER)) {
    throw AppError.forbidden("Você não tem permissão para acessar as configurações de WhatsApp");
  }
}

export function assertCanEditDeveloperSettings(actor) {
  if (!isDeveloper(actor)) {
    throw AppError.forbidden("Apenas desenvolvedores podem alterar as travas técnicas e a tarifa estimada");
  }
}

export function assertCanEditAdminSettings(actor) {
  if (!isStrictAdmin(actor)) {
    throw AppError.forbidden(
      "Apenas administradores da igreja podem alterar o limite mensal e as preferências globais de WhatsApp",
    );
  }
}

export function assertCanEditDepartmentSettings(actor, departmentId) {
  if (isStrictAdmin(actor)) return;
  if (!isGeneralManager(actor)) {
    throw AppError.forbidden("Apenas líderes gerais e administradores podem configurar os avisos por ministério");
  }
  const allowedIds = Array.isArray(actor?.departmentIds) ? actor.departmentIds : [];
  if (!allowedIds.includes(departmentId)) {
    throw AppError.forbidden("Você só pode configurar os avisos de WhatsApp dos seus ministérios");
  }
}

export function assertCanViewReport(actor) {
  if (!isAdmin(actor)) {
    throw AppError.forbidden("Apenas administradores e desenvolvedores podem consultar os gastos de WhatsApp");
  }
}
