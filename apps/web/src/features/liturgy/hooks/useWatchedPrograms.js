"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { openEventStream } from "@/lib/eventStream";
import { getWatchingStreamUrl } from "../services/liturgyService";
import { computeServerOffsetMs } from "./useLiturgyTimer";

const STOP_STATUSES = new Set([403, 404]);

const byStartTime = (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt);

function withoutProgram(programsById, id) {
  if (!programsById.has(id)) return programsById;
  const next = new Map(programsById);
  next.delete(id);
  return next;
}

export function useWatchedPrograms() {
  const [programsById, setProgramsById] = useState(() => new Map());
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const closeStreamRef = useRef(null);

  useEffect(() => {
    const stop = () => {
      closeStreamRef.current?.();
      setProgramsById(new Map());
    };

    closeStreamRef.current = openEventStream(getWatchingStreamUrl(), {
      auth: true,
      onEvent: (event, data) => {
        if (event === "http-error") {
          if (STOP_STATUSES.has(data?.status)) stop();
          return;
        }
        if (!data) return;
        if (data.serverNow) {
          setServerOffsetMs(computeServerOffsetMs(data.serverNow));
        }
        if (event === "snapshot") {
          setProgramsById(
            new Map(data.items.map((program) => [program.id, program])),
          );
        } else if (event === "update" && data.program) {
          setProgramsById((current) =>
            new Map(current).set(data.program.id, data.program),
          );
        } else if (event === "removed") {
          setProgramsById((current) => withoutProgram(current, data.id));
        }
      },
    });

    return () => closeStreamRef.current?.();
  }, []);

  const programs = useMemo(
    () => [...programsById.values()].sort(byStartTime),
    [programsById],
  );

  return { programs, serverOffsetMs };
}
