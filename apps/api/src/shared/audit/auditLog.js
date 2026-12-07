import { env } from "../../config/env.js";

export function createAuditLogger({
  write = (line) => console.info(line),
  enabled = () => env.NODE_ENV !== "test",
} = {}) {
  return {
    record(event, details = {}) {
      if (!enabled()) return;
      write(
        JSON.stringify({
          audit: true,
          ts: new Date().toISOString(),
          event,
          ...details,
        }),
      );
    },
  };
}

export const auditLog = createAuditLogger();
