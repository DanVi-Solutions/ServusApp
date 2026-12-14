import { env } from "../../config/env.js";

export const MAX_LEAD_MINUTES = 720;

export function slotInstant(dateIso, time) {
  const zoned = Temporal.PlainDate.from(dateIso).toZonedDateTime({
    timeZone: env.APP_TIME_ZONE,
    plainTime: Temporal.PlainTime.from(time),
  });
  return new Date(zoned.epochMilliseconds);
}

export const scheduleAtForSlot = (dateIso, time, { leadMinutes = 0 } = {}) =>
  new Date(slotInstant(dateIso, time).getTime() - leadMinutes * 60 * 1000);
