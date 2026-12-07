import { env } from "../../config/env.js";
import { isAdmin } from "../../shared/auth/roles.js";
import { AppError } from "../../shared/errors/AppError.js";
import { CALENDAR_EVENTS_SCOPE, buildCalendarEvent, googleCalendarClient } from "./google-calendar.client.js";
import {
  decryptSecret,
  encryptSecret,
  generateOpaqueToken,
  generatePkcePair,
  signOAuthState,
  verifyOAuthState,
} from "./google-calendar.crypto.js";
import { googleCalendarRepository } from "./google-calendar.repository.js";

const TOKEN_REFRESH_BUFFER_MS = 60 * 1000;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const COMPLETION_TOKEN_TTL_MS = 2 * 60 * 1000;
const NOT_CONFIGURED_MESSAGE = "A integração com o Google Agenda ainda não está configurada no servidor";

export function createOAuthFlowStore({ maxEntries = 5000, now = () => Date.now() } = {}) {
  const entries = new Map();

  function pruneExpired(currentTime) {
    for (const [key, entry] of entries) {
      if (entry.expiresAt <= currentTime) {
        entries.delete(key);
      }
    }
  }

  return {
    set(key, value, ttlMs) {
      const currentTime = now();
      pruneExpired(currentTime);
      while (entries.size >= maxEntries) {
        const oldestKey = entries.keys().next().value;
        if (oldestKey === undefined) break;
        entries.delete(oldestKey);
      }
      entries.set(key, { value, expiresAt: currentTime + ttlMs });
    },

    consume(key) {
      if (!key) return null;
      const entry = entries.get(key);
      if (!entry) return null;
      entries.delete(key);
      if (entry.expiresAt <= now()) return null;
      return entry.value;
    },

    delete(key) {
      if (key) entries.delete(key);
    },
  };
}

