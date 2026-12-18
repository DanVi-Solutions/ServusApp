import { openEventStream } from "../../shared/http/eventStream.js";
import { WATCH_CHANNEL, programChannel, subscribe } from "./liturgy.events.js";
import { liturgyService } from "./liturgy.service.js";
import { toViewerProgram } from "./liturgy.state.js";

export function createLiturgyController(service = liturgyService) {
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
      const stream = openEventStream(req, res);
      stream.send("snapshot", snapshot);

      const unsubscribe = subscribe(programChannel(req.params.id), (event, payload) => {
        if (event !== "update") {
          stream.send(event, payload);
          if (event === "removed") stream.end();
          return;
        }
        const { viewerIds = [], ...update } = payload;
        if (snapshot.canManage) {
          stream.send(event, update);
        } else if (viewerIds.includes(req.auth.id)) {
          stream.send(event, { ...update, program: toViewerProgram(update.program) });
        } else {
          stream.send("forbidden", { id: req.params.id, serverNow: update.serverNow });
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
