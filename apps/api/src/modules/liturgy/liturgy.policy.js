import { participatesIn } from "../../shared/auth/departmentAccess.js";
import { ROLES, isAtLeast } from "../../shared/auth/roles.js";
import { AppError } from "../../shared/errors/AppError.js";

export function canManageLiturgy(auth, liturgyDepartment) {
  if (!auth) return false;
  if (isAtLeast(auth.role, ROLES.GENERAL_MANAGER)) return true;
  if (!liturgyDepartment?.hasLiturgy) return false;
  return participatesIn(auth, liturgyDepartment.id);
}

export function assertCanManageLiturgy(auth, liturgyDepartment) {
  if (!canManageLiturgy(auth, liturgyDepartment)) {
    throw AppError.forbidden(
      "Apenas líderes gerais, administradores, desenvolvedores ou membros do ministério de Produção podem alterar a liturgia",
    );
  }
}
