import { isDeveloper } from "../../shared/auth/roles.js";
import { openEventStream } from "../../shared/http/eventStream.js";
import { WATCH_CHANNEL, programChannel, publish as publishEvent, subscribe } from "./liturgy.events.js";
import { controlPresence } from "./liturgy.presence.js";
import { liturgyService } from "./liturgy.service.js";
import { toViewerProgram } from "./liturgy.state.js";

const isStreamClosed = (req, res) =>
  Boolean(req.destroyed || req.socket?.destroyed || res.destroyed || res.writableEnded);

const fallbackProfile = (auth) => ({
  id: auth.id,
  name: auth.name ?? "",
  username: auth.username ?? null,
  role: auth.role,
  departments: [],
});

export function createLiturgyController(
  service = liturgyService,
  { presence = controlPresence, publish = publishEvent, now = () => new Date() } = {},
) {
  return {
    async list(req, res) {
      res.json(await service.list(req.auth));
    },

    async listAgendaOptions(req, res) {
      res.json(await service.listAgendaOptions(req.auth));
    },

    async create(req, res) {
      res.status(201).json(await service.create(req.auth, req.body));
    },

    async getById(req, res) {
      res.json(await service.getById(req.auth, req.params.id));
    },

    async stream(req, res) {
      const snapshot = await service.getById(req.auth, req.params.id);
      const programId = req.params.id;
      const channel = programChannel(programId);

      if (snapshot.canManage) {
        const isDev = isDeveloper(req.auth);
        const profile = isDev ? null : ((await service.getPresenceProfile?.(req.auth)) ?? fallbackProfile(req.auth));
        const stream = openEventStream(req, res);
        if (isStreamClosed(req, res)) {
          stream.end();
          return;
        }

        const joined = isDev ? null : presence.join(programId, profile);
        const activeControllers = joined ? joined.controllers : presence.list(programId);
        stream.send("snapshot", {
          ...snapshot,
          activeControllers,
        });

        if (joined?.changed) {
          publish(channel, "presence", {
            controllers: joined.controllers,
            serverNow: now().toISOString(),
          });
        }

        const unsubscribe = subscribe(channel, (event, payload) => {
          if (event === "presence") {
            stream.send("presence", {
              controllers: payload.controllers,
              serverNow: payload.serverNow,
            });
            return;
          }
          if (event !== "update") {
            stream.send(event, payload);
            if (event === "removed") stream.end();
            return;
          }
          const update = { ...payload };
          delete update.viewerIds;
          stream.send(event, update);
        });

        stream.onClose(() => {
          unsubscribe();
          if (!joined) return;
          const left = joined.leave();
          if (left.changed) {
            publish(channel, "presence", {
              controllers: left.controllers,
              serverNow: now().toISOString(),
            });
          }
        });
        return;
      }

      const stream = openEventStream(req, res);
      stream.send("snapshot", snapshot);

      const unsubscribe = subscribe(channel, (event, payload) => {
        if (event === "presence") return;
        if (event !== "update") {
          stream.send(event, payload);
          if (event === "removed") stream.end();
          return;
        }
        const { viewerIds = [], ...update } = payload;
        if (viewerIds.includes(req.auth.id)) {
          stream.send(event, { ...update, program: toViewerProgram(update.program) });
        } else {
          stream.send("forbidden", { id: programId, serverNow: update.serverNow });
          stream.end();
        }
      });
      stream.onClose(unsubscribe);
    },

    async watch(req, res) {
      const snapshot = await service.listWatching(req.auth);
      const stream = openEventStream(req, res);
      stream.send("snapshot", snapshot);

      const watching = new Set(snapshot.items.map((program) => program.id));
      const unsubscribe = subscribe(WATCH_CHANNEL, (event, payload) => {
        if (event === "update") {
          const { program, viewerIds = [], serverNow } = payload;
          if (program.status === "LIVE" && (snapshot.canManage || viewerIds.includes(req.auth.id))) {
            watching.add(program.id);
            stream.send("update", { program: snapshot.canManage ? program : toViewerProgram(program), serverNow });
            return;
          }
        }
        const id = payload.id ?? payload.program?.id;
        if (watching.delete(id)) stream.send("removed", { id, serverNow: payload.serverNow });
      });
      stream.onClose(unsubscribe);
    },

    async update(req, res) {
      res.json(await service.update(req.auth, req.params.id, req.body));
    },

    async remove(req, res) {
      await service.remove(req.auth, req.params.id);
      res.status(204).end();
    },

    async listViewers(req, res) {
      res.json(await service.listViewers(req.auth, req.params.id));
    },

    async setViewerAccess(req, res) {
      res.json(await service.setViewerAccess(req.auth, req.params.id, req.params.credentialId, req.body));
    },

    async createBlock(req, res) {
      res.status(201).json(await service.createBlock(req.auth, req.params.id, req.body));
    },

    async updateBlock(req, res) {
      res.json(await service.updateBlock(req.auth, req.params.id, req.params.blockId, req.body));
    },

    async deleteBlock(req, res) {
      res.json(await service.deleteBlock(req.auth, req.params.id, req.params.blockId));
    },

    async reorderBlocks(req, res) {
      res.json(await service.reorderBlocks(req.auth, req.params.id, req.body));
    },

    async copyBlocks(req, res) {
      res.json(await service.copyBlocks(req.auth, req.params.id, req.body));
    },

    async controlTimer(req, res) {
      res.json(await service.controlTimer(req.auth, req.params.id, req.body));
    },

    async listHistory(req, res) {
      res.json(await service.listHistory(req.auth, req.params.id));
    },

    async copyRun(req, res) {
      res.json(await service.copyRun(req.auth, req.params.id, req.params.runId));
    },

    async sendNotice(req, res) {
      res.json(await service.sendNotice(req.auth, req.params.id, req.body));
    },

    async clearNotice(req, res) {
      res.json(await service.clearNotice(req.auth, req.params.id));
    },
  };
}
