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
    return { time, scheduleId: schedule?.id ?? null, status: STAFFING.DRAFT, people: [] };
  }
  const people = (schedule.assignments ?? []).map(presentPerson);
  const status = people.length === 0 ? STAFFING.EMPTY : mostUrgent(people.map((person) => person.status));
  return { time, scheduleId: schedule.id, status, people };
}

export function staffingOf(event, departmentId) {
  const schedules = event.schedules.filter((schedule) => schedule.department.id === departmentId);
  const slots = event.times.map((time) =>
    slotStaffing(
      time,
      schedules.find((schedule) => schedule.agendaSlot === time),
    ),
  );
  return { status: mostUrgent(slots.map((slot) => slot.status)), slots };
}
