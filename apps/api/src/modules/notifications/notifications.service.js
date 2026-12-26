import { managedScheduleDepartmentIds } from "../../shared/auth/departmentAccess.js";
import { hasScheduleManagementRole, isAdmin, isDeveloper } from "../../shared/auth/roles.js";
import { AppError } from "../../shared/errors/AppError.js";
import { agendaCycleRange, agendaWindow } from "../../shared/time/agendaWindow.js";
import { canEditAgenda } from "../agenda/agenda.policy.js";
import { pushTestMessage } from "./notifications.messages.js";
import { notifier as defaultNotifier } from "./notifications.notifier.js";
import { pushConfig } from "./notifications.push.js";
import { notificationsRepository } from "./notifications.repository.js";
import { pushSubscriptionsRepository } from "./push-subscriptions.repository.js";
import { presentNotification } from "./notifications.scheduleGroups.js";

const NOT_FOUND = "Notificação não encontrada";

export const URGENT = Object.freeze({
  AGENDA_SCHEDULE_CONFLICTS: "AGENDA_SCHEDULE_CONFLICTS",
  DECLINED_ASSIGNMENTS: "DECLINED_ASSIGNMENTS",
  CHANGE_REQUESTS: "CHANGE_REQUESTS_RECEIVED",
  CHANGE_REQUESTS_REJECTED: "CHANGE_REQUESTS_REJECTED",
  PENDING_CONFIRMATIONS: "PENDING_CONFIRMATIONS",
  AGENDA_NEXT_YEAR_PLANNING: "AGENDA_NEXT_YEAR_PLANNING",
});

const URGENT_LINK = "/schedule?scope=my-scales";
const AGENDA_CONFLICTS_LINK = "/schedule?urgent=conflicts";
const DECLINED_ASSIGNMENTS_LINK = "/schedule?urgent=declined";
const RECEIVED_SUB_LINK = "/schedule?scope=my-scales&urgent=received-substitution";
const REJECTED_SUB_LINK = "/schedule?scope=my-scales&urgent=rejected-substitution";
const AGENDA_PLANNING_LINK = "/agenda";

function assertCanReceivePush(auth) {
  if (isAdmin(auth)) {
    throw AppError.forbidden("O administrador recebe as notificações apenas pelo sino do sistema");
  }
}

function assertPushEnabled() {
  if (!pushConfig.enabled) {
    throw new AppError("As notificações no dispositivo ainda não foram configuradas no servidor", 503);
  }
}

