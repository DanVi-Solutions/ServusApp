import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "../../config/env.js";

const CIPHER_PREFIX = "v1";
export const CHECK_IN_QR_PREFIX = "SERVUS:CI:";

const deriveEncryptionKey = () =>
  createHash("sha256")
    .update(`servus:check-in-qr-key:${String(env.CREDENTIAL_NUMBER_SECRET)}`)
    .digest();

export function generateCheckInQrCode() {
  return `${CHECK_IN_QR_PREFIX}${randomBytes(16).toString("base64url")}`;
}

export function hashCheckInQrCode(code) {
  const normalized = String(code ?? "").trim();
  return createHmac("sha256", env.CREDENTIAL_NUMBER_SECRET)
    .update(`servus:check-in-qr:${normalized}`)
    .digest("hex");
}

export function encryptCheckInQrCode(plaintext) {
  const value = String(plaintext ?? "");
  if (!value) return null;

  const key = deriveEncryptionKey();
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

export function decryptCheckInQrCode(payload) {
  if (!payload || typeof payload !== "string") return null;
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== CIPHER_PREFIX) return null;

  try {
    const key = deriveEncryptionKey();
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

export function matchesCheckInQrCode(candidateCode, expectedHash) {
  const normalized = String(candidateCode ?? "").trim();
  if (!normalized || !expectedHash || typeof expectedHash !== "string") {
    return false;
  }

  const actualHash = hashCheckInQrCode(normalized);
  const actualBuf = Buffer.from(actualHash, "hex");
  const expectedBuf = Buffer.from(expectedHash, "hex");

  if (actualBuf.length === 0 || actualBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(actualBuf, expectedBuf);
}
