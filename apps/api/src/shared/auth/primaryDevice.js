import { AppError } from "../errors/AppError.js";

const MOBILE_USER_AGENT = /Android|iPhone|iPad|iPod|Mobile/i;

export const PRIMARY_CLAIM_WINDOW_MS = 10 * 60 * 1000;

const NOT_PRIMARY_DEVICE_MESSAGE =
  "Meus dispositivos só pode ser usado no seu celular principal. Computadores não gerenciam dispositivos.";

export const isMobileUserAgent = (userAgent) => MOBILE_USER_AGENT.test(userAgent ?? "");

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
  const primary = findPrimarySession(openSessions);
  if (!primary || primary.id !== auth.sessionId) throw notPrimaryDeviceError(primary);
  return { openSessions, primary };
}
