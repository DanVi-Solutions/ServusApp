import { randomBytes } from "node:crypto";
import { AppError } from "../../shared/errors/AppError.js";
import { isPrismaError } from "../../shared/errors/prismaErrors.js";
import { publish as publishEvent, screenChannel, subscriberCount } from "../liturgy/liturgy.events.js";
import {
  assertCanListReturnScreens,
  assertCanManageReturnScreens,
  canManageReturnScreens,
  liturgyDepartmentOf,
} from "../liturgy/liturgy.policy.js";
import { liturgyRepository } from "../liturgy/liturgy.repository.js";
import { currentProgramOf, programNameOf, toScreenFeed, toScreenSummary } from "../liturgy/liturgy.state.js";
import { returnScreensRepository } from "./return-screens.repository.js";

const generateToken = () => randomBytes(24).toString("base64url");
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function createReturnScreensService({
  repository = returnScreensRepository,
  accessRepository = liturgyRepository,
  now = () => new Date(),
  publish = publishEvent,
  createToken = generateToken,
  countDisplays = subscriberCount,
} = {}) {
  const summarize = (screen, nowDate) => ({
    ...toScreenSummary(screen, nowDate),
    connectedDisplays: countDisplays(screenChannel(screen.id)),
  });

  const since = (nowDate) => new Date(nowDate.getTime() - ONE_DAY_MS);

  async function assertManage(auth) {
    assertCanManageReturnScreens(auth, await accessRepository.findAccessDepartments());
  }

  async function findOrThrow(id) {
    const screen = await repository.findById(id, since(now()));
    if (!screen) throw AppError.notFound("Tela de retorno não encontrada");
    return screen;
  }

  async function translateNameConflict(operation) {
    try {
      return await operation();
    } catch (error) {
      if (isPrismaError(error, "P2002") && !JSON.stringify(error.meta ?? {}).includes("token")) {
        throw AppError.conflict("Já existe uma tela de retorno com esse nome");
      }
      throw error;
    }
  }

  return {
    async list(auth) {
      const accessDepartments = await accessRepository.findAccessDepartments();
      assertCanListReturnScreens(auth, accessDepartments);
      const nowDate = now();
      const rows = await repository.list(since(nowDate));
      return {
        canManage: canManageReturnScreens(auth, accessDepartments),
        hasLiturgyDepartment: Boolean(liturgyDepartmentOf(accessDepartments)),
        items: rows.map((row) => summarize(row, nowDate)),
        serverNow: nowDate.toISOString(),
      };
    },

    async create(auth, { name }) {
      await assertManage(auth);
      const nowDate = now();
      const created = await translateNameConflict(() => repository.create({ name, token: createToken() }, since(nowDate)));
      return summarize(created, nowDate);
    },

    async update(auth, id, { name }) {
      await assertManage(auth);
      await findOrThrow(id);
      const nowDate = now();
      const updated = await translateNameConflict(() => repository.update(id, { name }, since(nowDate)));
      publish(screenChannel(updated.id), "update", toScreenFeed(updated, nowDate));
      return summarize(updated, nowDate);
    },

    async remove(auth, id) {
      await assertManage(auth);
      const screen = await findOrThrow(id);
      const holder = currentProgramOf(screen.liturgies, now());
      if (holder) {
        throw AppError.conflict(
          `A tela está em uso por "${programNameOf(holder)}". Libere a tela na programação antes de excluí-la.`,
        );
      }
      await repository.delete(id);
      publish(screenChannel(id), "removed", { serverNow: now().toISOString() });
    },

    async getFeedByToken(token) {
      const nowDate = now();
      const screen = await repository.findByToken(token, since(nowDate));
      if (!screen) throw AppError.notFound("Tela de retorno não encontrada. Confira o link configurado.");
      return { screenId: screen.id, feed: toScreenFeed(screen, nowDate) };
    },
  };
}

export const returnScreensService = createReturnScreensService();
