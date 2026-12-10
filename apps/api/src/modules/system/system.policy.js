import { ROLES, isAdmin, isAtLeast, isDeveloper } from "../../shared/auth/roles.js";
import { AppError } from "../../shared/errors/AppError.js";

export function assertIsDeveloper(actor) {
  if (!isDeveloper(actor)) {
    throw AppError.forbidden("Apenas desenvolvedores podem acessar as configurações do sistema");
  }
}

export function assertCanViewCheckInQr(actor) {
  if (!isAtLeast(actor?.role, ROLES.GENERAL_MANAGER)) {
    throw AppError.forbidden(
      "Apenas líderes gerais, administradores e desenvolvedores podem visualizar o QR Code de check-in",
    );
  }
}

export function assertIsAdmin(actor) {
  if (!isAdmin(actor)) {
    throw AppError.forbidden("Apenas administradores e desenvolvedores podem redefinir o QR Code de check-in");
  }
}