export function createNotificationsService({
  repository = notificationsRepository,
  subscriptions = pushSubscriptionsRepository,
  notifier = defaultNotifier,
} = {}) {
  return {
    async list(auth, { cursor, limit }) {
      if (cursor && !(await repository.belongsTo(cursor, auth.id))) throw AppError.notFound(NOT_FOUND);

      const [items, unreadCount] = await Promise.all([
        repository.list(auth.id, { cursor, limit: limit + 1 }),
        repository.countUnread(auth.id),
      ]);
      const hasMore = items.length > limit;
      const page = hasMore ? items.slice(0, limit) : items;
      return { items: page.map(presentNotification), nextCursor: hasMore ? page.at(-1).id : null, unreadCount };
    },

    async urgent(auth, { now = new Date() } = {}) {
      const canReviewScheduleIssues = isAdmin(auth) || hasScheduleManagementRole(auth.role);
      const managedDeptIds = isAdmin(auth) ? null : managedScheduleDepartmentIds(auth);

      const window = agendaWindow(now);
      const nextCycle = window.cycles.find((cycle) => cycle.year > window.cycleYear) ?? null;
      const shouldCheckNextYear =
        Boolean(nextCycle) &&
        !isDeveloper(auth) &&
        canEditAgenda(auth) &&
        (isAdmin(auth) || (auth.departmentIds?.length ?? 0) > 0) &&
        typeof repository.countAgendaEventsInRange === "function";

      const countConflicts =
        canReviewScheduleIssues && typeof repository.countPendingAgendaScheduleConflicts === "function"
          ? repository.countPendingAgendaScheduleConflicts(managedDeptIds, now)
          : 0;
      const countDeclined =
        canReviewScheduleIssues && typeof repository.countDeclinedAssignmentsToResolve === "function"
          ? repository.countDeclinedAssignmentsToResolve(managedDeptIds, now)
          : 0;
      const countRejected =
        typeof repository.countChangeRequestsRejected === "function"
          ? repository.countChangeRequestsRejected(auth.id, now)
          : 0;
      const countNextYearEvents = shouldCheckNextYear
        ? repository.countAgendaEventsInRange({
            ...agendaCycleRange(nextCycle.year),
            departmentIds: isAdmin(auth) ? null : auth.departmentIds,
          })
        : null;

      const [
        changeRequests,
        pendingConfirmations,
        agendaConflicts,
        declinedAssignments,
        changeRequestsRejected,
        nextYearEventsCount,
      ] = await Promise.all([
        repository.countChangeRequestsReceived(auth.id, now),
        repository.countPendingConfirmations(auth.id, now),
        countConflicts,
        countDeclined,
        countRejected,
        countNextYearEvents,
      ]);

      return {
        items: [
          {
            type: URGENT.AGENDA_SCHEDULE_CONFLICTS,
            count: agendaConflicts,
            link: AGENDA_CONFLICTS_LINK,
          },
          {
            type: URGENT.DECLINED_ASSIGNMENTS,
            count: declinedAssignments,
            link: DECLINED_ASSIGNMENTS_LINK,
          },
          {
            type: URGENT.CHANGE_REQUESTS,
            count: changeRequests,
            link: RECEIVED_SUB_LINK,
          },
          {
            type: URGENT.CHANGE_REQUESTS_REJECTED,
            count: changeRequestsRejected,
            link: REJECTED_SUB_LINK,
          },
          {
            type: URGENT.PENDING_CONFIRMATIONS,
            count: pendingConfirmations,
            link: URGENT_LINK,
          },
          ...(nextCycle && nextYearEventsCount === 0
            ? [
                {
                  type: URGENT.AGENDA_NEXT_YEAR_PLANNING,
                  count: 1,
                  link: AGENDA_PLANNING_LINK,
                  year: nextCycle.year,
                },
              ]
            : []),
        ].filter((item) => item.count > 0),
      };
    },

    async unreadCount(auth) {
      return { unreadCount: await repository.countUnread(auth.id) };
    },

    async markRead(auth, id) {
      const notification = await repository.markRead(id, auth.id);
      if (!notification) throw AppError.notFound(NOT_FOUND);
      return presentNotification(notification);
    },

    async markAllRead(auth) {
      return { updated: await repository.markAllRead(auth.id) };
    },

    async delete(auth, id) {
      if (!(await repository.delete(id, auth.id))) throw AppError.notFound(NOT_FOUND);
    },

    async deleteAll(auth) {
      return { deleted: await repository.deleteAll(auth.id) };
    },

    pushSettings(auth) {
      return { enabled: pushConfig.enabled && !isAdmin(auth), publicKey: isAdmin(auth) ? null : pushConfig.publicKey };
    },

    async pushStatus(auth, { endpoint }) {
      return { registered: !isAdmin(auth) && (await subscriptions.isRegistered(endpoint, auth.id)) };
    },

    async subscribe(auth, { endpoint, keys }) {
      assertCanReceivePush(auth);
      assertPushEnabled();
      await subscriptions.upsert({
        credentialId: auth.id,
        sessionId: auth.sessionId,
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
      });
      return { registered: true };
    },

    async unsubscribe(auth, { endpoint }) {
      await subscriptions.deleteOwned(endpoint, auth.id);
    },

    async sendTest(auth) {
      assertCanReceivePush(auth);
      assertPushEnabled();
      const devices = await subscriptions.findOfSession(auth.sessionId);
      if (devices.length === 0) {
        throw AppError.unprocessable("Ative as notificações neste dispositivo antes de enviar um teste");
      }
      const payload = { id: null, type: "TEST", ...pushTestMessage, url: pushTestMessage.link };
      const delivered = await notifier.deliver(devices.map((subscription) => ({ subscription, payload })));
      return { delivered };
    },
  };
}

export const notificationsService = createNotificationsService();
