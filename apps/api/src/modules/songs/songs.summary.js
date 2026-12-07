import { localTimeOf } from "../../shared/time/zonedTime.js";

export const songSummarySelect = {
  id: true,
  title: true,
  artist: true,
  album: true,
  coverUrl: true,
  durationSeconds: true,
  musicalKey: true,
  deezerLink: true,
};

export const songSetSelect = {
  select: songSummarySelect,
  orderBy: [{ position: "asc" }, { createdAt: "asc" }],
};

export function songSetsOf(schedules) {
  return schedules
    .filter((schedule) => schedule.published && schedule.department.hasSongs && schedule.songs.length > 0)
    .sort((a, b) => a.scheduleAt - b.scheduleAt)
    .map((schedule) => ({
      scheduleId: schedule.id,
      time: schedule.agendaSlot ?? localTimeOf(schedule.scheduleAt),
      department: { id: schedule.department.id, name: schedule.department.name },
      songs: schedule.songs,
    }));
}
