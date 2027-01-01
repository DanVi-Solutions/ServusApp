import { EventEmitter } from "node:events";
import { describe, expect, jest, test } from "@jest/globals";
import { openEventStream } from "../eventStream.js";

function fakeConnection({ destroyed = false } = {}) {
  const req = Object.assign(new EventEmitter(), { destroyed, socket: { destroyed } });
  const res = Object.assign(new EventEmitter(), {
    destroyed,
    writableEnded: false,
    headers: {},
    chunks: [],
    setHeader(name, value) {
      this.headers[name] = value;
    },
    flushHeaders() {},
    write(chunk) {
      this.chunks.push(chunk);
    },
    end() {
      this.writableEnded = true;
    },
  });
  return { req, res };
}

describe("openEventStream", () => {
  test("libera o assinante quando a conexão fecha", () => {
    const { req, res } = fakeConnection();
    const unsubscribe = jest.fn();
    const stream = openEventStream(req, res);
    stream.onClose(unsubscribe);
    stream.send("snapshot", { ok: true });

    res.emit("close");
    req.emit("close");

    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(res.chunks.join("")).toContain("event: snapshot");
  });

  test("conexão cancelada antes de abrir o stream não deixa assinante preso", () => {
    const { req, res } = fakeConnection({ destroyed: true });
    const unsubscribe = jest.fn();
    const stream = openEventStream(req, res);
    stream.onClose(unsubscribe);
    stream.send("snapshot", { ok: true });

    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(res.chunks).toEqual([]);
  });

  test("encerrar pelo servidor também libera o assinante", () => {
    const { req, res } = fakeConnection();
    const unsubscribe = jest.fn();
    const stream = openEventStream(req, res);
    stream.onClose(unsubscribe);

    stream.end();

    expect(res.writableEnded).toBe(true);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  test("falha ao escrever no send fecha o stream e libera o assinante", () => {
    const { req, res } = fakeConnection();
    res.write = jest.fn(() => {
      throw new Error("socket closed");
    });
    const unsubscribe = jest.fn();
    const stream = openEventStream(req, res);
    stream.onClose(unsubscribe);

    expect(() => stream.send("snapshot", { ok: true })).not.toThrow();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  test("falha ao escrever no heartbeat fecha o stream e libera o assinante", () => {
    jest.useFakeTimers();
    try {
      const { req, res } = fakeConnection();
      res.write = jest.fn(() => {
        throw new Error("broken pipe");
      });
      const unsubscribe = jest.fn();
      const stream = openEventStream(req, res);
      stream.onClose(unsubscribe);

      jest.advanceTimersByTime(25000);

      expect(res.write).toHaveBeenCalledWith(": ping\n\n");
      expect(unsubscribe).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});
