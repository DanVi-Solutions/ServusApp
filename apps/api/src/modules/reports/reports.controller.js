import { reportsService } from "./reports.service.js";

export function createReportsController(service = reportsService) {
  return {
    async overview(req, res) {
      res.json(await service.overview(req.auth, req.validated?.query ?? {}));
    },
  };
}
