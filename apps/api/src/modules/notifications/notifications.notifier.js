import { WHATSAPP_LEADERSHIP_EVENT_KEYS } from "../whatsapp/whatsapp.catalog.js";
import { whatsappService } from "../whatsapp/whatsapp.service.js";
import { DELIVERY, sendPush } from "./notifications.push.js";
import { notificationsRepository } from "./notifications.repository.js";
import { pushSubscriptionsRepository } from "./push-subscriptions.repository.js";

const BODY_LIMIT = 255;
const LEADERSHIP_EVENT_KEY_SET = new Set(WHATSAPP_LEADERSHIP_EVENT_KEYS);
const isLeadershipWhatsAppMessage = (message) => LEADERSHIP_EVENT_KEY_SET.has(message?.whatsapp?.eventKey);

const fitBody = (body) => (body.length <= BODY_LIMIT ? body : `${body.slice(0, BODY_LIMIT - 1)}…`);

export const toPushPayload = (notification) => ({
  id: notification.id,
  type: notification.type,
  title: notification.title,
  body: notification.body,
  url: notification.link ?? "/schedule",
});

export function createNotifier({
  repository = notificationsRepository,
  subscriptions = pushSubscriptionsRepository,
  push = sendPush,
  whatsapp = whatsappService,
} = {}) {
  async function deliver(pairs) {
    const results = await Promise.all(
      pairs.map(async ({ subscription, payload }) => ({ subscription, outcome: await push(subscription, payload) })),
    );
    const expiredIds = results
      .filter(({ outcome }) => outcome === DELIVERY.EXPIRED)
      .map(({ subscription }) => subscription.id);
    await subscriptions.deleteMany(expiredIds);
    return results.filter(({ outcome }) => outcome === DELIVERY.SENT).length;
  }

  async function pushToDevices(created) {
    const targets = await subscriptions.findDeliverable([...new Set(created.map((row) => row.credentialId))]);
    const pairs = created.flatMap((notification) =>
      targets
        .filter((subscription) => subscription.credentialId === notification.credentialId)
        .map((subscription) => ({ subscription, payload: toPushPayload(notification) })),
    );
    await deliver(pairs);
  }

  return {
    async send(entries, { except, leadershipMessages = [] } = {}) {
      const filtered = entries.filter(({ credentialId }) => credentialId && credentialId !== except);
      const eligibleLeadershipMessages = leadershipMessages.filter(isLeadershipWhatsAppMessage);
      const rows = filtered.map(({ credentialId, message }) => ({
        credentialId,
        type: message.type,
        title: message.title,
        body: fitBody(message.body),
        link: message.link ?? null,
        scheduleId: message.scheduleId ?? null,
        ...(message.scheduleIds && { scheduleIds: message.scheduleIds }),
      }));
      if (rows.length === 0) {
        if (eligibleLeadershipMessages.length > 0 && whatsapp?.dispatchNotifications) {
          const leadershipEvents = eligibleLeadershipMessages.map((message) => ({
            message,
            notificationIdsByCredential: {},
          }));
          whatsapp
            .dispatchNotifications([], { except, leadershipEvents })
            .catch((error) => console.error("Falha ao distribuir avisos de WhatsApp", error));
        }
        return [];
      }

      try {
        const created = await repository.createMany(rows);
        pushToDevices(created).catch((error) => console.error("Falha ao distribuir notificações push", error));
        const explicitLeadershipSet = new Set(eligibleLeadershipMessages);
        const leadershipNotificationIds = new Map(eligibleLeadershipMessages.map((message) => [message, {}]));

        filtered.forEach((entry, idx) => {
          const idMap = leadershipNotificationIds.get(entry.message);
          const notificationId = created?.[idx]?.id ?? null;
          if (idMap && notificationId) {
            idMap[entry.credentialId] = notificationId;
          }
        });

        const leadershipEvents = eligibleLeadershipMessages.map((message) => ({
          message,
          notificationIdsByCredential: leadershipNotificationIds.get(message),
        }));

        const whatsappEntries = filtered
          .map((entry, idx) =>
            entry.message?.whatsapp && !explicitLeadershipSet.has(entry.message)
              ? {
                  credentialId: entry.credentialId,
                  message: entry.message,
                  notificationId: created?.[idx]?.id ?? null,
                }
              : null,
          )
          .filter(Boolean);

        if ((whatsappEntries.length > 0 || leadershipEvents.length > 0) && whatsapp?.dispatchNotifications) {
          whatsapp
            .dispatchNotifications(whatsappEntries, { except, leadershipEvents })
            .catch((error) => console.error("Falha ao distribuir avisos de WhatsApp", error));
        }
        return created;
      } catch (error) {
        console.error("Falha ao registrar notificações", error);
        return [];
      }
    },

    to(credentialIds, message, options) {
      const nextOptions = isLeadershipWhatsAppMessage(message)
        ? { ...options, leadershipMessages: [message] }
        : options;
      return this.send(
        [...new Set(credentialIds)].map((credentialId) => ({ credentialId, message })),
        nextOptions,
      );
    },

    async safely(task) {
      try {
        await task();
      } catch (error) {
        console.error("Falha ao preparar notificações", error);
      }
    },

    discardForEveryone(scheduleId, types) {
      return this.safely(() => repository.discardForEveryone(scheduleId, types));
    },

    discardAboutSchedule(credentialId, scheduleId, types) {
      return this.safely(() => repository.discardAboutSchedule(credentialId, scheduleId, types));
    },

    deliver,
  };
}

export const notifier = createNotifier();
