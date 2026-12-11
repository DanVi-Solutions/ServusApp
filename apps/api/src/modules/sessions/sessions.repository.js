import { prisma } from "../../config/database.js";
import { ROLES } from "../../shared/auth/roles.js";

const notExpired = () => ({ expiresAt: { gt: new Date() } });

export const sessionsRepository = {
  async isOpen(sessionId, credentialId) {
    const count = await prisma.refreshToken.count({ where: { id: sessionId, credentialId, ...notExpired() } });
    return count === 1;
  },

  listOpen(credentialId) {
    return prisma.refreshToken.findMany({
      where: { credentialId, ...notExpired() },
      select: { id: true, userAgent: true, startedAt: true, rotatedAt: true, expiresAt: true, primaryAt: true, deviceName: true },
      orderBy: { startedAt: "desc" },
    });
  },

  open(credentialId, { tokenHash, expiresAt, userAgent }, { maxDevices }) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "credential" WHERE "id" = ${credentialId}::uuid FOR UPDATE`;
      await tx.refreshToken.deleteMany({ where: { credentialId, expiresAt: { lte: new Date() } } });
      if (maxDevices !== null && (await tx.refreshToken.count({ where: { credentialId } })) >= maxDevices) {
        return null;
      }

      const session = await tx.refreshToken.create({
        data: { credentialId, tokenHash, expiresAt, userAgent },
        select: { id: true },
      });
      return session.id;
    });
  },

  makePrimary(sessionId, credentialId, now = new Date()) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "credential" WHERE "id" = ${credentialId}::uuid FOR UPDATE`;
      const { count } = await tx.refreshToken.updateMany({
        where: { id: sessionId, credentialId, expiresAt: { gt: now } },
        data: { primaryAt: now },
      });
      if (count !== 1) return false;
      await tx.refreshToken.updateMany({
        where: { credentialId, id: { not: sessionId } },
        data: { primaryAt: null },
      });
      return true;
    });
  },

  async rename(sessionId, credentialId, deviceName) {
    const { count } = await prisma.refreshToken.updateMany({
      where: { id: sessionId, credentialId, ...notExpired() },
      data: { deviceName },
    });
    return count === 1;
  },

  async end(sessionId, credentialId) {
    const { count } = await prisma.refreshToken.deleteMany({ where: { id: sessionId, credentialId } });
    return count === 1;
  },

  async endAll(credentialId, { except } = {}) {
    const { count } = await prisma.refreshToken.deleteMany({
      where: { credentialId, ...(except && { id: { not: except } }) },
    });
    return count;
  },

  async endAllExceptDevelopers() {
    const { count } = await prisma.refreshToken.deleteMany({
      where: { credential: { role: { not: ROLES.DEVELOPER } } },
    });
    return count;
  },

  async deleteExpired(now = new Date()) {
    const { count } = await prisma.refreshToken.deleteMany({ where: { expiresAt: { lte: now } } });
    return count;
  },
};
