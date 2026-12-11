import { apiRequest } from "@/lib/apiClient";
import { normalizeUsername } from "@/lib/roles";
import {
  clearStoredSession,
  getStoredSession,
  sanitizeCredential,
  setStoredSession,
  updateStoredCredential,
} from "@/lib/sessionStorage";

export async function loginWithCredential(rawCredentialNumber) {
  const credentialNumber = String(rawCredentialNumber ?? "")
    .trim()
    .toUpperCase();

  if (!credentialNumber) {
    return {
      ok: false,
      error: "Informe seu código de credencial.",
    };
  }

  const result = await apiRequest("/auth/login", {
    method: "POST",
    auth: false,
    retryOnAuth: false,
    body: { credentialNumber },
  });

  if (!result.ok) {
    return result;
  }

  const session = setStoredSession(result.data);
  if (!session) {
    return {
      ok: false,
      error: "Resposta de autenticação inválida. Tente novamente.",
    };
  }

  return { ok: true, data: session };
}

export const QR_LOGIN_STATUS = Object.freeze({
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  EXPIRED: "EXPIRED",
});

export function startQrLogin() {
  return apiRequest("/auth/qr-login", {
    method: "POST",
    auth: false,
    retryOnAuth: false,
  });
}

export async function pollQrLogin(pollToken) {
  const result = await apiRequest("/auth/qr-login/status", {
    method: "POST",
    auth: false,
    retryOnAuth: false,
    body: { pollToken },
  });

  if (!result.ok || result.data?.status !== QR_LOGIN_STATUS.APPROVED) {
    return result;
  }

  const session = setStoredSession(result.data.session);
  if (!session) {
    return {
      ok: false,
      error: "Resposta de autenticação inválida. Tente novamente.",
    };
  }

  return { ok: true, data: { status: QR_LOGIN_STATUS.APPROVED, session } };
}

export async function logoutSession() {
  const session = getStoredSession();
  const refreshToken = session?.refreshToken;

  clearStoredSession();

  if (refreshToken) {
    await apiRequest("/auth/logout", {
      method: "POST",
      auth: false,
      retryOnAuth: false,
      body: { refreshToken },
    });
  }

  return { ok: true };
}

export async function fetchMyCredential() {
  const result = await apiRequest("/credentials/me");
  if (result.ok && result.data) {
    updateStoredCredential(result.data);
    return { ok: true, data: sanitizeCredential(result.data) };
  }
  return result;
}

export async function checkUsernameAvailability(rawUsername) {
  const username = normalizeUsername(rawUsername);
  if (!username) {
    return { ok: false, error: "Informe um apelido." };
  }

  const params = new URLSearchParams({ username });
  return apiRequest(`/credentials/username-availability?${params.toString()}`);
}

export function prepareActivationCode() {
  return apiRequest("/credentials/me/prepare-code", {
    method: "POST",
  });
}

export async function submitFirstAccess({
  name,
  username,
  phone,
  activationToken,
}) {
  const normalizedUsername = normalizeUsername(username);
  const trimmedName = String(name ?? "").trim();

  const body = {
    username: normalizedUsername,
    phone,
    ...(trimmedName ? { name: trimmedName } : {}),
    ...(activationToken ? { activationToken } : {}),
  };

  const result = await apiRequest("/credentials/me/first-access", {
    method: "POST",
    body,
  });

  if (result.ok && result.data) {
    updateStoredCredential(result.data);
  }

  return result;
}

export async function completeAccountRecovery({ activationToken } = {}) {
  const result = await apiRequest("/credentials/me/complete-recovery", {
    method: "POST",
    ...(activationToken ? { body: { activationToken } } : {}),
  });

  if (result.ok && result.data) {
    updateStoredCredential(result.data);
  }

  return result;
}
