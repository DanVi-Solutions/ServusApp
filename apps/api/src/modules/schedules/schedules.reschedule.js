import { messages } from "../notifications/notifications.messages.js";

export const OUTDATED_AFTER_LEAVING = [
  "SCHEDULE_ASSIGNED",
  "SCHEDULE_CHANGED",
  "SCHEDULE_REMINDER",
  "CHECK_IN_REMINDER",
  "SELF_SIGNUP_OPENED",
  "CHANGE_REQUEST_REJECTED",
];

const stillGoing = (assignment) => assignment.changeStatus !== "DECLINED";

export async function dropAssigneesBookedNearby(
  schedule,
  { repository, notifier, except },
) {
  const going = (schedule.assignments ?? []).filter(stillGoing);
  if (going.length === 0) return [];

  const overlapping = await repository.findOverlappingAssignments(
    going.map((assignment) => assignment.credential.id),
    { scheduleAt: schedule.scheduleAt, endsAt: schedule.endsAt },
    { exceptScheduleId: schedule.id },
  );
  const conflictByCredential = new Map();
  for (const { credentialId, schedule: conflict } of overlapping) {
    if (!conflictByCredential.has(credentialId))
      conflictByCredential.set(credentialId, conflict);
  }

  const dropped = going.filter((assignment) =>
    conflictByCredential.has(assignment.credential.id),
  );
  for (const assignment of dropped) {
    const credentialId = assignment.credential.id;
    await repository.removeAssignment(schedule.id, credentialId);
    await notifier.discardAboutSchedule(
      credentialId,
      schedule.id,
      OUTDATED_AFTER_LEAVING,
    );
    if (
      assignment.changeStatus === "REQUESTED" &&
      assignment.credentialChange
    ) {
      await notifier.discardAboutSchedule(
        assignment.credentialChange.id,
        schedule.id,
        ["CHANGE_REQUEST_RECEIVED"],
      );
    }
  }

  if (schedule.published) {
    await notifier.send(
      dropped.map((assignment) => ({
        credentialId: assignment.credential.id,
        message: messages.scheduleLeftAfterReschedule(
          schedule,
          conflictByCredential.get(assignment.credential.id),
        ),
      })),
      { except },
    );
  }

  return dropped.map((assignment) => ({
    credential: {
      id: assignment.credential.id,
      name: assignment.credential.name,
      username: assignment.credential.username,
    },
    scheduleConflict: conflictByCredential.get(assignment.credential.id),
  }));
}
