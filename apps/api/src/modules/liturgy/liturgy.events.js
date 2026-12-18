const subscribersByChannel = new Map();

export const programChannel = (liturgyId) => `program:${liturgyId}`;
export const screenChannel = (screenId) => `screen:${screenId}`;
export const WATCH_CHANNEL = "program-watch";

export function subscribe(channel, listener) {
  if (!subscribersByChannel.has(channel)) {
    subscribersByChannel.set(channel, new Set());
  }
  const listeners = subscribersByChannel.get(channel);
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      subscribersByChannel.delete(channel);
    }
  };
}

export function publish(channel, event, payload) {
  const listeners = subscribersByChannel.get(channel);
  if (!listeners || listeners.size === 0) return;

  for (const listener of [...listeners]) {
    try {
      listener(event, payload);
    } catch (error) {
      console.error("Falha ao entregar atualização em tempo real", error);
    }
  }
}

export const subscriberCount = (channel) =>
  subscribersByChannel.get(channel)?.size ?? 0;
