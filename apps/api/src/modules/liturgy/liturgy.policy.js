import { participatesIn } from "../../shared/auth/departmentAccess.js";
import { ROLES, isAtLeast } from "../../shared/auth/roles.js";
import { AppError } from "../../shared/errors/AppError.js";

export function canManageLiturgy(auth, liturgyDepartment) {
  if (!auth) return false;
  if (isAtLeast(auth.role, ROLES.GENERAL_MANAGER)) return true;
  if (!liturgyDepartment?.hasLiturgy) return false;
  return participatesIn(auth, liturgyDepartment.id);
}

export function canAuthorizeLiturgyViewers(auth) {
  if (!auth) return false;
  return isAtLeast(auth.role, ROLES.GENERAL_MANAGER);
}

export function canViewLiturgy(auth, liturgyDepartment) {
  if (!auth) return false;
  if (canManageLiturgy(auth, liturgyDepartment)) return true;
  return Boolean(auth.canViewLiturgy);
}

export function assertCanManageLiturgy(auth, liturgyDepartment) {
  if (!canManageLiturgy(auth, liturgyDepartment)) {
    throw AppError.forbidden(
      "Apenas líderes gerais, administradores, desenvolvedores ou membros do ministério de Produção podem alterar a liturgia",
    );
  }
}

export function assertCanViewLiturgy(auth, liturgyDepartment) {
  if (!canViewLiturgy(auth, liturgyDepartment)) {
    throw AppError.forbidden(
      "Você não tem autorização para visualizar a liturgia. Solicite acesso à liderança geral ou desenvolvedores.",
    );
  }
}

export function assertCanAuthorizeLiturgyViewers(auth) {
  if (!canAuthorizeLiturgyViewers(auth)) {
    throw AppError.forbidden(
      "Apenas desenvolvedores, administradores ou líderes gerais podem autorizar espectadores da liturgia",
    );
  }
}
