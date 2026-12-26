import { messages } from "./notifications.messages.js";

const MESSAGES_BY_TYPE = {
  SCHEDULE_ASSIGNED: { one: messages.scheduleAssigned, many: messages.schedulesAssigned },
  SELF_SIGNUP_OPENED: { one: messages.selfSignupOpened, many: messages.selfSignupsOpened },
};

export const GROUPED_TYPES = Object.keys(MESSAGES_BY_TYPE);

const byStart = (a, b) => a.scheduleAt - b.scheduleAt;

function messageAbout(type, schedules) {
  const { one, many } = MESSAGES_BY_TYPE[type];
  return schedules.length === 1 ? one(schedules[0]) : many([...schedules].sort(byStart));
}

export function onePerPerson(type, pairs) {
  const schedulesByPerson = new Map();
  for (const { credentialId, schedule } of pairs) {
    schedulesByPerson.set(credentialId, [...(schedulesByPerson.get(credentialId) ?? []), schedule]);
  }
  return [...schedulesByPerson].map(([credentialId, schedules]) => ({
    credentialId,
    message: messageAbout(type, schedules),
  }));
}

export function presentNotification({ schedules: links, ...notification }) {
  const schedules = (links ?? []).map((link) => link.schedule).sort(byStart);
  if (schedules.length === 0) return { ...notification, schedules };
  const { title, body, summary } = messageAbout(notification.type, schedules);
  return { ...notification, title, body: summary ?? body, schedules };
}
