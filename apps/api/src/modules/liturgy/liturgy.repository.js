import { Prisma } from "@prisma/client";
import { prisma } from "../../config/database.js";

const normalizeLiturgyPatch = (data) =>
  "lastTransition" in data && data.lastTransition === null ? { ...data, lastTransition: Prisma.DbNull } : data;

const blockSelect = {
  id: true,
  liturgyId: true,
  position: true,
  title: true,
  durationSeconds: true,
  elapsedSeconds: true,
  varianceSeconds: true,
  responsible: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
};

export const programInclude = {
  agendaEvent: { select: { id: true, name: true, startsAt: true, endsAt: true } },
  returnScreen: { select: { id: true, name: true } },
  viewers: { select: { credentialId: true } },
  _count: { select: { runs: true } },
  blocks: {
    select: blockSelect,
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  },
};

const runBlockSelect = {
  id: true,
  position: true,
  title: true,
  durationSeconds: true,
  varianceSeconds: true,
  responsible: true,
  notes: true,
};

const runInclude = { blocks: { select: runBlockSelect, orderBy: { position: "asc" } } };

export const relevantProgramsWhere = (since) => ({
  OR: [
    { timerStatus: { in: ["RUNNING", "PAUSED"] } },
    { endsAt: { gte: since } },
    { finishedAt: { gte: since } },
    { agendaEvent: { is: { endsAt: { gte: since } } } },
  ],
});

export const screenWithProgramsInclude = (since) => ({
  liturgies: { where: relevantProgramsWhere(since), include: programInclude },
});

const findProgram = (id, client = prisma) => client.liturgy.findUnique({ where: { id }, include: programInclude });

const findScreenWithPrograms = (id, since, client = prisma) =>
  client.returnScreen.findUnique({ where: { id }, include: screenWithProgramsInclude(since) });

const scopedRepository = (client) => ({
  findScreenWithPrograms: (id, since) => findScreenWithPrograms(id, since, client),
  createProgram: (data) => client.liturgy.create({ data, include: programInclude }),
  updateProgram: (id, data) =>
    client.liturgy.update({ where: { id }, data: normalizeLiturgyPatch(data), include: programInclude }),
});

