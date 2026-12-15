import { prisma } from "../../config/database.js";
import {
  decryptCheckInQrCode,
  encryptCheckInQrCode,
  generateCheckInQrCode,
  hashCheckInQrCode,
} from "./check-in-qr.js";

const DEFAULT_ID = "default";
const CACHE_TTL_MS = 2000;

let cachedConfig = null;
let cachedAt = 0;

function isTestEnv() {
  return process.env.NODE_ENV === "test";
}

function toConfig(row) {
  return {
    maintenanceMode: Boolean(row?.maintenanceMode),
    updatedAt: row?.updatedAt ?? null,
  };
}

export const systemRepository = {
  async getConfig() {
    const now = Date.now();
    if (!isTestEnv() && cachedConfig && now - cachedAt < CACHE_TTL_MS) {
      return cachedConfig;
    }

    const row = await prisma.systemConfig.findUnique({
      where: { id: DEFAULT_ID },
      select: { maintenanceMode: true, updatedAt: true },
    });

    const config = toConfig(row);
    if (!isTestEnv()) {
      cachedConfig = config;
      cachedAt = now;
    }
    return config;
  },

  async setMaintenanceMode(maintenanceMode) {
    const row = await prisma.systemConfig.upsert({
      where: { id: DEFAULT_ID },
      create: { id: DEFAULT_ID, maintenanceMode },
      update: { maintenanceMode },
      select: { maintenanceMode: true, updatedAt: true },
    });

    const config = toConfig(row);
    if (!isTestEnv()) {
      cachedConfig = config;
      cachedAt = Date.now();
    } else {
      cachedConfig = null;
      cachedAt = 0;
    }
    return config;
  },

  async ensureCheckInQrCode() {
    const select = {
      checkInCodeHash: true,
      checkInCodeEncrypted: true,
      checkInCodeUpdatedAt: true,
    };

    const existing = await prisma.systemConfig.findUnique({
      where: { id: DEFAULT_ID },
      select,
    });

    if (existing?.checkInCodeHash && existing?.checkInCodeEncrypted) {
      const decrypted = decryptCheckInQrCode(existing.checkInCodeEncrypted);
      if (decrypted) {
        return {
          code: decrypted,
          hash: existing.checkInCodeHash,
          updatedAt: existing.checkInCodeUpdatedAt ?? null,
          created: false,
        };
      }
    }

    const code = generateCheckInQrCode();
    const hash = hashCheckInQrCode(code);
    const encrypted = encryptCheckInQrCode(code);
    const now = new Date();

    await prisma.systemConfig.upsert({
      where: { id: DEFAULT_ID },
      create: {
        id: DEFAULT_ID,
        checkInCodeHash: hash,
        checkInCodeEncrypted: encrypted,
        checkInCodeUpdatedAt: now,
      },
      update: {},
    });

    await prisma.systemConfig.updateMany({
      where: { id: DEFAULT_ID, checkInCodeHash: null },
      data: {
        checkInCodeHash: hash,
        checkInCodeEncrypted: encrypted,
        checkInCodeUpdatedAt: now,
      },
    });

    const finalRow = await prisma.systemConfig.findUnique({
      where: { id: DEFAULT_ID },
      select,
    });

    return {
      code: decryptCheckInQrCode(finalRow?.checkInCodeEncrypted) ?? code,
      hash: finalRow?.checkInCodeHash ?? hash,
      updatedAt: finalRow?.checkInCodeUpdatedAt ?? now,
      created: finalRow?.checkInCodeHash === hash,
    };
  },

  async rotateCheckInQrCode() {
    const code = generateCheckInQrCode();
    const hash = hashCheckInQrCode(code);
    const encrypted = encryptCheckInQrCode(code);
    const now = new Date();

    const row = await prisma.systemConfig.upsert({
      where: { id: DEFAULT_ID },
      create: {
        id: DEFAULT_ID,
        checkInCodeHash: hash,
        checkInCodeEncrypted: encrypted,
        checkInCodeUpdatedAt: now,
      },
      update: {
        checkInCodeHash: hash,
        checkInCodeEncrypted: encrypted,
        checkInCodeUpdatedAt: now,
      },
      select: { checkInCodeUpdatedAt: true },
    });

    return {
      code,
      updatedAt: row.checkInCodeUpdatedAt ?? now,
    };
  },
};