function allowedOrigins() {
  return String(env.CORS_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function defaultReturnUrl() {
  if (env.GOOGLE_CALENDAR_APP_RETURN_URL) {
    return env.GOOGLE_CALENDAR_APP_RETURN_URL;
  }
  const firstOrigin = allowedOrigins()[0] || "http://localhost:3000";
  return `${firstOrigin.replace(/\/$/, "")}/profile`;
}

function resolveSafeReturnUrl(returnTo) {
  const fallback = defaultReturnUrl();
  if (!returnTo) return fallback;

  try {
    const parsed = new URL(returnTo);
    const origins = new Set(allowedOrigins());
    if (origins.has(parsed.origin)) {
      return parsed.toString();
    }
  } catch {
    // Ignore malformed returnTo and use default
  }
  return fallback;
}

function withQueryParam(baseUrl, key, value) {
  const url = new URL(baseUrl);
  url.searchParams.set(key, value);
  return url.toString();
}

const withQueryStatus = (baseUrl, status) => withQueryParam(baseUrl, "googleCalendar", status);

function assertNonAdmin(auth) {
  if (isAdmin(auth)) {
    throw AppError.forbidden("Administradores e desenvolvedores não participam de escalas");
  }
}

export function createGoogleCalendarService({
  repository = googleCalendarRepository,
  client = googleCalendarClient,
  oauthStore = createOAuthFlowStore(),
  completionStore = createOAuthFlowStore(),
} = {}) {
  async function safely(label, task) {
    if (!client.isConfigured()) return;
    try {
      await task();
    } catch (error) {
      console.error(`Falha na sincronização com Google Agenda (${label})`, error);
    }
  }

  async function getValidAccessToken(connection) {
    if (!connection) return null;

    const expiresAtMs = connection.tokenExpiresAt ? new Date(connection.tokenExpiresAt).getTime() : 0;
    if (
      connection.accessTokenEncrypted &&
      expiresAtMs > Date.now() + TOKEN_REFRESH_BUFFER_MS
    ) {
      try {
        return decryptSecret(connection.accessTokenEncrypted);
      } catch {
        // Fall through to refresh token
      }
    }

    if (!connection.refreshTokenEncrypted) return null;

    const refreshToken = decryptSecret(connection.refreshTokenEncrypted);
    try {
      const refreshed = await client.refreshAccessToken(refreshToken);
      await repository.updateConnection(connection.credentialId, {
        accessTokenEncrypted: encryptSecret(refreshed.accessToken),
        tokenExpiresAt: refreshed.expiresAt,
      });
      return refreshed.accessToken;
    } catch (error) {
      if (error?.revoked) {
        await repository.updateConnection(connection.credentialId, {
          enabled: false,
          accessTokenEncrypted: null,
          tokenExpiresAt: null,
        });
        return null;
      }
      throw error;
    }
  }

  async function syncLoadedAssignment(assignment, connection) {
    if (
      !assignment ||
      !assignment.confirmedAt ||
      assignment.changeStatus === "DECLINED" ||
      !assignment.schedule?.published ||
      !connection?.enabled
    ) {
      return;
    }

    const accessToken = await getValidAccessToken(connection);
    if (!accessToken) return;

    const calendarId = connection.calendarId || "primary";
    const event = buildCalendarEvent(assignment.schedule);

    if (assignment.googleCalendarEventId) {
      const updated = await client.updateEvent({
        accessToken,
        calendarId,
        eventId: assignment.googleCalendarEventId,
        event,
      });
      if (!updated?.notFound) {
        return;
      }
    }

    const created = await client.createEvent({ accessToken, calendarId, event });
    if (created?.id) {
      await repository.setAssignmentEventId(assignment.id, created.id);
    }
  }

  async function syncAssignmentSafely(assignmentId) {
    await safely("sync-assignment", async () => {
      const assignment = await repository.findAssignmentForSync(assignmentId);
      if (!assignment) return;
      const connection = await repository.findConnection(assignment.credentialId);
      await syncLoadedAssignment(assignment, connection);
    });
  }

  async function syncScheduleAssignmentSafely(scheduleId, credentialId) {
    await safely("sync-schedule-assignment", async () => {
      const assignment = await repository.findAssignmentByScheduleAndCredential(scheduleId, credentialId);
      if (!assignment) return;
      const connection = await repository.findConnection(credentialId);
      await syncLoadedAssignment(assignment, connection);
    });
  }

  async function syncUpcomingConfirmedSafely(credentialId) {
    await safely("sync-upcoming-confirmed", async () => {
      const connection = await repository.findConnection(credentialId);
      if (!connection?.enabled) return;

      const assignments = await repository.listUpcomingConfirmedUnsynced(credentialId, new Date());
      for (const assignment of assignments) {
        const currentConnection = await repository.findConnection(credentialId);
        if (!currentConnection?.enabled) break;
        await syncLoadedAssignment(assignment, currentConnection);
      }
    });
  }

  async function removeLoadedAssignmentEvent(assignment) {
    if (!assignment?.googleCalendarEventId) return;

    const connection = await repository.findConnection(assignment.credentialId);
    if (connection) {
      const accessToken = await getValidAccessToken(connection);
      if (accessToken) {
        await client.deleteEvent({
          accessToken,
          calendarId: connection.calendarId || "primary",
          eventId: assignment.googleCalendarEventId,
        });
      }
    }

    await repository.setAssignmentEventId(assignment.id, null);
  }

  async function removeAssignmentEventSafely(assignmentId) {
    await safely("remove-assignment-event", async () => {
      const assignment = await repository.findAssignmentForSync(assignmentId);
      await removeLoadedAssignmentEvent(assignment);
    });
  }

  async function removeScheduleAssignmentEventSafely(scheduleId, credentialId) {
    await safely("remove-schedule-assignment-event", async () => {
      const assignment = await repository.findAssignmentByScheduleAndCredential(scheduleId, credentialId);
      await removeLoadedAssignmentEvent(assignment);
    });
  }

  async function removeScheduleEventsSafely(scheduleId) {
    await safely("remove-schedule-events", async () => {
      const assignments = await repository.findSyncedAssignmentsOfSchedule(scheduleId);
      for (const assignment of assignments) {
        await removeLoadedAssignmentEvent(assignment);
      }
    });
  }

  async function forgetCredentialSafely(credentialId) {
    try {
      const connection = await repository.findConnection(credentialId);
      if (connection && client.isConfigured()) {
        try {
          const assignments = await repository.findUpcomingSyncedAssignmentsOfCredential(credentialId, new Date());
          for (const assignment of assignments) {
            await removeLoadedAssignmentEvent(assignment);
          }

          if (connection.refreshTokenEncrypted) {
            await client.revokeToken(decryptSecret(connection.refreshTokenEncrypted));
          }
        } catch (error) {
          console.error("Falha na sincronização com Google Agenda (forget-credential-remote)", error);
        }
      }

      await repository.clearUpcomingEventIdsOfCredential(credentialId, new Date());
      await repository.deleteConnection(credentialId);
    } catch (error) {
      console.error("Falha na sincronização com Google Agenda (forget-credential)", error);
    }
  }

  async function updateScheduleEventsSafely(scheduleId) {
    await safely("update-schedule-events", async () => {
      const assignments = await repository.findSyncedAssignmentsOfSchedule(scheduleId);
      for (const assignment of assignments) {
        const connection = await repository.findConnection(assignment.credentialId);
        await syncLoadedAssignment(assignment, connection);
      }
    });
  }

  async function readStatus(auth) {
    if (isAdmin(auth) || !client.isConfigured()) {
      return {
        configured: false,
        connected: false,
        enabled: false,
        googleEmail: null,
      };
    }

    const connection = await repository.findConnection(auth.id);
    if (!connection) {
      return {
        configured: true,
        connected: false,
        enabled: false,
        googleEmail: null,
      };
    }

    return {
      configured: true,
      connected: true,
      enabled: connection.enabled,
      googleEmail: connection.googleEmail ?? null,
    };
  }

  return {
    getStatus: readStatus,

    async createAuthUrl(auth, { returnTo } = {}) {
      assertNonAdmin(auth);
      if (!client.isConfigured()) {
        throw AppError.serviceUnavailable(NOT_CONFIGURED_MESSAGE);
      }

      const safeReturnTo = resolveSafeReturnUrl(returnTo);
      const nonce = generateOpaqueToken(16);
      const { codeVerifier, codeChallenge } = generatePkcePair();

      oauthStore.set(
        nonce,
        {
          credentialId: auth.id,
          sessionId: auth.sessionId ?? null,
          codeVerifier,
          returnTo: safeReturnTo,
        },
        OAUTH_STATE_TTL_MS,
      );

      const state = signOAuthState({
        credentialId: auth.id,
        nonce,
        returnTo: safeReturnTo,
      });

      return { url: client.buildAuthUrl({ state, codeChallenge }) };
    },

    async handleCallback({ code, state, error }) {
      let verified;
      try {
        verified = await verifyOAuthState(state);
      } catch {
        return { redirectUrl: withQueryStatus(defaultReturnUrl(), "error") };
      }

      const returnUrl = resolveSafeReturnUrl(verified.returnTo);
      const pending = oauthStore.consume(verified.nonce);

      if (error || !code) {
        return { redirectUrl: withQueryStatus(returnUrl, error ? "cancelled" : "error") };
      }

      if (!pending || pending.credentialId !== verified.credentialId || !client.isConfigured()) {
        return { redirectUrl: withQueryStatus(returnUrl, "error") };
      }

      const completionToken = generateOpaqueToken(32);
      completionStore.set(
        completionToken,
        {
          credentialId: pending.credentialId,
          sessionId: pending.sessionId,
          code,
          codeVerifier: pending.codeVerifier,
        },
        COMPLETION_TOKEN_TTL_MS,
      );

      return { redirectUrl: withQueryParam(returnUrl, "googleCalendarCompletion", completionToken) };
    },

    async completeConnection(auth, { completionToken }) {
      assertNonAdmin(auth);
      if (!client.isConfigured()) {
        throw AppError.serviceUnavailable(NOT_CONFIGURED_MESSAGE);
      }

      const pending = completionStore.consume(completionToken);
      if (!pending) {
        throw AppError.unprocessable("Autorização expirada ou inválida. Tente conectar novamente.");
      }

      if (
        pending.credentialId !== auth.id ||
        (pending.sessionId && auth.sessionId && pending.sessionId !== auth.sessionId)
      ) {
        throw AppError.forbidden("Esta autorização pertence a outra conta ou sessão.");
      }

      const tokens = await client.exchangeCode(pending.code, { codeVerifier: pending.codeVerifier });
      if (
        Array.isArray(tokens.grantedScopes) &&
        tokens.grantedScopes.length > 0 &&
        !tokens.grantedScopes.includes(CALENDAR_EVENTS_SCOPE)
      ) {
        await client.revokeToken(tokens.refreshToken || tokens.accessToken);
        return {
          outcome: "missing_scope",
          status: await readStatus(auth),
        };
      }

      const existing = await repository.findConnection(auth.id);
      const refreshTokenEncrypted = tokens.refreshToken
        ? encryptSecret(tokens.refreshToken)
        : existing?.refreshTokenEncrypted;

      if (!refreshTokenEncrypted) {
        throw AppError.unprocessable("Não foi possível concluir a conexão com o Google Agenda. Tente novamente.");
      }

      const googleEmail = tokens.googleEmail ?? existing?.googleEmail ?? null;
      await repository.upsertConnection(auth.id, {
        googleEmail,
        enabled: true,
        accessTokenEncrypted: encryptSecret(tokens.accessToken),
        refreshTokenEncrypted,
        tokenExpiresAt: tokens.expiresAt,
      });

      void syncUpcomingConfirmedSafely(auth.id);
      return {
        outcome: "connected",
        status: {
          configured: true,
          connected: true,
          enabled: true,
          googleEmail,
        },
      };
    },

    async setSyncEnabled(auth, enabled) {
      assertNonAdmin(auth);
      if (!client.isConfigured()) {
        throw AppError.serviceUnavailable(NOT_CONFIGURED_MESSAGE);
      }

      const existing = await repository.findConnection(auth.id);
      if (!existing) {
        throw AppError.notFound("Conta Google Agenda não conectada");
      }

      const updated = await repository.updateConnection(auth.id, { enabled });
      if (enabled) {
        void syncUpcomingConfirmedSafely(auth.id);
      }

      return {
        configured: true,
        connected: true,
        enabled: updated.enabled,
        googleEmail: updated.googleEmail ?? null,
      };
    },

    async disconnect(auth) {
      assertNonAdmin(auth);
      const existing = await repository.findConnection(auth.id);
      if (existing) {
        if (existing.refreshTokenEncrypted && client.isConfigured()) {
          try {
            const refreshToken = decryptSecret(existing.refreshTokenEncrypted);
            await client.revokeToken(refreshToken);
          } catch {
            // Ignore revoke failure during disconnect
          }
        }
        await repository.clearUpcomingEventIdsOfCredential(auth.id, new Date());
        await repository.deleteConnection(auth.id);
      }
    },

    syncAssignmentSafely,
    syncScheduleAssignmentSafely,
    syncUpcomingConfirmedSafely,
    removeAssignmentEventSafely,
    removeScheduleAssignmentEventSafely,
    removeScheduleEventsSafely,
    updateScheduleEventsSafely,
    forgetCredentialSafely,
  };
}

export const googleCalendarService = createGoogleCalendarService();
