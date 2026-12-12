import { scheduleWindow } from "../../shared/time/scheduleWindow.js";
import {
  captureSnapshotsBefore,
  pruneOldSnapshots,
} from "../reports/reports.snapshots.js";
import { schedulesRepository } from "./schedules.repository.js";

const ONE_HOUR = 60 * 60 * 1000;

export async function purgeSchedulesFromPreviousCycles(
  repository = schedulesRepository,
  {
    captureSnapshots = captureSnapshotsBefore,
    pruneSnapshots = pruneOldSnapshots,
  } = {},
) {
  const cutoff = scheduleWindow().purgeBefore;
  await captureSnapshots(cutoff);
  const deleted = await repository.deleteBefore(cutoff);
  await pruneSnapshots();
  return deleted;
}

export function startScheduleCleanupJob() {
  const run = async () => {
    try {
      const deleted = await purgeSchedulesFromPreviousCycles();
      if (deleted > 0)
        console.log(
          `Limpeza de escalas: ${deleted} escala(s) de ciclos anteriores apagada(s)`,
        );
    } catch (error) {
      console.error("Falha na limpeza de escalas", error);
    }
  };

  run();
  return setInterval(run, ONE_HOUR).unref();
}
