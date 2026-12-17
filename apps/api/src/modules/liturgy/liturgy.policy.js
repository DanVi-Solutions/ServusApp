import { participatesIn } from "../../shared/auth/departmentAccess.js";
import { ROLES, isAdmin, isAtLeast } from "../../shared/auth/roles.js";
import { AppError } from "../../shared/errors/AppError.js";

const SCREEN_MANAGER_ROLES = new Set([
  ROLES.GENERAL_MANAGER,
  ROLES.DEPARTMENT_MANAGER,
]);

export const liturgyDepartmentOf = (accessDepartments = []) =>
  accessDepartments.find((department) => department.hasLiturgy) ?? null;

export function canManageLiturgy(auth, liturgyDepartment) {
  if (!auth) return false;
  if (isAtLeast(auth.role, ROLES.GENERAL_MANAGER)) return true;
  if (!liturgyDepartment?.hasLiturgy) return false;
  return participatesIn(auth, liturgyDepartment.id);
}

export function canViewProgram(auth, liturgyDepartment, program) {
  if (!auth) return false;
  if (canManageLiturgy(auth, liturgyDepartment)) return true;
  return Boolean(
    program?.viewers?.some((viewer) => viewer.credentialId === auth.id),
  );
}

export function canViewReturnScreens(auth, accessDepartments = []) {
  if (!auth) return false;
  if (isAdmin(auth)) return true;
  return accessDepartments.some(
    (department) =>
      (department.hasLiturgy || department.hasReturnScreens) &&
      participatesIn(auth, department.id),
  );
}

export function canManageReturnScreens(auth, accessDepartments = []) {
  if (!auth) return false;
  if (isAdmin(auth)) return true;
  if (!SCREEN_MANAGER_ROLES.has(auth.role)) return false;
  const liturgyDepartment = liturgyDepartmentOf(accessDepartments);
  return (
    Boolean(liturgyDepartment) && participatesIn(auth, liturgyDepartment.id)
  );
}

export function assertCanManageLiturgy(auth, liturgyDepartment) {
  if (!canManageLiturgy(auth, liturgyDepartment)) {
    throw AppError.forbidden(
      "Apenas líderes gerais, administradores, desenvolvedores ou membros do ministério responsável podem alterar a programação",
    );
  }
}

export function assertCanViewProgram(auth, liturgyDepartment, program) {
  if (!canViewProgram(auth, liturgyDepartment, program)) {
    throw AppError.forbidden(
      "Você não tem autorização para acompanhar esta programação. Peça acesso a quem organiza a programação.",
    );
  }
}

export function assertCanListReturnScreens(auth, accessDepartments) {
  if (canViewReturnScreens(auth, accessDepartments)) return;
  if (canManageLiturgy(auth, liturgyDepartmentOf(accessDepartments))) return;
  throw AppError.forbidden("Você não tem acesso às telas de retorno");
}

export function assertCanManageReturnScreens(auth, accessDepartments) {
  if (!canManageReturnScreens(auth, accessDepartments)) {
    throw AppError.forbidden(
      "Apenas o gerente e o líder geral do ministério responsável pela programação podem gerenciar as telas de retorno",
    );
  }
}
