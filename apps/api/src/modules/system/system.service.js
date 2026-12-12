import { auditLog } from "../../shared/audit/auditLog.js";
import { AppError } from "../../shared/errors/AppError.js";
import { sessionsRepository } from "../sessions/sessions.repository.js";
import { matchesCheckInQrCode } from "./check-in-qr.js";
import { assertCanViewCheckInQr, assertIsAdmin, assertIsDeveloper } from "./system.policy.js";
import { systemRepository } from "./system.repository.js";

export const MAINTENANCE_ERROR_MESSAGE =
  "O sistema está em modo de manutenção no momento. Tente novamente mais tarde.";

export const createMaintenanceError = () =>
  AppError.serviceUnavailable(MAINTENANCE_ERROR_MESSAGE, { code: "MAINTENANCE_MODE" });

export function createSystemService({
  repository = systemRepository,
  sessions = sessionsRepository,
  audit = auditLog,
} = {}) {
  return {
    async getStatus() {
      const config = await repository.getConfig();
      return { maintenanceMode: Boolean(config?.maintenanceMode) };
    },

    async isMaintenanceMode() {
      const config = await repository.getConfig();
      return Boolean(config?.maintenanceMode);
    },

    async getConfig(auth) {
      assertIsDeveloper(auth);
      return repository.getConfig();
    },

    async updateConfig(auth, { maintenanceMode }) {
      assertIsDeveloper(auth);
      const updated = await repository.setMaintenanceMode(maintenanceMode);
      audit.record("system.maintenance.updated", { actorId: auth.id, maintenanceMode });
      return updated;
    },

    async endAllSessions(auth) {
      assertIsDeveloper(auth);
      const ended = await sessions.endEveryoneExcept(auth.sessionId);
      audit.record("system.sessions.ended_all", { actorId: auth.id, ended });
      return { ended };
    },

    async getCheckInQr(auth) {
      assertCanViewCheckInQr(auth);
      const { code, updatedAt } = await repository.ensureCheckInQrCode();
      return { code, updatedAt };
    },

    async rotateCheckInQr(auth) {
      assertIsAdmin(auth);
      const rotated = await repository.rotateCheckInQrCode();
      audit.record("system.check_in_qr.rotated", { actorId: auth.id });
      return rotated;
    },

    async verifyCheckInQr(submittedCode) {
      const { hash } = await repository.ensureCheckInQrCode();
      return matchesCheckInQrCode(submittedCode, hash);
    },
  };
}

export const systemService = createSystemService();
