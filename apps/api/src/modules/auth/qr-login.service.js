import { randomBytes } from "node:crypto";
import { auditLog } from "../../shared/audit/auditLog.js";
import {
  CONNECT_DEVICE_LIMIT_MESSAGE,
  LOGIN_DEVICE_LIMIT_MESSAGE,
  deviceLimitError,
  deviceLimitFor,
} from "../../shared/auth/deviceLimit.js";
import { assertPrimaryDevice } from "../../shared/auth/primaryDevice.js";
import { isDeveloper } from "../../shared/auth/roles.js";
import { buildSession, ensureNotInactive, toStoredRefreshToken } from "../../shared/auth/session.js";
import { generateRefreshToken, hashToken } from "../../shared/auth/tokens.js";
import { AppError } from "../../shared/errors/AppError.js";
import { sessionsRepository } from "../sessions/sessions.repository.js";
import { createMaintenanceError, systemService } from "../system/system.service.js";
import { qrLoginRepository } from "./qr-login.repository.js";

export const QR_LOGIN_PREFIX = "SERVUS:LOGIN:";
export const QR_LOGIN_TTL_MS = 2 * 60 * 1000;

export const QR_LOGIN_STATUS = Object.freeze({
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  EXPIRED: "EXPIRED",
});

const INVALID_QR_MESSAGE = "Este QR Code de login é inválido ou expirou. Gere outro no computador.";

const randomSecret = (bytes) => randomBytes(bytes).toString("base64url");

export function createQrLoginService({
  repository = qrLoginRepository,
  sessions = sessionsRepository,
  system = systemService,
  now = () => new Date(),
  audit = auditLog,
} = {}) {
  async function findPendingRequest(qrCode) {
    const value = String(qrCode ?? "").trim();
    if (!value.startsWith(QR_LOGIN_PREFIX)) throw AppError.notFound(INVALID_QR_MESSAGE);

    const request = await repository.findByCodeHash(hashToken(value.slice(QR_LOGIN_PREFIX.length)));
    if (!request || request.credentialId || request.expiresAt <= now()) {
      throw AppError.notFound(INVALID_QR_MESSAGE);
    }
    return request;
  }

  async function openSessionFor(credential, userAgent) {
    ensureNotInactive(credential);
    if (!isDeveloper(credential) && (await system.isMaintenanceMode())) throw createMaintenanceError();

    const refresh = generateRefreshToken();
    const sessionId = await sessions.open(
      credential.id,
      { ...toStoredRefreshToken(refresh), userAgent },
      { maxDevices: deviceLimitFor(credential) },
    );
    if (!sessionId) throw deviceLimitError(LOGIN_DEVICE_LIMIT_MESSAGE);
    return buildSession(credential, refresh, sessionId);
  }

  return {
    async start({ userAgent }) {
      const code = randomSecret(24);
      const pollToken = randomSecret(32);
      const currentTime = now();
      const expiresAt = new Date(currentTime.getTime() + QR_LOGIN_TTL_MS);

      await repository.create(
        { codeHash: hashToken(code), pollTokenHash: hashToken(pollToken), userAgent, expiresAt },
        currentTime,
      );
      return { qrCode: `${QR_LOGIN_PREFIX}${code}`, pollToken, expiresAt };
    },

    async preview(auth, { qrCode }) {
      await assertPrimaryDevice(auth, sessions);
      const { userAgent, expiresAt } = await findPendingRequest(qrCode);
      return { userAgent, expiresAt };
    },

    async approve(auth, { qrCode }) {
      const { openSessions } = await assertPrimaryDevice(auth, sessions);
      const request = await findPendingRequest(qrCode);
      const maxDevices = deviceLimitFor(auth);
      if (maxDevices !== null && openSessions.length >= maxDevices) {
        throw deviceLimitError(CONNECT_DEVICE_LIMIT_MESSAGE);
      }
      if (!(await repository.approve(request.id, auth.id, now()))) throw AppError.notFound(INVALID_QR_MESSAGE);
      audit.record("auth.qr_login.approved", { credentialId: auth.id, requestId: request.id });
    },

    async status({ pollToken }) {
      const request = await repository.findByPollTokenHash(hashToken(pollToken));
      if (!request || request.expiresAt <= now()) return { status: QR_LOGIN_STATUS.EXPIRED };
      if (!request.credential) return { status: QR_LOGIN_STATUS.PENDING, expiresAt: request.expiresAt };
      if (!(await repository.consume(request.id))) return { status: QR_LOGIN_STATUS.EXPIRED };

      const session = await openSessionFor(request.credential, request.userAgent);
      audit.record("auth.qr_login.completed", { credentialId: request.credential.id, requestId: request.id });
      return { status: QR_LOGIN_STATUS.APPROVED, session };
    },
  };
}

export const qrLoginService = createQrLoginService();
