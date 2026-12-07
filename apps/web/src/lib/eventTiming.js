export const EVENT_LIVE_MS = 2 * 60 * 60 * 1000;

export const liveUntilOf = (startsAt) =>
  new Date(startsAt).getTime() + EVENT_LIVE_MS;

export const hasEnded = (startsAt, nowMs) => liveUntilOf(startsAt) <= nowMs;
