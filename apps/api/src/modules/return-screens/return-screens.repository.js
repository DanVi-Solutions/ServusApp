import { prisma } from "../../config/database.js";
import { screenWithProgramsInclude } from "../liturgy/liturgy.repository.js";

export const returnScreensRepository = {
  async list(since) {
    return prisma.returnScreen.findMany({ include: screenWithProgramsInclude(since), orderBy: { name: "asc" } });
  },

  async findById(id, since) {
    return prisma.returnScreen.findUnique({ where: { id }, include: screenWithProgramsInclude(since) });
  },

  async findByToken(token, since) {
    return prisma.returnScreen.findUnique({ where: { token }, include: screenWithProgramsInclude(since) });
  },

  async create(data, since) {
    return prisma.returnScreen.create({ data, include: screenWithProgramsInclude(since) });
  },

  async update(id, data, since) {
    return prisma.returnScreen.update({ where: { id }, data, include: screenWithProgramsInclude(since) });
  },

  async delete(id) {
    await prisma.returnScreen.delete({ where: { id } });
  },
};
