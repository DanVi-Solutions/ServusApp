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
  let activeAttempt = 0;
  let controller = null;
  let currentReader = null;
  let retryTimer = null;
  let retryMs = INITIAL_RETRY_MS;
  let lastActivityAt = Date.now();
  let isOpen = false;
  let inFlight = false;
  let currentStatus = null;
  let consecutiveAuthRetries = 0;

  const clearRetryTimer = () => {
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const abortCurrentConnection = () => {
    const reader = currentReader;
    currentReader = null;
    if (reader) {
      reader.cancel().catch(() => {});
    }
    const activeController = controller;
    controller = null;
    activeController?.abort();
  };

  const setStatus = (status) => {
    isOpen = status === "open";
    if (status === currentStatus) return;
    currentStatus = status;
    onStatusChange?.(status);
  };

  const scheduleRetry = (delay = retryMs) => {
    if (stopped) return;
    clearRetryTimer();
    retryTimer = window.setTimeout(() => {
      retryTimer = null;
      connect();
    }, delay);
    retryMs = Math.min(retryMs * 2, MAX_RETRY_MS);
  };

  async function connect() {
    if (stopped) return;
    const attempt = ++activeAttempt;
    const isCurrent = () => !stopped && attempt === activeAttempt;

    clearRetryTimer();
    abortCurrentConnection();

    const nextController = new AbortController();
    controller = nextController;
    inFlight = true;
    lastActivityAt = Date.now();

    const headers = { Accept: "text/event-stream" };
    if (auth) {
      const token = getStoredSession()?.accessToken;
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    let reader = null;
    try {
      const response = await fetch(url, {
        headers,
        cache: "no-store",
        signal: nextController.signal,
      });

      if (!isCurrent()) return;

      if (response.status === 401 && auth) {
        const refreshed = await refreshAuthSession();
        if (!isCurrent()) return;
        if (!refreshed?.accessToken) {
          setStatus("unauthorized");
          return;
        }
        const delay = consecutiveAuthRetries === 0 ? 0 : retryMs;
        consecutiveAuthRetries += 1;
        setStatus("reconnecting");
        scheduleRetry(delay);
        return;
      }

      if (!response.ok || !response.body) {
        onEvent?.("http-error", { status: response.status });
        if (!isCurrent()) return;
        throw new Error(`HTTP ${response.status}`);
      }

      consecutiveAuthRetries = 0;
      retryMs = INITIAL_RETRY_MS;
      lastActivityAt = Date.now();
      setStatus("open");

      reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      currentReader = reader;
      let buffer = "";

      while (isCurrent()) {
        const { value, done } = await reader.read();
        if (!isCurrent()) return;
        if (done) break;
        lastActivityAt = Date.now();
        buffer = (buffer + value).replace(/\r\n?/g, "\n");
        let boundary = buffer.indexOf("\n\n");
        while (boundary !== -1 && isCurrent()) {
          dispatchBlock(buffer.slice(0, boundary), (event, data) =>
            onEvent?.(event, data),
          );
          buffer = buffer.slice(boundary + 2);
          boundary = buffer.indexOf("\n\n");
        }
      }

      if (isCurrent()) throw new Error("stream ended");
    } catch {
      if (!isCurrent()) return;
      setStatus("reconnecting");
      scheduleRetry();
    } finally {
      if (reader && currentReader === reader) {
        currentReader = null;
      }
      if (attempt === activeAttempt) {
        inFlight = false;
      }
    }
  }

  const reconnectNow = ({ forceIfStale = false } = {}) => {
    if (stopped) return;
    const isStale = Date.now() - lastActivityAt > STALE_AFTER_MS;

    if (isOpen) {
      if (!forceIfStale || !isStale) return;
      setStatus("reconnecting");
      retryMs = INITIAL_RETRY_MS;
      connect();
      return;
    }

    if (inFlight && !isStale && retryTimer === null) return;

    retryMs = INITIAL_RETRY_MS;
    clearRetryTimer();
    connect();
  };

  const handleVisibility = () => {
    if (document.visibilityState === "visible") {
      reconnectNow({ forceIfStale: true });
    }
  };

  const watchdog = window.setInterval(() => {
    if ((isOpen || inFlight) && Date.now() - lastActivityAt > STALE_AFTER_MS) {
      reconnectNow({ forceIfStale: true });
    }
  }, WATCHDOG_INTERVAL_MS);

  window.addEventListener("online", reconnectNow);
  document.addEventListener("visibilitychange", handleVisibility);
  setStatus("connecting");
  connect();

  return () => {
    stopped = true;
    activeAttempt += 1;
    clearRetryTimer();
    window.clearInterval(watchdog);
    window.removeEventListener("online", reconnectNow);
    document.removeEventListener("visibilitychange", handleVisibility);
    abortCurrentConnection();
  };
}
