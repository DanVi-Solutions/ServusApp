const subscribersBySchedule = new Map();

export function subscribeLiturgy(scheduleId, listener) {
  if (!subscribersBySchedule.has(scheduleId)) {
    subscribersBySchedule.set(scheduleId, new Set());
  }
  const listeners = subscribersBySchedule.get(scheduleId);
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      subscribersBySchedule.delete(scheduleId);
    }
  };
}

export function publishLiturgyUpdate(scheduleId, payload) {
  const listeners = subscribersBySchedule.get(scheduleId);
  if (!listeners || listeners.size === 0) return;

  for (const listener of listeners) {
    try {
      listener(payload);
    } catch {
      // Ignore individual subscriber write failures
    }
  }
}
