import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { env } from "../../config/env.js";

const CIPHER_PREFIX = "v1";
export const TEMPORARY_CREDENTIAL_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const deriveTempEncryptionKey = () =>
  createHash("sha256")
    .update(`servus:temp-credential-number:${String(env.CREDENTIAL_NUMBER_SECRET)}`)
    .digest();

export function hashCredentialNumber(credentialNumber) {
  return createHmac("sha256", env.CREDENTIAL_NUMBER_SECRET).update(credentialNumber).digest("hex");
}

export function temporaryCredentialExpiresAt(now = new Date()) {
  return new Date(now.getTime() + TEMPORARY_CREDENTIAL_TTL_MS);
}

export function encryptTemporaryCredentialNumber(plaintext) {
  const value = String(plaintext ?? "");
  if (!value) return null;

  const key = deriveTempEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [
    CIPHER_PREFIX,
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(":");
}

export function decryptTemporaryCredentialNumber(payload) {
  if (!payload || typeof payload !== "string") return null;
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== CIPHER_PREFIX) return null;

  try {
    const key = deriveTempEncryptionKey();
    const iv = Buffer.from(parts[1], "base64url");
    const tag = Buffer.from(parts[2], "base64url");
    const ciphertext = Buffer.from(parts[3], "base64url");

    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
