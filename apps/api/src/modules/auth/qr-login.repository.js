import { prisma } from "../../config/database.js";
import { sessionCredentialSelect } from "../../shared/auth/session.js";

const requestSelect = { id: true, userAgent: true, credentialId: true, expiresAt: true };

export const qrLoginRepository = {
  async create({ codeHash, pollTokenHash, userAgent, expiresAt }, now = new Date()) {
    await prisma.$transaction([
      prisma.qrLoginRequest.deleteMany({ where: { expiresAt: { lte: now } } }),
      prisma.qrLoginRequest.create({ data: { codeHash, pollTokenHash, userAgent, expiresAt }, select: { id: true } }),
    ]);
  },

  findByCodeHash(codeHash) {
    return prisma.qrLoginRequest.findUnique({ where: { codeHash }, select: requestSelect });
  },

  findByPollTokenHash(pollTokenHash) {
    return prisma.qrLoginRequest.findUnique({
      where: { pollTokenHash },
      select: { ...requestSelect, credential: { select: sessionCredentialSelect } },
    });
  },

  async approve(id, credentialId, now = new Date()) {
    const { count } = await prisma.qrLoginRequest.updateMany({
      where: { id, credentialId: null, expiresAt: { gt: now } },
      data: { credentialId, approvedAt: now },
    });
    return count === 1;
  },

  async consume(id) {
    const { count } = await prisma.qrLoginRequest.deleteMany({ where: { id, credentialId: { not: null } } });
    return count === 1;
  },

  async deleteExpired(now = new Date()) {
    const { count } = await prisma.qrLoginRequest.deleteMany({ where: { expiresAt: { lte: now } } });
    return count;
  },
};
