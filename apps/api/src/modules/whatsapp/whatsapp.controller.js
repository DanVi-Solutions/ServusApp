import { whatsappService as defaultService } from "./whatsapp.service.js";

export function createWhatsAppController({ service = defaultService } = {}) {
  return {
    async getSettings(req, res) {
      res.json(await service.getSettings(req.auth, req.validated.query));
    },

    async updateDeveloperSettings(req, res) {
      res.json(await service.updateDeveloperSettings(req.auth, req.validated.body));
    },

    async updateAdminSettings(req, res) {
      res.json(await service.updateAdminSettings(req.auth, req.validated.body));
    },

    async updateDepartmentSettings(req, res) {
      res.json(await service.updateDepartmentSettings(req.auth, req.validated.params.departmentId, req.validated.body));
    },

    async getReport(req, res) {
      res.json(await service.getReport(req.auth, req.validated.query));
    },

    verifyWebhook(req, res) {
      const challenge = service.verifyWebhook(req.validated.query);
      res.status(200).type("text/plain").send(challenge);
    },

    async handleWebhook(req, res) {
      const result = await service.handleWebhook({
        rawBody: req.rawBody,
        signature: req.headers["x-hub-signature-256"],
        payload: req.body,
      });
      res.json(result);
    },
  };
}
