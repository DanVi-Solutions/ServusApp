import { hasEnded } from "@/lib/eventTiming";

export const EVENT_STATUS = Object.freeze({
  CONTROLLED_LIVE: "controlled_live",
  LIVE: "live",
  SOON: "soon",
});

const startOf = (event) => Date.parse(event.firstSlotAt);

export function withTiming(event, nowMs) {
  const isPast = event.liturgyLive
    ? false
    : event.endsAt
      ? Date.parse(event.endsAt) <= nowMs
      : hasEnded(event.lastSlotAt, nowMs);
  return isPast === event.isPast ? event : { ...event, isPast };
}

export function eventStatusesOf(events, nowMs) {
  const published = events.filter((event) => event.published);
  const statuses = new Map();

  for (const event of published) {
    if (event.liturgyLive) {
      statuses.set(event.id, EVENT_STATUS.CONTROLLED_LIVE);
    } else if (startOf(event) <= nowMs && !event.isPast) {
      statuses.set(event.id, EVENT_STATUS.LIVE);
    }
  }

  const upcoming = published.filter(
    (event) => !statuses.has(event.id) && startOf(event) > nowMs,
  );
  const nextStart = Math.min(...upcoming.map(startOf));
  for (const event of upcoming) {
    if (startOf(event) === nextStart) statuses.set(event.id, EVENT_STATUS.SOON);
  }
  return statuses;
}
