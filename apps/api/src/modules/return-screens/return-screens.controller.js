import { openEventStream } from "../../shared/http/eventStream.js";
import { screenChannel, subscribe } from "../liturgy/liturgy.events.js";
import { returnScreensService } from "./return-screens.service.js";

export function createReturnScreensController(service = returnScreensService) {
  return {
    async list(req, res) {
      res.json(await service.list(req.auth));
    },

    async create(req, res) {
      res.status(201).json(await service.create(req.auth, req.body));
    },

    async update(req, res) {
      res.json(await service.update(req.auth, req.params.id, req.body));
    },

    async remove(req, res) {
      await service.remove(req.auth, req.params.id);
      res.status(204).end();
    },

    async publicFeed(req, res) {
      const { feed } = await service.getFeedByToken(req.params.token);
      res.json(feed);
    },

    async publicStream(req, res) {
      const { screenId, feed } = await service.getFeedByToken(req.params.token);
      const stream = openEventStream(req, res);
      stream.send("snapshot", feed);

      const unsubscribe = subscribe(screenChannel(screenId), (event, payload) => {
        stream.send(event, payload);
        if (event === "removed") stream.end();
      });
      stream.onClose(unsubscribe);
    },
  };
}
