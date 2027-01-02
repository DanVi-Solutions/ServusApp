const HEARTBEAT_INTERVAL_MS = 25000;

const isConnectionGone = (req, res) =>
  Boolean(req.destroyed || req.socket?.destroyed || res.destroyed || res.writableEnded);

export function openEventStream(req, res) {
  const closeHandlers = [];
  let closed = false;
  let heartbeat = null;

  const close = () => {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    for (const handler of closeHandlers.splice(0)) handler();
  };

  const safeWrite = (chunk) => {
    if (closed) return false;
    if (isConnectionGone(req, res)) {
      close();
      return false;
    }
    try {
      res.write(chunk);
      return true;
    } catch {
      close();
      return false;
    }
  };

  const stream = {
    send: (event, data) => {
      if (!safeWrite(`event: ${event}\n`)) return;
      safeWrite(`data: ${JSON.stringify(data)}\n\n`);
    },
    onClose: (handler) => {
      if (closed) handler();
      else closeHandlers.push(handler);
    },
    end: () => {
      if (closed) return;
      try {
        res.end();
      } finally {
        close();
      }
    },
  };

  if (isConnectionGone(req, res)) {
    close();
    return stream;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }

  heartbeat = setInterval(() => {
    safeWrite(": ping\n\n");
  }, HEARTBEAT_INTERVAL_MS);

  req.on("close", close);
  res.on("close", close);

  return stream;
}
