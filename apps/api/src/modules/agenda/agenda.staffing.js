import { localDateOf, localTimeOf } from "../../shared/time/zonedTime.js";

export const STAFFING = Object.freeze({
  DRAFT: "draft",
  EMPTY: "empty",
  AWAITING_SUBSTITUTION: "awaiting_substitution",
  AWAITING_CONFIRMATION: "awaiting_confirmation",
  CONFIRMED: "confirmed",
});

const SEVERITY = [
  STAFFING.DRAFT,
  STAFFING.EMPTY,
  STAFFING.AWAITING_SUBSTITUTION,
  STAFFING.AWAITING_CONFIRMATION,
  STAFFING.CONFIRMED,
];

const mostUrgent = (statuses) => SEVERITY.find((status) => statuses.includes(status)) ?? STAFFING.CONFIRMED;

function personStatusOf(assignment) {
  if (assignment.changeStatus === "REQUESTED" || assignment.changeStatus === "DECLINED") {
    return STAFFING.AWAITING_SUBSTITUTION;
  }
  return assignment.confirmedAt ? STAFFING.CONFIRMED : STAFFING.AWAITING_CONFIRMATION;
}

function presentPerson(assignment) {
  return {
    id: assignment.credential.id,
    name: assignment.credential.name,
    status: personStatusOf(assignment),
    indicated: assignment.changeStatus === "REQUESTED" ? assignment.credentialChange : null,
  };
}

function slotStaffing(time, schedule) {
  if (!schedule || !schedule.published) {
    return {
      time,
      scheduleId: schedule?.id ?? null,
      status: STAFFING.DRAFT,
      people: [],
    };
  }
  const people = (schedule.assignments ?? []).map(presentPerson);
  const status = people.length === 0 ? STAFFING.EMPTY : mostUrgent(people.map((person) => person.status));
  return { time, scheduleId: schedule.id, status, people };
}

const WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function formatSubSlotLabel(schedule) {
  const dateIso = localDateOf(schedule.scheduleAt);
  const [, month, day] = dateIso.split("-");
  const weekday = WEEKDAYS_SHORT[new Date(`${dateIso}T12:00:00Z`).getUTCDay()] ?? "";
  const start = localTimeOf(schedule.scheduleAt);
  return weekday ? `${weekday}, ${day}/${month} · ${start}` : `${day}/${month} · ${start}`;
}

export function staffingOf(event, departmentId) {
  const deptSchedules = event.schedules.filter((schedule) => schedule.department.id === departmentId);
  const byStartTime = (a, b) => new Date(a.scheduleAt) - new Date(b.scheduleAt);
  const parents = deptSchedules.filter((schedule) => !schedule.parentScheduleId).sort(byStartTime);
  const subs = deptSchedules.filter((schedule) => Boolean(schedule.parentScheduleId)).sort(byStartTime);

  const parent = parents.find((schedule) => schedule.isMultiDay) ?? parents[0];
  const usesSubSchedules = Boolean(parent?.isMultiDay) || subs.length > 0;

  if (!usesSubSchedules) {
    if (parents.length === 0) {
      const slots = [slotStaffing(localTimeOf(event.startsAt), undefined)];
      return { status: slots[0].status, slots };
    }
    const slots = parents.map((schedule) => slotStaffing(localTimeOf(schedule.scheduleAt), schedule));
    return { status: mostUrgent(slots.map((slot) => slot.status)), slots };
  }

  if (subs.length === 0) {
    return {
      status: parent?.published ? STAFFING.EMPTY : STAFFING.DRAFT,
      slots: [],
    };
  }

  const slots = subs.map((sub) => slotStaffing(formatSubSlotLabel(sub), sub));
  return { status: mostUrgent(slots.map((slot) => slot.status)), slots };
}
