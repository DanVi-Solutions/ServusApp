import { subscribeLiturgy } from "./liturgy.events.js";
import { liturgyService } from "./liturgy.service.js";

const HEARTBEAT_INTERVAL_MS = 25000;

export function createLiturgyController(service = liturgyService) {
  return {
    async listPublic(req, res) {
      res.json(await service.listPublic());
    },

    async getPublicByScheduleId(req, res) {
      res.json(await service.getPublicByScheduleId(req.params.scheduleId));
    },

    async streamPublic(req, res) {
      const { scheduleId } = req.params;
      const snapshot = await service.getPublicByScheduleId(scheduleId);

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      if (typeof res.flushHeaders === "function") {
        res.flushHeaders();
      }

      const sendEvent = (event, data) => {
        res.write(`event: ${event}\n`);
        res.write(`data: ${JSON.stringify(data)}\n\n`);
      };

      sendEvent("snapshot", snapshot);

      const unsubscribe = subscribeLiturgy(scheduleId, (payload) => {
        if (!payload?.liturgy?.published) {
          sendEvent("unpublished", { scheduleId, serverNow: payload?.serverNow ?? new Date().toISOString() });
          return;
        }
        sendEvent("update", payload);
      });

      const heartbeat = setInterval(() => {
        res.write(": ping\n\n");
      }, HEARTBEAT_INTERVAL_MS);

      req.on("close", () => {
        clearInterval(heartbeat);
        unsubscribe();
      });
    },

    async list(req, res) {
      res.json(await service.list(req.auth));
    },

    async listViewers(req, res) {
      res.json(await service.listViewers(req.auth));
    },

    async setViewerAccess(req, res) {
      res.json(await service.setViewerAccess(req.auth, req.params.credentialId, req.body));
    },

    async getByScheduleId(req, res) {
      res.json(await service.getByScheduleId(req.auth, req.params.scheduleId));
    },

    async updateSettings(req, res) {
      res.json(await service.updateSettings(req.auth, req.params.scheduleId, req.body));
    },

    async createBlock(req, res) {
      res.status(201).json(await service.createBlock(req.auth, req.params.scheduleId, req.body));
    },

    async updateBlock(req, res) {
      res.json(await service.updateBlock(req.auth, req.params.scheduleId, req.params.blockId, req.body));
    },

    async deleteBlock(req, res) {
      res.json(await service.deleteBlock(req.auth, req.params.scheduleId, req.params.blockId));
    },

    async reorderBlocks(req, res) {
      res.json(await service.reorderBlocks(req.auth, req.params.scheduleId, req.body));
    },

    async controlTimer(req, res) {
      res.json(await service.controlTimer(req.auth, req.params.scheduleId, req.body));
    },
  };
}
