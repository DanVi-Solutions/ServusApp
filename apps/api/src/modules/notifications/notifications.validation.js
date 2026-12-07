import { isIP } from "node:net";
import { z } from "zod";
import { uuidParam } from "../../shared/http/schemas.js";

const EXACT_PUSH_HOSTS = new Set([
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "push.services.mozilla.com",
  "web.push.apple.com",
]);

const PUSH_HOST_SUFFIXES = [
  ".push.services.mozilla.com",
  ".push.apple.com",
  ".notify.windows.com",
  ".push.samsungosp.com",
  ".push.opera.com",
];

export function isAllowedPushEndpoint(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== "443") return false;

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (!hostname || isIP(hostname) !== 0) return false;

  return (
    EXACT_PUSH_HOSTS.has(hostname) ||
    PUSH_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix) && hostname.length > suffix.length)
  );
}

export const idParams = z.object({ id: uuidParam("ID da notificação") });

export const listQuery = z.object({
  cursor: z.uuid("Cursor inválido").optional().meta({
    description: "Valor de `nextCursor` da página anterior. Omita para começar pelas mais recentes.",
  }),
  limit: z.coerce.number().int().min(1).max(50).default(20).meta({ description: "Itens por página (1 a 50)." }),
});

const endpoint = z
  .url("Endpoint inválido")
  .max(1024)
  .refine(isAllowedPushEndpoint, "O endpoint deve ser uma URL https:// de um serviço oficial de Web Push")
  .meta({ description: "`subscription.endpoint` devolvido pelo navegador em `pushManager.subscribe()`." });

export const subscriptionBody = z.object({
  endpoint,
  keys: z.object({
    p256dh: z.string().min(1).max(255).meta({ description: "`subscription.toJSON().keys.p256dh`" }),
    auth: z.string().min(1).max(255).meta({ description: "`subscription.toJSON().keys.auth`" }),
  }),
});

export const endpointBody = z.object({ endpoint });

export const endpointQuery = z.object({ endpoint });
