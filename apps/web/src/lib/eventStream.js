import { refreshAuthSession } from "./apiClient";
import { getStoredSession } from "./sessionStorage";

const INITIAL_RETRY_MS = 1000;
const MAX_RETRY_MS = 30000;
const STALE_AFTER_MS = 60000;
const WATCHDOG_INTERVAL_MS = 15000;

function dispatchBlock(block, onEvent) {
  let event = "message";
  const dataLines = [];
  for (const line of block.split("\n")) {
    if (!line || line.startsWith(":")) continue;
    const separator = line.indexOf(":");
    const field = separator === -1 ? line : line.slice(0, separator);
    const value =
      separator === -1 ? "" : line.slice(separator + 1).replace(/^ /, "");
    if (field === "event") event = value;
    if (field === "data") dataLines.push(value);
  }
  if (dataLines.length === 0) return;
  try {
    onEvent(event, JSON.parse(dataLines.join("\n")));
  } catch {
    onEvent(event, null);
  }
}

export function openEventStream(
  url,
  { auth = false, onEvent, onStatusChange },
) {
  let stopped = false;
  let controller = null;
  let retryTimer = null;
  let retryMs = INITIAL_RETRY_MS;
  let lastActivityAt = Date.now();
  let isOpen = false;

  const setStatus = (status) => {
    isOpen = status === "open";
    onStatusChange?.(status);
  };

  const scheduleRetry = (delay = retryMs) => {
    if (stopped) return;
    window.clearTimeout(retryTimer);
    retryTimer = window.setTimeout(connect, delay);
    retryMs = Math.min(retryMs * 2, MAX_RETRY_MS);
  };

  async function connect() {
    if (stopped) return;
    controller?.abort();
    controller = new AbortController();

    const headers = { Accept: "text/event-stream" };
    if (auth) {
      const token = getStoredSession()?.accessToken;
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    try {
      const response = await fetch(url, {
        headers,
        cache: "no-store",
        signal: controller.signal,
      });

      if (response.status === 401 && auth) {
        const refreshed = await refreshAuthSession();
        if (!refreshed?.accessToken) {
          setStatus("unauthorized");
          return;
        }
        scheduleRetry(0);
        return;
      }

      if (!response.ok || !response.body) {
        onEvent?.("http-error", { status: response.status });
        throw new Error(`HTTP ${response.status}`);
      }

      setStatus("open");
      retryMs = INITIAL_RETRY_MS;
      lastActivityAt = Date.now();

      const reader = response.body
        .pipeThrough(new TextDecoderStream())
        .getReader();
      let buffer = "";

      while (!stopped) {
        const { value, done } = await reader.read();
        if (done) break;
        lastActivityAt = Date.now();
        buffer = (buffer + value).replace(/\r\n?/g, "\n");
        let boundary = buffer.indexOf("\n\n");
        while (boundary !== -1) {
          dispatchBlock(buffer.slice(0, boundary), (event, data) =>
            onEvent?.(event, data),
          );
          buffer = buffer.slice(boundary + 2);
          boundary = buffer.indexOf("\n\n");
        }
      }

      if (!stopped) throw new Error("stream ended");
    } catch {
      if (stopped) return;
      setStatus("reconnecting");
      scheduleRetry();
    }
  }

  const reconnectNow = () => {
    if (stopped || isOpen) return;
    retryMs = INITIAL_RETRY_MS;
    window.clearTimeout(retryTimer);
    connect();
  };

  const handleVisibility = () => {
    if (document.visibilityState === "visible") reconnectNow();
  };

  const watchdog = window.setInterval(() => {
    if (isOpen && Date.now() - lastActivityAt > STALE_AFTER_MS) {
      controller?.abort();
    }
  }, WATCHDOG_INTERVAL_MS);

  window.addEventListener("online", reconnectNow);
  document.addEventListener("visibilitychange", handleVisibility);
  setStatus("connecting");
  connect();

  return () => {
    stopped = true;
    window.clearTimeout(retryTimer);
    window.clearInterval(watchdog);
    window.removeEventListener("online", reconnectNow);
    document.removeEventListener("visibilitychange", handleVisibility);
    controller?.abort();
  };
}
