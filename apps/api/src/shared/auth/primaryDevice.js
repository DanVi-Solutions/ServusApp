import { AppError } from "../errors/AppError.js";
import { isAdmin } from "./roles.js";

const MOBILE_USER_AGENT = /Android|iPhone|iPad|iPod|Mobile/i;

export const PRIMARY_CLAIM_WINDOW_MS = 10 * 60 * 1000;

const COMPUTERS_DO_NOT_MANAGE_MESSAGE = "Computadores não gerenciam dispositivos. Use o Servus no celular.";

const NOT_PRIMARY_DEVICE_MESSAGE =
  "Meus dispositivos só pode ser usado no seu celular principal. Computadores não gerenciam dispositivos.";

export const isMobileUserAgent = (userAgent) => MOBILE_USER_AGENT.test(userAgent ?? "");

export const usesPrimaryDevice = (credential) => !isAdmin(credential);

const latestBy = (field) => (best, session) => (!best || session[field] > best[field] ? session : best);
const earliestBy = (field) => (best, session) => (!best || session[field] < best[field] ? session : best);

export function findPrimarySession(sessions) {
  const phones = sessions.filter((session) => isMobileUserAgent(session.userAgent));
  const chosen = phones.filter((session) => session.primaryAt).reduce(latestBy("primaryAt"), null);
  return chosen ?? phones.reduce(earliestBy("startedAt"), null);
}

export function notPrimaryDeviceError(primary) {
  return new AppError(NOT_PRIMARY_DEVICE_MESSAGE, 403, {
    code: "NOT_PRIMARY_DEVICE",
    primaryUserAgent: primary?.userAgent ?? null,
    primaryDeviceName: primary?.deviceName ?? null,
  });
}

export async function assertPrimaryDevice(auth, sessions) {
  const openSessions = await sessions.listOpen(auth.id);
  if (!usesPrimaryDevice(auth)) {
    const current = openSessions.find((session) => session.id === auth.sessionId);
    if (!current || !isMobileUserAgent(current.userAgent)) {
      throw AppError.unprocessable(COMPUTERS_DO_NOT_MANAGE_MESSAGE, { code: "NOT_A_PHONE" });
    }
    return { openSessions, primary: null };
  }

  const primary = findPrimarySession(openSessions);
  if (!primary || primary.id !== auth.sessionId) throw notPrimaryDeviceError(primary);
  return { openSessions, primary };
}
