"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { openEventStream } from "@/lib/eventStream";
import { getProgramStreamUrl } from "../services/liturgyService";
import { computeServerOffsetMs } from "./useLiturgyTimer";

const UNAVAILABLE_STATUSES = new Map([
  [403, "forbidden"],
  [404, "missing"],
]);

export function useProgramLive(programId) {
  const [state, setState] = useState({
    phase: "loading",
    program: null,
    canManage: false,
  });
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [connection, setConnection] = useState("connecting");
  const lastServerNowRef = useRef(0);
  const closeStreamRef = useRef(null);

  const apply = useCallback((payload, { canManage } = {}) => {
    if (!payload?.program) return;
    const serverNowMs = Date.parse(payload.serverNow) || 0;
    if (serverNowMs && serverNowMs < lastServerNowRef.current) return;
    lastServerNowRef.current = serverNowMs;
    setServerOffsetMs(computeServerOffsetMs(payload.serverNow));
    setState((prev) => ({
      phase: "ready",
      program: payload.program,
      canManage: canManage ?? payload.canManage ?? prev.canManage,
    }));
  }, []);

  const applyLocal = useCallback((updater) => {
    setState((prev) =>
      prev.program ? { ...prev, program: updater(prev.program) } : prev,
    );
  }, []);

  useEffect(() => {
    if (!programId) return undefined;
    lastServerNowRef.current = 0;

    const close = openEventStream(getProgramStreamUrl(programId), {
      auth: true,
      onStatusChange: setConnection,
      onEvent: (event, data) => {
        if (event === "snapshot" || event === "update") {
          apply(data);
        } else if (event === "removed") {
          setState((prev) => ({ ...prev, phase: "removed" }));
          closeStreamRef.current?.();
        } else if (event === "forbidden") {
          setState((prev) => ({ ...prev, phase: "forbidden" }));
          closeStreamRef.current?.();
        } else if (
          event === "http-error" &&
          UNAVAILABLE_STATUSES.has(data?.status)
        ) {
          setState((prev) => ({
            ...prev,
            phase: UNAVAILABLE_STATUSES.get(data.status),
          }));
          closeStreamRef.current?.();
        }
      },
    });
    closeStreamRef.current = close;
    return close;
  }, [programId, apply]);

  return { ...state, serverOffsetMs, connection, apply, applyLocal };
}
