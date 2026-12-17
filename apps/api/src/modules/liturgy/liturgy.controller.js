import { openEventStream } from "../../shared/http/eventStream.js";
import { programChannel, subscribe } from "./liturgy.events.js";
import { liturgyService } from "./liturgy.service.js";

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
        stream.send(event, payload);
        if (event === "removed") stream.end();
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
