import { prisma } from "../../config/database.js";

const blockSelect = {
  id: true,
  liturgyId: true,
  position: true,
  title: true,
  durationSeconds: true,
  responsible: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
};

const liturgyInclude = {
  blocks: {
    select: blockSelect,
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  },
};

const scheduleWithLiturgySelect = {
  id: true,
  name: true,
  description: true,
  scheduleAt: true,
  department: { select: { id: true, name: true, hasLiturgy: true } },
  liturgy: { include: liturgyInclude },
};

export const liturgyRepository = {
  async findLiturgyDepartment() {
    return prisma.department.findFirst({
      where: { hasLiturgy: true },
      select: { id: true, name: true, hasLiturgy: true },
    });
  },

  async listSchedulesForLiturgy(departmentId, { from, onlyPublished = false } = {}) {
    return prisma.schedule.findMany({
      where: {
        departmentId,
        ...(from ? { scheduleAt: { gte: from } } : {}),
        ...(onlyPublished ? { liturgy: { is: { published: true } } } : {}),
      },
      select: scheduleWithLiturgySelect,
      orderBy: { scheduleAt: "asc" },
    });
  },

  async listPublicLiturgies({ from } = {}) {
    return prisma.schedule.findMany({
      where: {
        department: { hasLiturgy: true },
        ...(from ? { scheduleAt: { gte: from } } : {}),
        liturgy: { is: { published: true } },
      },
      select: {
        id: true,
        name: true,
        description: true,
        scheduleAt: true,
        liturgy: { include: liturgyInclude },
      },
      orderBy: { scheduleAt: "asc" },
    });
  },

  async findScheduleWithLiturgy(scheduleId) {
    return prisma.schedule.findUnique({
      where: { id: scheduleId },
      select: scheduleWithLiturgySelect,
    });
  },

  async ensureLiturgy(scheduleId) {
    return prisma.liturgy.upsert({
      where: { scheduleId },
      update: {},
      create: { scheduleId },
      include: liturgyInclude,
    });
  },

  async updateLiturgy(liturgyId, data) {
    return prisma.liturgy.update({
      where: { id: liturgyId },
      data,
      include: liturgyInclude,
    });
  },

  async createBlock(liturgyId, data) {
    const agg = await prisma.liturgyBlock.aggregate({
      where: { liturgyId },
      _max: { position: true },
    });
    const nextPosition = (agg._max.position ?? -1) + 1;

    await prisma.liturgyBlock.create({
      data: {
        liturgyId,
        position: nextPosition,
        ...data,
      },
    });

    return prisma.liturgy.findUnique({
      where: { id: liturgyId },
      include: liturgyInclude,
    });
  },

  async findBlockById(blockId) {
    return prisma.liturgyBlock.findUnique({
      where: { id: blockId },
      select: blockSelect,
    });
  },

  async updateBlock(liturgyId, blockId, data) {
    await prisma.liturgyBlock.update({
      where: { id: blockId },
      data,
    });

    return prisma.liturgy.findUnique({
      where: { id: liturgyId },
      include: liturgyInclude,
    });
  },

  async deleteBlock(liturgyId, blockId) {
    await prisma.liturgyBlock.delete({ where: { id: blockId } });
    return prisma.liturgy.findUnique({
      where: { id: liturgyId },
      include: liturgyInclude,
    });
  },

  async reorderBlocks(liturgyId, blockIds) {
    await prisma.$transaction(
      blockIds.map((id, index) =>
        prisma.liturgyBlock.update({
          where: { id },
          data: { position: index },
        }),
      ),
    );

    return prisma.liturgy.findUnique({
      where: { id: liturgyId },
      include: liturgyInclude,
    });
  },
};