export const liturgyRepository = {
  ...scopedRepository(prisma),

  async findAccessDepartments() {
    return prisma.department.findMany({
      where: { OR: [{ hasLiturgy: true }, { hasReturnScreens: true }] },
      select: { id: true, name: true, hasLiturgy: true, hasReturnScreens: true },
    });
  },

  async listPrograms({ since, viewerId = null }) {
    return prisma.liturgy.findMany({
      where: {
        ...relevantProgramsWhere(since),
        ...(viewerId ? { viewers: { some: { credentialId: viewerId } } } : {}),
      },
      include: programInclude,
      orderBy: { startsAt: "asc" },
    });
  },

  findProgram: (id) => findProgram(id),

  async listAutoAdvancing() {
    return prisma.liturgy.findMany({ where: { autoAdvance: true, timerStatus: "RUNNING" }, include: programInclude });
  },

  async listAgendaOptions({ from, endsAfter, limit }) {
    return prisma.agendaEvent.findMany({
      where: { startsAt: { gte: from }, endsAt: { gt: endsAfter }, liturgy: { is: null } },
      select: { id: true, name: true, startsAt: true, endsAt: true, location: true, published: true },
      orderBy: { startsAt: "asc" },
      take: limit,
    });
  },

  async findAgendaEvent(id) {
    return prisma.agendaEvent.findUnique({
      where: { id },
      select: { id: true, name: true, startsAt: true, endsAt: true, liturgy: { select: { id: true } } },
    });
  },

  async listScreensWithPrograms(since) {
    return prisma.returnScreen.findMany({ include: screenWithProgramsInclude(since) });
  },

  withScreenLock(screenId, work) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "return_screen" WHERE "id" = ${screenId}::uuid FOR UPDATE`;
      return work(scopedRepository(tx));
    });
  },

  async deleteProgram(id) {
    await prisma.liturgy.delete({ where: { id } });
  },

  async listEndedPrograms(endedBefore) {
    return prisma.liturgy.findMany({
      where: {
        timerStatus: { notIn: ["RUNNING", "PAUSED"] },
        OR: [{ endsAt: { lte: endedBefore } }, { agendaEvent: { is: { endsAt: { lte: endedBefore } } } }],
      },
      include: programInclude,
    });
  },

  async deleteEndedProgram(id, { expectedRevision }) {
    const { count } = await prisma.liturgy.deleteMany({ where: { id, controlRevision: expectedRevision } });
    return count > 0;
  },

  async updateProgramTimer(id, data, { blockChanges = [], expectedRevision }) {
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.liturgy.updateMany({
        where: { id, controlRevision: expectedRevision },
        data: { ...normalizeLiturgyPatch(data), controlRevision: { increment: 1 } },
      });
      if (count === 0) return null;
      for (const { blockId, varianceSeconds, elapsedSeconds } of blockChanges) {
        await tx.liturgyBlock.update({
          where: { id: blockId },
          data: { varianceSeconds, elapsedSeconds },
        });
      }
      return findProgram(id, tx);
    });
  },

  async finishProgram(id, { data, run, expectedRevision }) {
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.liturgy.updateMany({
        where: { id, controlRevision: expectedRevision },
        data: { ...normalizeLiturgyPatch(data), controlRevision: { increment: 1 } },
      });
      if (count === 0) return null;
      const { blocks, ...period } = run;
      await tx.liturgyRun.create({ data: { liturgyId: id, ...period, blocks: { create: blocks } } });
      await tx.liturgyBlock.deleteMany({ where: { liturgyId: id } });
      return findProgram(id, tx);
    });
  },

  async listRuns(liturgyId) {
    return prisma.liturgyRun.findMany({ where: { liturgyId }, include: runInclude, orderBy: { startedAt: "desc" } });
  },

  async findRun(liturgyId, runId) {
    return prisma.liturgyRun.findFirst({ where: { id: runId, liturgyId }, include: runInclude });
  },

  async replaceBlocks(liturgyId, blocks, { expectedRevision }) {
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.liturgy.updateMany({
        where: { id: liturgyId, controlRevision: expectedRevision },
        data: { controlRevision: { increment: 1 } },
      });
      if (count === 0) return null;
      await tx.liturgyBlock.deleteMany({ where: { liturgyId } });
      await tx.liturgyBlock.createMany({ data: blocks.map((block) => ({ liturgyId, ...block })) });
      return findProgram(liturgyId, tx);
    });
  },

  async appendBlocks(liturgyId, blocks, { expectedRevision }) {
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.liturgy.updateMany({
        where: { id: liturgyId, controlRevision: expectedRevision },
        data: { controlRevision: { increment: 1 } },
      });
      if (count === 0) return null;
      const agg = await tx.liturgyBlock.aggregate({
        where: { liturgyId },
        _max: { position: true },
      });
      const startPosition = (agg._max.position ?? -1) + 1;
      await tx.liturgyBlock.createMany({
        data: blocks.map((block, index) => ({ liturgyId, ...block, position: startPosition + index })),
      });
      return findProgram(liturgyId, tx);
    });
  },

  async createBlock(liturgyId, data) {
    const agg = await prisma.liturgyBlock.aggregate({
      where: { liturgyId },
      _max: { position: true },
    });
    const nextPosition = (agg._max.position ?? -1) + 1;

    await prisma.liturgyBlock.create({
      data: { liturgyId, position: nextPosition, ...data },
    });

    return findProgram(liturgyId);
  },

  async findBlockById(blockId) {
    return prisma.liturgyBlock.findUnique({ where: { id: blockId }, select: blockSelect });
  },

  async updateBlock(liturgyId, blockId, data) {
    await prisma.liturgyBlock.update({ where: { id: blockId }, data });
    return findProgram(liturgyId);
  },

  async deleteBlock(liturgyId, blockId) {
    await prisma.liturgyBlock.delete({ where: { id: blockId } });
    return findProgram(liturgyId);
  },

  async reorderBlocks(liturgyId, blockIds, { expectedRevision }) {
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.liturgy.updateMany({
        where: { id: liturgyId, controlRevision: expectedRevision },
        data: { lastTransition: Prisma.DbNull, controlRevision: { increment: 1 } },
      });
      if (count === 0) return null;
      for (const [position, id] of blockIds.entries()) {
        await tx.liturgyBlock.update({ where: { id }, data: { position } });
      }
      return findProgram(liturgyId, tx);
    });
  },

  async listViewerCandidates() {
    const rows = await prisma.credential.findMany({
      where: {
        status: "ACTIVE",
        role: { notIn: ["DEVELOPER", "ADMINISTRATOR"] },
      },
      select: {
        id: true,
        name: true,
        username: true,
        role: true,
        departments: {
          where: { pending: false },
          select: { department: { select: { id: true, name: true, hasLiturgy: true } } },
        },
      },
      orderBy: { name: "asc" },
    });

    return rows.map((row) => ({ ...row, departments: row.departments.map((d) => d.department) }));
  },

  async findActiveCredential(credentialId) {
    return prisma.credential.findFirst({
      where: { id: credentialId, status: "ACTIVE" },
      select: { id: true, name: true, username: true, role: true },
    });
  },

  async findPresenceProfile(credentialId) {
    const row = await prisma.credential.findFirst({
      where: { id: credentialId, status: "ACTIVE" },
      select: {
        id: true,
        name: true,
        username: true,
        role: true,
        departments: {
          where: { pending: false },
          select: { department: { select: { id: true, name: true } } },
        },
      },
    });
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      username: row.username,
      role: row.role,
      departments: row.departments.map((item) => item.department),
    };
  },

  async addViewer(liturgyId, credentialId) {
    await prisma.liturgyViewer.upsert({
      where: { liturgyId_credentialId: { liturgyId, credentialId } },
      create: { liturgyId, credentialId },
      update: {},
    });
  },

  async removeViewer(liturgyId, credentialId) {
    await prisma.liturgyViewer.deleteMany({ where: { liturgyId, credentialId } });
  },
};
