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

  const stream = {
    send: (event, data) => {
      if (closed) return;
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    },
    onClose: (handler) => {
      if (closed) handler();
      else closeHandlers.push(handler);
    },
    end: () => {
      if (closed) return;
      res.end();
      close();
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
    if (!closed) res.write(": ping\n\n");
  }, HEARTBEAT_INTERVAL_MS);

  req.on("close", close);
  res.on("close", close);

  return stream;
}
