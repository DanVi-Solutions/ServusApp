import { userAgentOf } from "../../shared/http/userAgent.js";
import { authService } from "./auth.service.js";
import { qrLoginService } from "./qr-login.service.js";

export function createAuthController(service = authService, qrLogin = qrLoginService) {
  return {
    async login(req, res) {
      res.json(await service.login(req.validated.body, { userAgent: userAgentOf(req) }));
    },

    async refresh(req, res) {
      res.json(await service.refresh(req.validated.body));
    },

    async logout(req, res) {
      await service.logout(req.validated.body);
      res.status(204).end();
    },

    async startQrLogin(req, res) {
      res.status(201).json(await qrLogin.start({ userAgent: userAgentOf(req) }));
    },

    async qrLoginStatus(req, res) {
      res.json(await qrLogin.status(req.validated.body));
    },

    async previewQrLogin(req, res) {
      res.json(await qrLogin.preview(req.auth, req.validated.body));
    },

    async approveQrLogin(req, res) {
      await qrLogin.approve(req.auth, req.validated.body);
      res.status(204).end();
    },
  };
}
