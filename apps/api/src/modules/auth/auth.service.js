import { auditLog } from "../../shared/audit/auditLog.js";
import { hashCredentialNumber } from "../../shared/auth/credentialNumberHash.js";
import {
  LOGIN_DEVICE_LIMIT_MESSAGE,
  deviceLimitError,
  deviceLimitFor,
} from "../../shared/auth/deviceLimit.js";
import { isDeveloper } from "../../shared/auth/roles.js";
import { buildSession, ensureNotInactive, toStoredRefreshToken } from "../../shared/auth/session.js";
import { generateRefreshToken, hashToken } from "../../shared/auth/tokens.js";
import { AppError } from "../../shared/errors/AppError.js";
import { createMaintenanceError, systemService } from "../system/system.service.js";
import { authRepository } from "./auth.repository.js";

const REFRESH_REUSE_GRACE_MS = 10 * 1000;

export function createAuthService({
  repository = authRepository,
  system = systemService,
  now = () => new Date(),
  audit = auditLog,
} = {}) {
  return {
    async login({ credentialNumber }, { userAgent }) {
      const found = await repository.findCredentialByNumber(
        credentialNumber,
        hashCredentialNumber(credentialNumber),
      );
      if (!found) {
        audit.record("auth.login.failed", { reason: "invalid_code" });
        throw AppError.unauthorized("Código de credencial inválido");
      }

      const { credentialNumberExpiresAt, ...credential } = found;
      if (credential.status === "INACTIVE") {
        audit.record("auth.login.failed", { reason: "inactive", credentialId: credential.id });
      }
      ensureNotInactive(credential);
      const isTemporary = credential.status === "PENDING" || credential.status === "RECOVERING";
      if (isTemporary && credentialNumberExpiresAt && new Date(credentialNumberExpiresAt) <= now()) {
        audit.record("auth.login.failed", { reason: "expired_temporary_code", credentialId: credential.id });
        throw AppError.unauthorized("Este código temporário expirou. Peça um novo código à liderança.");
      }
      if (!isDeveloper(credential) && (await system.isMaintenanceMode())) {
        audit.record("auth.login.failed", { reason: "maintenance", credentialId: credential.id });
        throw createMaintenanceError();
      }

      const refresh = generateRefreshToken();
      const sessionId = await repository.openSession(
        credential.id,
        { ...toStoredRefreshToken(refresh), userAgent },
        { maxDevices: deviceLimitFor(credential) },
      );
      if (!sessionId) {
        audit.record("auth.login.failed", { reason: "device_limit", credentialId: credential.id });
        throw deviceLimitError(LOGIN_DEVICE_LIMIT_MESSAGE);
      }
      return buildSession(credential, refresh, sessionId);
    },

    async refresh({ refreshToken }) {
      const currentTime = now();
      const tokenHash = hashToken(refreshToken);
      const stored = await repository.findRefreshToken(tokenHash);
      if (!stored) {
        if (await system.isMaintenanceMode()) throw createMaintenanceError();
        const reused = await repository.findSessionByPreviousRefreshToken?.(tokenHash);
        if (reused) {
          const elapsedMs = reused.rotatedAt
            ? currentTime.getTime() - new Date(reused.rotatedAt).getTime()
            : Infinity;
          if (elapsedMs > REFRESH_REUSE_GRACE_MS) {
            await repository.deleteSessionById?.(reused.id);
            audit.record("auth.refresh.reuse_detected", {
              sessionId: reused.id,
              credentialId: reused.credentialId,
              revoked: true,
            });
            console.warn("Sessão revogada por reutilização de refresh token", {
              sessionId: reused.id,
              credentialId: reused.credentialId,
            });
          } else {
            audit.record("auth.refresh.reuse_detected", {
              sessionId: reused.id,
              credentialId: reused.credentialId,
              revoked: false,
            });
          }
        }
        throw AppError.unauthorized("Sessão inválida");
      }

      if (stored.expiresAt < currentTime) {
        await repository.deleteRefreshToken(stored.tokenHash);
        throw AppError.unauthorized("Sessão expirada");
      }

      ensureNotInactive(stored.credential);
      if (!isDeveloper(stored.credential) && (await system.isMaintenanceMode())) {
        throw createMaintenanceError();
      }

      const refresh = generateRefreshToken();
      const rotated = await repository.rotateRefreshToken(stored.id, stored.tokenHash, {
        ...toStoredRefreshToken(refresh),
        rotatedAt: currentTime,
      });
      if (!rotated) throw AppError.unauthorized("Sessão inválida");

      return buildSession(stored.credential, refresh, stored.id);
    },

    async logout({ refreshToken }) {
      await repository.deleteRefreshToken(hashToken(refreshToken));
    },
  };
}

export const authService = createAuthService();
