"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { openEventStream } from "@/lib/eventStream";
import { getProgramStreamUrl } from "../services/liturgyService";
import { computeServerOffsetMs } from "./useLiturgyTimer";

const UNAVAILABLE_STATUSES = new Map([
  [403, "forbidden"],
  [404, "missing"],
]);

const EMPTY_CONTROLLERS = [];

export function useProgramLive(programId) {
  const [state, setState] = useState({
    phase: "loading",
    program: null,
    canManage: false,
  });
  const [presence, setPresence] = useState({
    programId,
    controllers: EMPTY_CONTROLLERS,
  });
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [connection, setConnection] = useState("connecting");
  const lastServerNowRef = useRef(0);
  const closeStreamRef = useRef(null);
  const storeSnapshotRef = useRef({
    controllers: EMPTY_CONTROLLERS,
    connection: "connecting",
  });
  const storeListenersRef = useRef(new Set());

  const publishStore = useCallback((nextPartial) => {
    const current = storeSnapshotRef.current;
    const nextControllers =
      nextPartial.controllers !== undefined
        ? nextPartial.controllers
        : current.controllers;
    const nextConnection =
      nextPartial.connection !== undefined
        ? nextPartial.connection
        : current.connection;
    if (
      nextControllers === current.controllers &&
      nextConnection === current.connection
    ) {
      return;
    }
    storeSnapshotRef.current = {
      controllers: nextControllers,
      connection: nextConnection,
    };
    for (const listener of storeListenersRef.current) {
      listener();
    }
  }, []);

  const presenceStore = useMemo(
    () => ({
      getSnapshot: () => storeSnapshotRef.current,
      subscribe: (listener) => {
        storeListenersRef.current.add(listener);
        return () => {
          storeListenersRef.current.delete(listener);
        };
      },
    }),
    [],
  );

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

    const updateControllers = (controllers) => {
      const next = Array.isArray(controllers) ? controllers : EMPTY_CONTROLLERS;
      setPresence({ programId, controllers: next });
      publishStore({ controllers: next });
    };

    const close = openEventStream(getProgramStreamUrl(programId), {
      auth: true,
      onStatusChange: (status) => {
        setConnection(status);
        publishStore({ connection: status });
      },
      onEvent: (event, data) => {
        if (event === "snapshot") {
          apply(data);
          updateControllers(data?.activeControllers);
        } else if (event === "update") {
          apply(data);
        } else if (event === "presence") {
          updateControllers(data?.controllers);
        } else if (event === "removed") {
          setState((prev) => ({ ...prev, phase: "removed" }));
          updateControllers(EMPTY_CONTROLLERS);
          closeStreamRef.current?.();
        } else if (event === "forbidden") {
          setState((prev) => ({ ...prev, phase: "forbidden" }));
          updateControllers(EMPTY_CONTROLLERS);
          closeStreamRef.current?.();
        } else if (
          event === "http-error" &&
          UNAVAILABLE_STATUSES.has(data?.status)
        ) {
          setState((prev) => ({
            ...prev,
            phase: UNAVAILABLE_STATUSES.get(data.status),
          }));
          updateControllers(EMPTY_CONTROLLERS);
          closeStreamRef.current?.();
        }
      },
    });
    closeStreamRef.current = close;
    return () => {
      close();
      publishStore({ controllers: EMPTY_CONTROLLERS });
    };
  }, [programId, apply, publishStore]);

  const activeControllers =
    presence.programId === programId ? presence.controllers : EMPTY_CONTROLLERS;

  return {
    ...state,
    activeControllers,
    presenceStore,
    serverOffsetMs,
    connection,
    apply,
    applyLocal,
  };
}
