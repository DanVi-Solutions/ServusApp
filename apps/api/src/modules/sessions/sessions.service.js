import { auditLog } from "../../shared/audit/auditLog.js";
import {
  PRIMARY_CLAIM_WINDOW_MS,
  assertPrimaryDevice,
  findPrimarySession,
  isMobileUserAgent,
  usesPrimaryDevice,
} from "../../shared/auth/primaryDevice.js";
import { isDeveloper } from "../../shared/auth/roles.js";
import { AppError } from "../../shared/errors/AppError.js";
import { credentialsRepository } from "../credentials/credentials.repository.js";
import { assertCanManageSessionsOf } from "./sessions.policy.js";
import { sessionsRepository } from "./sessions.repository.js";

const ONLY_PHONES_MESSAGE = "Só um celular pode ser o celular principal. Computadores não gerenciam dispositivos.";
const CLAIM_EXPIRED_MESSAGE =
  "Para tornar este celular o principal, use o celular principal atual em Meus dispositivos, ou saia e entre " +
  "de novo neste celular.";

const toDevice = ({ rotatedAt, primaryAt, ...session }) => ({
  ...session,
  lastActiveAt: rotatedAt ?? session.startedAt,
  mobile: isMobileUserAgent(session.userAgent),
});

const byMostRecentActivity = (a, b) => new Date(b.lastActiveAt) - new Date(a.lastActiveAt);

const sessionNotFound = () => AppError.notFound("Sessão não encontrada");

export function createSessionsService({
  repository = sessionsRepository,
  credentials = credentialsRepository,
  now = () => new Date(),
  audit = auditLog,
} = {}) {
  async function findManageableCredential(auth, credentialId) {
    const target = await credentials.findById(credentialId);
    if (!target || (isDeveloper(target) && target.id !== auth.id)) {
      throw AppError.notFound("Credencial não encontrada");
    }
    assertCanManageSessionsOf(auth, target);
  }

  async function describeCurrent(auth) {
    const openSessions = await repository.listOpen(auth.id);
    const session = openSessions.find((item) => item.id === auth.sessionId);
    if (!session) throw sessionNotFound();

    const mobile = isMobileUserAgent(session.userAgent);
    if (!usesPrimaryDevice(auth)) {
      return {
        session,
        primary: null,
        summary: {
          id: session.id,
          mobile,
          primary: false,
          primaryUserAgent: null,
          primaryDeviceName: null,
          canBecomePrimary: false,
        },
      };
    }

    const primary = findPrimarySession(openSessions);
    const isPrimary = primary?.id === session.id;
    const justSignedIn = now().getTime() - new Date(session.startedAt).getTime() < PRIMARY_CLAIM_WINDOW_MS;
    return {
      session,
      primary,
      summary: {
        id: session.id,
        mobile,
        primary: isPrimary,
        primaryUserAgent: primary?.userAgent ?? null,
        primaryDeviceName: primary?.deviceName ?? null,
        canBecomePrimary: mobile && !isPrimary && justSignedIn,
      },
    };
  }

  async function makePrimary(auth, from, to, via) {
    if (!(await repository.makePrimary(to.id, auth.id, now()))) throw sessionNotFound();
    audit.record("sessions.primary.changed", { credentialId: auth.id, from: from?.id ?? null, to: to.id, via });
  }

  return {
    async listMine(auth) {
      const { openSessions, primary } = await assertPrimaryDevice(auth, repository);
      return openSessions
        .map((session) => ({
          ...toDevice(session),
          current: session.id === auth.sessionId,
          primary: session.id === primary?.id,
        }))
        .sort(byMostRecentActivity);
    },

    async current(auth) {
      return (await describeCurrent(auth)).summary;
    },

    async claimPrimary(auth) {
      if (!usesPrimaryDevice(auth)) return;
      const { session, primary, summary } = await describeCurrent(auth);
      if (summary.primary) return;
      if (!summary.mobile) throw AppError.unprocessable(ONLY_PHONES_MESSAGE, { code: "NOT_A_PHONE" });
      if (!summary.canBecomePrimary) {
        throw new AppError(CLAIM_EXPIRED_MESSAGE, 403, { code: "PRIMARY_CLAIM_EXPIRED" });
      }
      await makePrimary(auth, primary, session, "new_phone_login");
    },

    async transferPrimary(auth, sessionId) {
      if (!usesPrimaryDevice(auth)) return;
      const { openSessions, primary } = await assertPrimaryDevice(auth, repository);
      if (sessionId === primary.id) return;

      const target = openSessions.find((session) => session.id === sessionId);
      if (!target) throw sessionNotFound();
      if (!isMobileUserAgent(target.userAgent)) {
        throw AppError.unprocessable(ONLY_PHONES_MESSAGE, { code: "NOT_A_PHONE" });
      }
      await makePrimary(auth, primary, target, "devices_page");
    },

    async rename(auth, sessionId, { name }) {
      await assertPrimaryDevice(auth, repository);
      if (!(await repository.rename(sessionId, auth.id, name || null))) throw sessionNotFound();
    },

    async listOf(auth, credentialId) {
      await findManageableCredential(auth, credentialId);
      return (await repository.listOpen(credentialId)).map(toDevice).sort(byMostRecentActivity);
    },

    async endMine(auth, sessionId) {
      if (sessionId !== auth.sessionId) await assertPrimaryDevice(auth, repository);
      if (!(await repository.end(sessionId, auth.id))) throw sessionNotFound();
    },

    async endMyOthers(auth) {
      await assertPrimaryDevice(auth, repository);
      return { ended: await repository.endAll(auth.id, { except: auth.sessionId }) };
    },

    async endAllOf(auth, credentialId) {
      await findManageableCredential(auth, credentialId);
      return { ended: await repository.endAll(credentialId) };
    },
  };
}

export const sessionsService = createSessionsService();
