import { liturgyService } from "./liturgy.service.js";

const THIRTY_SECONDS = 30 * 1000;
const ONE_MINUTE = 60 * 1000;

export function startReturnScreenFeedJob(service = liturgyService) {
  const run = async () => {
    try {
      await service.refreshScreenFeeds();
    } catch (error) {
      console.error("Falha ao atualizar as telas de retorno", error);
    }
  };

  run();
  return setInterval(run, THIRTY_SECONDS).unref();
}

export function startProgramCleanupJob(service = liturgyService) {
  const run = async () => {
    try {
      const deleted = await service.purgeEndedPrograms();
      if (deleted > 0) console.log(`Limpeza de programações: ${deleted} programação(ões) encerrada(s) apagada(s)`);
    } catch (error) {
      console.error("Falha na limpeza de programações", error);
    }
  };

  run();
  return setInterval(run, ONE_MINUTE).unref();
}
