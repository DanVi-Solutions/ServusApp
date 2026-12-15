import { localDateOf, localTimeOf } from "../../shared/time/zonedTime.js";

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
    .filter(
      (schedule) =>
        !schedule.isMultiDay &&
        schedule.published &&
        schedule.department.hasSongs &&
        schedule.songs.length > 0,
    )
    .sort((a, b) => a.scheduleAt - b.scheduleAt)
    .map((schedule) => {
      const startTime = schedule.agendaSlot ?? localTimeOf(schedule.scheduleAt);
      let time = startTime;
      if (schedule.parentScheduleId) {
        const [, month, day] = localDateOf(schedule.scheduleAt).split("-");
        time = `${day}/${month} · ${startTime}`;
      }
      return {
        scheduleId: schedule.id,
        time,
        department: {
          id: schedule.department.id,
          name: schedule.department.name,
        },
        songs: schedule.songs,
      };
    });
}
