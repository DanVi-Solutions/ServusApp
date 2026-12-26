import {
  assertCanManageSchedulesOf,
  canManageSchedulesOf,
  managedScheduleDepartmentIds,
  participatesIn,
} from "../../shared/auth/departmentAccess.js";
import { ROLES, isAdmin, isAtLeast } from "../../shared/auth/roles.js";
import { AppError } from "../../shared/errors/AppError.js";
import {
  isPrismaError,
  isUniqueViolationOn,
} from "../../shared/errors/prismaErrors.js";
import {
  assertInsideWindow,
  isInsideWindow,
  scheduleWindow,
} from "../../shared/time/scheduleWindow.js";
import { formatMoment } from "../../shared/time/formatting.js";
import { conflictsWithWorship } from "../../shared/time/worshipServices.js";
import {
  endOfLocalDayExclusive,
  localDateOf,
  weekdayAndPeriodOf,
} from "../../shared/time/zonedTime.js";
import { departmentsRepository } from "../departments/departments.repository.js";
import { messages } from "../notifications/notifications.messages.js";
import { notifier as defaultNotifier } from "../notifications/notifications.notifier.js";
import { notificationsRepository } from "../notifications/notifications.repository.js";
import { systemService } from "../system/system.service.js";
import { checkInWindowOf, stillCheckingIn } from "./schedules.attendance.js";
import {
  distribute,
  randomSeed,
  seededRandom,
} from "./schedules.distribution.js";
import { assertFreeAt, defaultEndsAt } from "./schedules.overlap.js";
import {
  OUTDATED_AFTER_LEAVING,
  dropAssigneesBookedNearby,
} from "./schedules.reschedule.js";
import { schedulesRepository } from "./schedules.repository.js";
import {
  computeAllSubScheduleEndUpdates,
  computeDaySubScheduleEndUpdates,
  fitsParentPeriod,
  subScheduleOutsideParentReason,
} from "./schedules.subschedules.js";

function distributionFilterFor(
  auth,
  {
    includeGeneralManager = false,
    includeDepartmentManagers = false,
    includeSchedulerManagers = false,
  } = {},
) {
  const includesSelfAsGeneralManager =
    includeGeneralManager && auth.role === ROLES.GENERAL_MANAGER;
  const excludeRoles = [
    ROLES.DEVELOPER,
    ROLES.ADMINISTRATOR,
    ...(includesSelfAsGeneralManager ? [] : [ROLES.GENERAL_MANAGER]),
    ...(includeDepartmentManagers ? [] : [ROLES.DEPARTMENT_MANAGER]),
    ...(includeSchedulerManagers ? [] : [ROLES.SCHEDULER_MANAGER]),
  ];

  return {
    excludeRoles,
    isAllowed: (member) =>
      !isAdmin(member) &&
      !excludeRoles.includes(member.role) &&
      (member.role !== ROLES.GENERAL_MANAGER || member.id === auth.id),
  };
}

const canPlaceGeneralManager = (auth, member) =>
  isAdmin(auth) || member.id === auth.id;

const isSelectableBy = (auth) => (credential) =>
  !isAdmin(credential) &&
  (credential.role !== ROLES.GENERAL_MANAGER ||
    canPlaceGeneralManager(auth, credential));

function assertCanAddToSchedule(auth, member) {
  if (isAdmin(member)) {
    throw AppError.forbidden(
      "Administradores e desenvolvedores não podem ser escalados",
    );
  }
  if (
    member.role === ROLES.GENERAL_MANAGER &&
    !canPlaceGeneralManager(auth, member)
  ) {
    throw AppError.forbidden(
      "O líder geral só pode ser escalado por ele mesmo, por administradores ou por desenvolvedores",
    );
  }
}

const REPLACEABLE_STATUSES = new Set(["DECLINED", "REQUESTED"]);

function assertCanResolveDeclinesOf(auth, departmentId) {
  const isLeader =
    isAtLeast(auth.role, ROLES.SCHEDULER_MANAGER) &&
    participatesIn(auth, departmentId);
  if (!isAdmin(auth) && !isLeader) {
    throw AppError.forbidden(
      "Apenas os responsáveis pelas escalas do ministério podem substituir quem não vai participar",
    );
  }
}

function assertCanRemoveFromSchedule(auth, memberRole) {
  if (
    memberRole === ROLES.GENERAL_MANAGER &&
    !isAtLeast(auth.role, ROLES.GENERAL_MANAGER)
  ) {
    throw AppError.forbidden(
      "Apenas o líder geral ou administrador pode tirar um líder geral da escala",
    );
  }
}

function assessAvailability(member, period) {
  const hasWeeklyAvailability = member.availabilities.some(
    (day) => day[period],
  );
  const isUnavailable = member.unavailabilities.length > 0;
  return {
    hasWeeklyAvailability,
    isUnavailable,
    available: hasWeeklyAvailability && !isUnavailable,
  };
}

const ONE_DAY = 24 * 60 * 60 * 1000;

const isAvailableAt = (member, period) =>
  member.unavailabilities.length === 0 &&
  member.availabilities.some((day) => day[period]);

function ensureVolunteersNeededWhenSelfSignup({
  selfSignup,
  volunteersNeeded,
}) {
  if (selfSignup && !volunteersNeeded) {
    throw AppError.unprocessable(
      "Escalas de inscrição voluntária precisam de volunteersNeeded",
    );
  }
}

const suitabilityRank = (candidate) => {
  if (candidate.scheduleConflict) return 6;
  const unavailableRank = candidate.available
    ? 0
    : candidate.isUnavailable
      ? 2
      : 1;
  return unavailableRank * 2 + (candidate.worshipConflict ? 1 : 0);
};

const byAvailabilityThenName = (a, b) =>
  suitabilityRank(a) - suitabilityRank(b) ||
  a.credential.name.localeCompare(b.credential.name, "pt-BR");

const withCheckInWindow = (assignment) => ({
  ...assignment,
  checkIn: checkInWindowOf(
    assignment.schedule.scheduleAt,
    assignment.schedule.endsAt,
  ),
});

const ASSIGNMENT_NOT_FOUND = "Participação na escala não encontrada";

const comesFromAgenda = (schedule) =>
  Boolean(schedule.agendaEventId && !schedule.parentScheduleId);

function assertCanDeleteSchedule(auth, schedule) {
  if (
    !isInsideWindow(schedule.scheduleAt) &&
    !isAtLeast(auth.role, ROLES.DEPARTMENT_MANAGER)
  ) {
    throw AppError.forbidden(
      "Escalas fora do período editável só podem ser apagadas pelo gerente de ministério ou acima",
    );
  }
  if (
    comesFromAgenda(schedule) &&
    !isAtLeast(auth.role, ROLES.GENERAL_MANAGER)
  ) {
    throw AppError.forbidden(
      "Escalas da Agenda Anual só podem ser apagadas pelo líder geral ou acima",
    );
  }
}

function assertCanChangeScheduleDate(current, nextScheduleAt) {
  if (
    comesFromAgenda(current) &&
    localDateOf(nextScheduleAt) !== localDateOf(current.scheduleAt)
  ) {
    throw AppError.forbidden(
      "A data de escalas vinculadas à Agenda Anual não pode ser alterada aqui. Edite a data na aba Agenda.",
    );
  }
}

const OUTSIDE_PARENT_MESSAGES = {
  OUTSIDE_DAYS: "A data da subescala precisa estar dentro do período do evento",
  BEFORE_START:
    "No primeiro dia, a subescala não pode começar antes do horário de início do evento",
  AFTER_END:
    "No último dia, a subescala precisa começar antes do horário de término do evento",
};

function assertSubScheduleInsideParent(parent, scheduleAt) {
  const reason = subScheduleOutsideParentReason(parent, scheduleAt);
  if (reason) throw AppError.unprocessable(OUTSIDE_PARENT_MESSAGES[reason]);
}

export { computeDaySubScheduleEndUpdates };

function assertSpansSeveralDays(scheduleAt, endsAt) {
  if (!endsAt || localDateOf(endsAt) <= localDateOf(scheduleAt)) {
    throw AppError.unprocessable(
      "Um evento de vários dias precisa terminar em uma data posterior ao início",
    );
  }
}

const assigneeIdsOf = (schedule) =>
  (schedule.assignments ?? []).map((assignment) => assignment.credential.id);

export function createSchedulesService({
  repository = schedulesRepository,
  departments = departmentsRepository,
  notifier = defaultNotifier,
  recipients = notificationsRepository,
  system = systemService,
} = {}) {
  async function findSchedule(id) {
    const schedule = await repository.findById(id);
    if (!schedule) throw AppError.notFound("Escala não encontrada");
    return schedule;
  }

  async function findManageableSchedule(auth, id) {
    const schedule = await findSchedule(id);
    assertCanManageSchedulesOf(auth, schedule.department.id);
    return schedule;
  }

  async function findEditableSchedule(auth, id) {
    const schedule = await findManageableSchedule(auth, id);
    assertInsideWindow(
      schedule.isMultiDay && schedule.endsAt
        ? schedule.endsAt
        : schedule.scheduleAt,
    );
    return schedule;
  }

  async function findSelfSignupSchedule(auth, id) {
    const schedule = await findSchedule(id);
    if (!participatesIn(auth, schedule.department.id) || !schedule.published) {
      throw AppError.notFound("Escala não encontrada");
    }
    if (schedule.isMultiDay) {
      throw AppError.unprocessable(
        "Eventos de vários dias usam inscrição nas subescalas de cada dia",
      );
    }
    if (!schedule.selfSignup) {
      throw AppError.conflict(
        "Esta escala não aceita inscrições: as pessoas são definidas pelos gestores",
      );
    }
    if (schedule.scheduleAt <= new Date())
      throw AppError.conflict("A escala já começou");
    return schedule;
  }

  async function loadDistributionSlots(auth, requests, inclusion) {
    const schedules = await repository.findManyByIds(
      requests.map((request) => request.scheduleId),
    );
    if (schedules.length !== requests.length)
      throw AppError.notFound("Uma ou mais escalas não existem");

    const requested = new Map(
      requests.map((request) => [request.scheduleId, request.volunteers]),
    );
    const { excludeRoles, isAllowed } = distributionFilterFor(auth, inclusion);

    return Promise.all(
      schedules.map(async (schedule) => {
        assertCanManageSchedulesOf(auth, schedule.department.id);
        assertInsideWindow(schedule.scheduleAt);
        if (schedule.isMultiDay) {
          throw AppError.unprocessable(
            `O evento "${schedule.name}" tem vários dias e não entra diretamente na distribuição: distribua as subescalas`,
          );
        }
        if (schedule.selfSignup) {
          throw AppError.unprocessable(
            `A escala "${schedule.name}" é de inscrição voluntária e não entra na distribuição`,
          );
        }

        const { weekday, period } = weekdayAndPeriodOf(schedule.scheduleAt);
        const members = await repository.schedulableMembersAt(
          schedule.department.id,
          {
            at: schedule.scheduleAt,
            weekday,
            excludeRoles,
          },
        );
        const assignedIds = new Set(
          schedule.assignments.map((assignment) => assignment.credential.id),
        );
        const candidates = members
          .filter(
            (member) =>
              isAllowed(member) &&
              !assignedIds.has(member.id) &&
              isAvailableAt(member, period),
          )
          .map(
            ({ availabilities, unavailabilities, ...credential }) => credential,
          );

        return {
          schedule,
          scheduleId: schedule.id,
          scheduleAt: schedule.scheduleAt,
          endsAt: schedule.endsAt ?? defaultEndsAt(schedule.scheduleAt),
          requested: requested.get(schedule.id),
          alreadyAssigned: schedule.assignments.length,
          needed: Math.max(
            0,
            requested.get(schedule.id) - schedule.assignments.length,
          ),
          candidates,
        };
      }),
    );
  }

  async function loadCommitments(slots) {
    const candidateIds = [
      ...new Set(
        slots.flatMap((slot) =>
          slot.candidates.map((candidate) => candidate.id),
        ),
      ),
    ];
    const times = slots.map((slot) => slot.scheduleAt.getTime());
    const [assignments, upcomingLoad] = await Promise.all([
      repository.findAssignmentsOf(candidateIds, {
        from: new Date(Math.min(...times) - ONE_DAY),
        to: new Date(Math.max(...times) + ONE_DAY),
      }),
      repository.countUpcomingAssignments(candidateIds, new Date()),
    ]);
    const existingAssignments = assignments.map((a) => ({
      credentialId: a.credentialId,
      scheduleAt: a.schedule.scheduleAt,
      endsAt: a.schedule.endsAt,
    }));
    return { existingAssignments, upcomingLoad };
  }

  function announceOpenSlots(auth, schedule) {
    return notifier.safely(async () => {
      const members = await recipients.membersOf(schedule.department.id);
      const assigned = new Set(assigneeIdsOf(schedule));
      await notifier.to(
        members.filter((id) => !assigned.has(id)),
        messages.selfSignupOpened(schedule),
        { except: auth.id },
      );
    });
  }

  async function announceUpdate(auth, before, after) {
    const assignees = assigneeIdsOf(after);
    const options = { except: auth.id };

    if (!after.published) return;

    if (!before.published) {
      await notifier.to(assignees, messages.scheduleAssigned(after), options);
      if (after.selfSignup) await announceOpenSlots(auth, after);
      return;
    }

    if (before.scheduleAt.getTime() !== after.scheduleAt.getTime()) {
      await notifier.to(assignees, messages.scheduleMoved(after), options);
    } else if (before.name !== after.name) {
      await notifier.to(
        assignees,
        messages.scheduleRenamed(after, before.name),
        options,
      );
    }
    if (!before.selfSignup && after.selfSignup)
      await announceOpenSlots(auth, after);
  }

  async function resolveDeclinedNotice(scheduleId) {
    await notifier.safely(async () => {
      if ((await repository.countDeclined(scheduleId)) === 0) {
        await notifier.discardForEveryone(scheduleId, ["ASSIGNMENT_DECLINED"]);
      }
    });
  }

  async function overlappingScheduleOf(credentialId, schedule) {
    const [overlapping] = await repository.findOverlappingAssignments(
      [credentialId],
      {
        scheduleAt: schedule.scheduleAt,
        endsAt: schedule.endsAt ?? defaultEndsAt(schedule.scheduleAt),
      },
      { exceptScheduleId: schedule.id },
    );
    return overlapping?.schedule ?? null;
  }

  async function availabilityAt(schedule, auth, { statuses } = {}) {
    const { weekday, period } = weekdayAndPeriodOf(schedule.scheduleAt);
    const members = (
      await repository.membersWithAvailabilityAt(schedule.department.id, {
        at: schedule.scheduleAt,
        weekday,
        excludeRoles: [ROLES.DEVELOPER, ROLES.ADMINISTRATOR],
        statuses,
      })
    ).filter(isSelectableBy(auth));
    const overlapping = await repository.findOverlappingAssignments(
      members.map((member) => member.id),
      {
        scheduleAt: schedule.scheduleAt,
        endsAt: schedule.endsAt ?? defaultEndsAt(schedule.scheduleAt),
      },
      { exceptScheduleId: schedule.id },
    );
    const overlappingByCredential = new Map();
    for (const assignment of overlapping) {
      if (!overlappingByCredential.has(assignment.credentialId)) {
        overlappingByCredential.set(
          assignment.credentialId,
          assignment.schedule,
        );
      }
    }
    return members.map(
      ({
        availabilities,
        unavailabilities,
        worshipService,
        ...credential
      }) => ({
        credential,
        ...assessAvailability({ availabilities, unavailabilities }, period),
        worshipService,
        worshipConflict: conflictsWithWorship(
          schedule.scheduleAt,
          worshipService,
        ),
        scheduleConflict: overlappingByCredential.get(credential.id) ?? null,
      }),
    );
  }

  async function cancelSubSchedules(auth, subSchedules) {
    const now = new Date();
    for (const sub of subSchedules) {
      await repository.delete(sub.id);
      if (sub.published && sub.scheduleAt > now) {
        await notifier.to(assigneeIdsOf(sub), messages.scheduleCancelled(sub), {
          except: auth.id,
        });
      }
    }
  }

  async function recomputeAllSubScheduleEnds(parent) {
    const subSchedules = await repository.listSubSchedulesOf(parent.id);
    await repository.updateSubScheduleEnds(
      computeAllSubScheduleEndUpdates(parent, subSchedules),
    );
  }

  async function recomputeDaySubScheduleEnds(parent, dayIso) {
    const allSubs = await repository.listSubSchedulesOf(parent.id);
    const updates = computeDaySubScheduleEndUpdates(parent, allSubs, dayIso);
    if (updates.length > 0) {
      await repository.updateSubScheduleEnds(updates);
    }
    return updates;
  }

  return {
    window() {
      return scheduleWindow();
    },

    list(auth, { departmentId, from = new Date(), to, includeDetails = false }) {
      if (
        departmentId &&
        !isAdmin(auth) &&
        !participatesIn(auth, departmentId)
      ) {
        throw AppError.forbidden(
          "Você só vê escalas dos ministérios dos quais participa",
        );
      }

      const visibility = isAdmin(auth)
        ? {}
        : {
            manageableDepartmentIds: managedScheduleDepartmentIds(auth),
            memberDepartmentIds: auth.departmentIds,
          };
      return repository.list({
        visibility,
        departmentId,
        from,
        to,
        includeDetails,
      });
    },

    async listMine(auth, { from = stillCheckingIn() }) {
      return (await repository.listAssignmentsOf(auth.id, { from })).map(
        withCheckInWindow,
      );
    },

    async confirmPresence(auth, assignmentId) {
      const assignment = await repository.findOwnAssignment(
        assignmentId,
        auth.id,
      );
      if (!assignment) throw AppError.notFound(ASSIGNMENT_NOT_FOUND);
      const { closesAt } = checkInWindowOf(
        assignment.schedule.scheduleAt,
        assignment.schedule.endsAt,
      );
      if (new Date() > closesAt)
        throw AppError.conflict(
          "O prazo para confirmar presença nesta escala terminou",
        );
      if (assignment.changeStatus === "REQUESTED") {
        throw AppError.conflict(
          "Você pediu substituição nesta escala. Cancele o pedido antes de confirmar presença",
        );
      }

      if (!assignment.confirmedAt || assignment.changeStatus !== "NONE")
        await repository.confirmPresence(assignmentId);
      await notifier.discardAboutSchedule(auth.id, assignment.schedule.id, [
        "CHANGE_REQUEST_REJECTED",
      ]);
      await resolveDeclinedNotice(assignment.schedule.id);
      return withCheckInWindow(
        await repository.findOwnAssignment(assignmentId, auth.id),
      );
    },

    async decline(auth, assignmentId) {
      const assignment = await repository.findOwnAssignment(
        assignmentId,
        auth.id,
      );
      if (!assignment) throw AppError.notFound(ASSIGNMENT_NOT_FOUND);
      if (assignment.schedule.scheduleAt <= new Date())
        throw AppError.conflict("A escala já começou");
      if (assignment.changeStatus === "REQUESTED") {
        throw AppError.conflict(
          "Você já indicou um substituto para esta escala. Cancele o pedido antes de avisar que não vai participar",
        );
      }
      if (assignment.changeStatus === "DECLINED") {
        throw AppError.conflict(
          "Você já avisou que não vai participar. Os líderes do ministério vão escolher alguém",
        );
      }

      if (!(await repository.markDeclined(assignmentId)))
        throw AppError.conflict("A participação mudou. Atualize a página");

      const { schedule } = assignment;
      await notifier.discardAboutSchedule(auth.id, schedule.id, [
        "CHANGE_REQUEST_REJECTED",
        "SCHEDULE_REMINDER",
        "CHECK_IN_REMINDER",
      ]);
      await notifier.safely(async () => {
        const leaders = await recipients.scheduleManagersOf(
          schedule.department.id,
        );
        await notifier.to(
          leaders,
          messages.assignmentDeclined(assignment.credential.name, schedule),
          { except: auth.id },
        );
      });
    },

    async substituteCandidates(auth, assignmentId) {
      const assignment = await repository.findOwnAssignment(
        assignmentId,
        auth.id,
      );
      if (!assignment) throw AppError.notFound(ASSIGNMENT_NOT_FOUND);
      const schedule = await repository.findById(assignment.schedule.id);
      const assignedIds = new Set(assigneeIdsOf(schedule));
      const candidates = await availabilityAt(schedule, auth, {
        statuses: ["ACTIVE"],
      });
      return candidates
        .filter(
          ({ credential }) =>
            credential.role !== ROLES.GENERAL_MANAGER &&
            !assignedIds.has(credential.id),
        )
        .sort(byAvailabilityThenName);
    },

    async checkIn(auth, assignmentId, qrCode) {
      const assignment = await repository.findOwnAssignment(
        assignmentId,
        auth.id,
      );
      if (!assignment) throw AppError.notFound(ASSIGNMENT_NOT_FOUND);
      if (assignment.checkedInAt)
        throw AppError.conflict("Você já fez o check-in nesta escala");
      if (!assignment.confirmedAt)
        throw AppError.conflict(
          "Confirme sua presença antes de fazer o check-in",
        );

      const { opensAt, closesAt } = checkInWindowOf(
        assignment.schedule.scheduleAt,
        assignment.schedule.endsAt,
      );
      const now = new Date();
      if (now < opensAt) {
        throw AppError.conflict(
          `O check-in abre 10 minutos antes do início (${formatMoment(opensAt)})`,
        );
      }
      if (now > closesAt)
        throw AppError.conflict(
          "O prazo para o check-in desta escala terminou",
        );

      if (assignment.schedule.requireCheckInQr !== false) {
        const validQr = await system.verifyCheckInQr(qrCode);
        if (!validQr) {
          throw AppError.unprocessable(
            "QR Code de check-in inválido ou desatualizado. Leia o QR Code atual exibido na igreja.",
          );
        }
      }

      if (!(await repository.checkIn(assignmentId)))
        throw AppError.conflict("Você já fez o check-in nesta escala");
      await notifier.discardAboutSchedule(auth.id, assignment.schedule.id, [
        "CHECK_IN_REMINDER",
      ]);
      return withCheckInWindow(
        await repository.findOwnAssignment(assignmentId, auth.id),
      );
    },

    async listOpen(auth) {
      const schedules = await repository.listOpenForSignup({
        departmentIds: auth.departmentIds,
        credentialId: auth.id,
        from: new Date(),
      });
      return schedules.map((schedule) => ({
        ...schedule,
        freeSlots: Math.max(
          0,
          schedule.volunteersNeeded - schedule.assignedCount,
        ),
      }));
    },

    async signUp(auth, id) {
      const schedule = await findSelfSignupSchedule(auth, id);
      assertFreeAt(await overlappingScheduleOf(auth.id, schedule), "Você");
      try {
        if (!(await repository.signUp(id, auth.id)))
          throw AppError.conflict("A escala já está completa");
      } catch (error) {
        if (isUniqueViolationOn(error, "credential_schedule"))
          throw AppError.conflict("Você já está nesta escala");
        throw error;
      }
      await notifier.discardAboutSchedule(auth.id, id, ["SELF_SIGNUP_OPENED"]);
      return repository.findById(id);
    },

    async withdraw() {
      throw AppError.forbidden(
        "Após confirmar sua inscrição, não é possível cancelar diretamente. Solicite uma substituição informando que não conseguirá participar.",
      );
    },

    async autoAssign(
      auth,
      {
        schedules: requests,
        dryRun,
        seed = randomSeed(),
        includeGeneralManager = false,
        includeDepartmentManagers = false,
        includeSchedulerManagers = false,
      },
    ) {
      const slots = await loadDistributionSlots(auth, requests, {
        includeGeneralManager,
        includeDepartmentManagers,
        includeSchedulerManagers,
      });
      const picksBySlot = distribute(slots, {
        ...(await loadCommitments(slots)),
        random: seededRandom(seed),
      });

      if (!dryRun) {
        await repository.addAssignments(
          slots.flatMap((slot) =>
            picksBySlot
              .get(slot.scheduleId)
              .map((pick) => ({
                scheduleId: slot.scheduleId,
                credentialId: pick.credential.id,
              })),
          ),
        );
        await notifier.send(
          slots
            .filter((slot) => slot.schedule.published)
            .flatMap((slot) =>
              picksBySlot.get(slot.scheduleId).map((pick) => ({
                credentialId: pick.credential.id,
                message: messages.scheduleAssigned(slot.schedule),
              })),
            ),
          { except: auth.id },
        );
      }

      const results = requests.map(({ scheduleId }) => {
        const slot = slots.find((each) => each.scheduleId === scheduleId);
        const assigned = picksBySlot.get(scheduleId);
        const { id, name, scheduleAt, department } = slot.schedule;
        return {
          schedule: {
            id,
            name,
            scheduleAt,
            department,
            day: localDateOf(scheduleAt),
          },
          requested: slot.requested,
          alreadyAssigned: slot.alreadyAssigned,
          assigned,
          missing: slot.needed - assigned.length,
        };
      });

      return {
        dryRun,
        seed,
        assignedTotal: results.reduce(
          (total, result) => total + result.assigned.length,
          0,
        ),
        missingTotal: results.reduce(
          (total, result) => total + result.missing,
          0,
        ),
        schedules: results,
      };
    },

    async getById(auth, id) {
      const schedule = await findSchedule(id);
      if (canManageSchedulesOf(auth, schedule.department.id)) return schedule;
      if (participatesIn(auth, schedule.department.id) && schedule.published)
        return schedule;
      throw AppError.notFound("Escala não encontrada");
    },

    async availableCredentials(auth, id) {
      const schedule = await findManageableSchedule(auth, id);
      const assignedIds = new Set(
        schedule.assignments.map((assignment) => assignment.credential.id),
      );
      const candidates = await availabilityAt(schedule, auth);
      return candidates
        .filter(({ credential }) => !assignedIds.has(credential.id))
        .sort(byAvailabilityThenName);
    },

    async create(auth, data) {
      if (!(await departments.findById(data.departmentId)))
        throw AppError.notFound("Ministério não encontrado");
      assertCanManageSchedulesOf(auth, data.departmentId);
      assertInsideWindow(data.scheduleAt);
      const endsAt = data.endsAt ?? defaultEndsAt(data.scheduleAt);
      if (endsAt <= data.scheduleAt) {
        throw AppError.unprocessable(
          "O horário de término deve ser posterior ao início da escala",
        );
      }
      const isMultiDay = Boolean(data.isMultiDay);
      if (isMultiDay) {
        assertSpansSeveralDays(data.scheduleAt, endsAt);
        assertInsideWindow(endsAt);
      }

      const payload = {
        ...data,
        endsAt,
        isMultiDay,
        ...(isMultiDay && { selfSignup: false, volunteersNeeded: null }),
      };
      ensureVolunteersNeededWhenSelfSignup(payload);
      try {
        return await repository.create(payload);
      } catch (error) {
        if (isPrismaError(error, "P2002")) {
          throw AppError.conflict(
            "Já existe uma escala para este culto modelo neste dia e horário",
          );
        }
        if (isPrismaError(error, "P2003")) {
          throw AppError.notFound("Culto modelo não encontrado");
        }
        throw error;
      }
    },

    async createSubSchedule(auth, parentId, data) {
      const parent = await findManageableSchedule(auth, parentId);
      if (!parent.isMultiDay) {
        throw AppError.unprocessable(
          "Apenas eventos de vários dias aceitam subescalas",
        );
      }
      assertInsideWindow(data.scheduleAt);
      assertSubScheduleInsideParent(parent, data.scheduleAt);
      ensureVolunteersNeededWhenSelfSignup(data);

      const existing = await repository.listSubSchedulesOf(parentId);
      if (
        existing.some(
          (sub) => sub.scheduleAt.getTime() === data.scheduleAt.getTime(),
        )
      ) {
        throw AppError.conflict(
          "Já existe uma subescala neste dia e horário para este evento",
        );
      }

      const dayIso = localDateOf(data.scheduleAt);
      const endDate = localDateOf(parent.endsAt);
      const provisionalEndsAt =
        dayIso === endDate ? parent.endsAt : endOfLocalDayExclusive(dayIso);

      const created = await repository.create({
        departmentId: parent.department.id,
        name: parent.name,
        scheduleAt: data.scheduleAt,
        endsAt: provisionalEndsAt,
        isMultiDay: false,
        parentScheduleId: parent.id,
        published: Boolean(parent.published),
        agendaEventId: parent.agendaEventId ?? null,
        agendaSlot: null,
        description: data.description,
        selfSignup: Boolean(data.selfSignup),
        volunteersNeeded: data.selfSignup ? data.volunteersNeeded : null,
        requireCheckInQr: data.requireCheckInQr ?? true,
      });

      const updatedEnds = await recomputeDaySubScheduleEnds(parent, dayIso);
      for (const { id: affectedId } of updatedEnds) {
        if (affectedId === created.id) continue;
        const sub = await repository.findById(affectedId);
        if (sub?.assignments?.length > 0) {
          await dropAssigneesBookedNearby(sub, {
            repository,
            notifier,
            except: auth.id,
          });
        }
      }

      return repository.findById(created.id);
    },

    async update(auth, id, requestedChanges) {
      let current = await findEditableSchedule(auth, id);
      const { isMultiDay: wantsMultiDay, ...otherChanges } = requestedChanges;
      let changes = otherChanges;

      if (wantsMultiDay !== undefined && current.parentScheduleId) {
        throw AppError.unprocessable(
          "Uma subescala não pode virar evento de vários dias",
        );
      }

      if (wantsMultiDay === true && !current.isMultiDay) {
        assertSpansSeveralDays(
          changes.scheduleAt ?? current.scheduleAt,
          changes.endsAt ?? current.endsAt,
        );
        if ((current.assignments ?? []).length > 0) {
          throw AppError.conflict(
            "Tire as pessoas escaladas antes de transformar em evento de vários dias: elas passam a ser escaladas nas subescalas de cada dia",
          );
        }
        changes = {
          ...changes,
          isMultiDay: true,
          selfSignup: false,
          volunteersNeeded: null,
        };
        current = { ...current, isMultiDay: true };
      }

      if (wantsMultiDay === false && current.isMultiDay) {
        await cancelSubSchedules(
          auth,
          await repository.listSubSchedulesOf(id),
        );
        await repository.update(id, { isMultiDay: false });
        current = await findSchedule(id);
      }

      if (current.isMultiDay) {
        const nextScheduleAt = changes.scheduleAt ?? current.scheduleAt;
        const nextEndsAt = changes.endsAt ?? current.endsAt;
        if (changes.scheduleAt) {
          assertCanChangeScheduleDate(current, changes.scheduleAt);
          assertInsideWindow(changes.scheduleAt);
        }
        if (changes.endsAt) {
          assertInsideWindow(changes.endsAt);
        }
        if (nextEndsAt <= nextScheduleAt) {
          throw AppError.unprocessable(
            "O horário de término deve ser posterior ao início do evento",
          );
        }
        assertSpansSeveralDays(nextScheduleAt, nextEndsAt);

        const nextPeriod = { scheduleAt: nextScheduleAt, endsAt: nextEndsAt };
        const subSchedulesOutside = (
          await repository.listSubSchedulesOf(id)
        ).filter((sub) => !fitsParentPeriod(nextPeriod, sub.scheduleAt));

        const { published: nextPublished, ...restChanges } = changes;
        let updated =
          Object.keys(restChanges).length > 0
            ? await repository.update(id, restChanges)
            : current;
        if (changes.name && changes.name !== current.name) {
          await repository.updateSubSchedulesName(id, changes.name);
        }
        if (
          nextPublished !== undefined &&
          nextPublished !== current.published
        ) {
          await repository.setPublishedWithSubSchedules(id, nextPublished);
          updated = await repository.findById(id);
          if (nextPublished) {
            const subs = await repository.listSubSchedulesOf(id);
            for (const sub of subs) {
              await announceUpdate(auth, { ...sub, published: false }, sub);
            }
          }
        } else {
          updated = await repository.findById(id);
        }
        await cancelSubSchedules(auth, subSchedulesOutside);
        if (changes.scheduleAt || changes.endsAt) {
          await recomputeAllSubScheduleEnds(updated);
        }
        return { ...updated, removedAssignees: [] };
      }

      if (current.parentScheduleId) {
        if (changes.published !== undefined) {
          throw AppError.unprocessable(
            "A publicação de uma subescala é controlada pelo evento principal",
          );
        }
        const parent = await findSchedule(current.parentScheduleId);
        if (changes.scheduleAt) {
          assertInsideWindow(changes.scheduleAt);
          assertSubScheduleInsideParent(parent, changes.scheduleAt);
          const siblings = await repository.listSubSchedulesOf(parent.id);
          if (
            siblings.some(
              (sub) =>
                sub.id !== id &&
                sub.scheduleAt.getTime() === changes.scheduleAt.getTime(),
            )
          ) {
            throw AppError.conflict(
              "Já existe outra subescala neste mesmo dia e horário",
            );
          }
        }
        ensureVolunteersNeededWhenSelfSignup({
          selfSignup: changes.selfSignup ?? current.selfSignup,
          volunteersNeeded:
            changes.volunteersNeeded === undefined
              ? current.volunteersNeeded
              : changes.volunteersNeeded,
        });

        const { endsAt: _ignoredEnd, ...subChanges } = changes;
        let updated = await repository.update(id, subChanges);
        const oldDay = localDateOf(current.scheduleAt);
        const newDay = localDateOf(updated.scheduleAt);
        await recomputeDaySubScheduleEnds(parent, newDay);
        if (oldDay !== newDay) {
          await recomputeDaySubScheduleEnds(parent, oldDay);
        }
        updated = await repository.findById(id);
        const timeChanged =
          updated.scheduleAt.getTime() !== current.scheduleAt.getTime();
        let removedAssignees = [];
        if (timeChanged) {
          await repository.resetAfterReschedule(id);
          removedAssignees = await dropAssigneesBookedNearby(updated, {
            repository,
            notifier,
            except: auth.id,
          });
          updated = await repository.findById(id);
        }
        await announceUpdate(auth, current, updated);
        return { ...updated, removedAssignees };
      }

      if (changes.scheduleAt) {
        assertCanChangeScheduleDate(current, changes.scheduleAt);
        assertInsideWindow(changes.scheduleAt);
      }
      const nextScheduleAt = changes.scheduleAt ?? current.scheduleAt;
      const nextEndsAt =
        changes.endsAt ?? current.endsAt ?? defaultEndsAt(nextScheduleAt);
      if (nextEndsAt <= nextScheduleAt) {
        throw AppError.unprocessable(
          "O horário de término deve ser posterior ao início da escala",
        );
      }
      ensureVolunteersNeededWhenSelfSignup({
        selfSignup: changes.selfSignup ?? current.selfSignup,
        volunteersNeeded:
          changes.volunteersNeeded === undefined
            ? current.volunteersNeeded
            : changes.volunteersNeeded,
      });
      let updated = await repository.update(id, changes);
      const timeChanged =
        updated.scheduleAt.getTime() !== current.scheduleAt.getTime();
      const endsChanged =
        updated.endsAt?.getTime() !== current.endsAt?.getTime();
      let removedAssignees = [];
      if (timeChanged || endsChanged) {
        if (timeChanged) await repository.resetAfterReschedule(id);
        removedAssignees = await dropAssigneesBookedNearby(updated, {
          repository,
          notifier,
          except: auth.id,
        });
        updated = await repository.findById(id);
      }
      await announceUpdate(auth, current, updated);
      return { ...updated, removedAssignees };
    },

    async delete(auth, id) {
      const schedule = await findManageableSchedule(auth, id);
      assertCanDeleteSchedule(auth, schedule);

      if (schedule.isMultiDay) {
        const subSchedules = await repository.listSubSchedulesOf(id);
        await repository.delete(id);
        const now = new Date();
        for (const sub of subSchedules) {
          if (sub.published && sub.scheduleAt > now) {
            await notifier.to(
              assigneeIdsOf(sub),
              messages.scheduleCancelled(sub),
              { except: auth.id },
            );
          }
        }
        return;
      }

      await repository.delete(id);
      if (schedule.parentScheduleId) {
        const parent = await repository.findById(schedule.parentScheduleId);
        if (parent) {
          await recomputeDaySubScheduleEnds(
            parent,
            localDateOf(schedule.scheduleAt),
          );
        }
      }
      if (schedule.published && schedule.scheduleAt > new Date()) {
        await notifier.to(
          assigneeIdsOf(schedule),
          messages.scheduleCancelled(schedule),
          { except: auth.id },
        );
      }
    },

    async assign(auth, id, credentialId) {
      const schedule = await findEditableSchedule(auth, id);
      if (schedule.isMultiDay) {
        throw AppError.unprocessable(
          "Em eventos de vários dias, adicione as pessoas nas subescalas de cada dia",
        );
      }

      const member = await repository.findMember(
        schedule.department.id,
        credentialId,
      );
      if (!member)
        throw AppError.unprocessable(
          "A pessoa não participa do ministério desta escala",
        );
      if (member.status === "INACTIVE")
        throw AppError.unprocessable("A conta da pessoa está desativada");
      assertCanAddToSchedule(auth, member);
      assertFreeAt(
        await overlappingScheduleOf(credentialId, schedule),
        "A pessoa",
      );

      try {
        await repository.addAssignment(id, credentialId);
      } catch (error) {
        if (isUniqueViolationOn(error, "credential_schedule"))
          throw AppError.conflict("A pessoa já está nesta escala");
        throw error;
      }

      const assessment = (await availabilityAt(schedule, auth)).find(
        ({ credential }) => credential.id === credentialId,
      );
      const updated = await repository.findById(id);
      if (updated.published)
        await notifier.to([credentialId], messages.scheduleAssigned(updated), {
          except: auth.id,
        });
      const overCapacity =
        updated.volunteersNeeded &&
        updated.assignedCount > updated.volunteersNeeded;
      const warnings = [
        ...(assessment?.hasWeeklyAvailability
          ? []
          : ["NO_WEEKLY_AVAILABILITY"]),
        ...(assessment?.isUnavailable ? ["UNAVAILABLE"] : []),
        ...(assessment?.worshipConflict ? ["WORSHIP_SERVICE"] : []),
        ...(overCapacity ? ["OVER_CAPACITY"] : []),
      ];
      return { schedule: updated, warnings };
    },

    async replaceDeclined(auth, id, credentialId, substituteId) {
      const schedule = await findEditableSchedule(auth, id);
      assertCanResolveDeclinesOf(auth, schedule.department.id);
      if (schedule.scheduleAt <= new Date())
        throw AppError.conflict("A escala já começou");

      const declined = schedule.assignments.find(
        (assignment) => assignment.credential.id === credentialId,
      );
      if (!declined) throw AppError.notFound("A pessoa não está nesta escala");
      if (!REPLACEABLE_STATUSES.has(declined.changeStatus)) {
        throw AppError.conflict(
          "Só é possível substituir quem avisou que não vai participar",
        );
      }
      const indicatedId =
        declined.changeStatus === "REQUESTED"
          ? declined.credentialChange?.id
          : null;

      const substitute = await repository.findMember(
        schedule.department.id,
        substituteId,
      );
      if (!substitute)
        throw AppError.unprocessable(
          "O substituto precisa participar do ministério desta escala",
        );
      if (substitute.status === "INACTIVE")
        throw AppError.unprocessable("A conta do substituto está desativada");
      assertCanAddToSchedule(auth, substitute);
      assertFreeAt(
        await overlappingScheduleOf(substituteId, schedule),
        "A pessoa escolhida",
      );

      try {
        await repository.replaceAssignment(declined.id, substituteId);
      } catch (error) {
        if (isUniqueViolationOn(error, "credential_schedule"))
          throw AppError.conflict("O substituto já está nesta escala");
        throw error;
      }

      const updated = await repository.findById(id);
      await notifier.discardAboutSchedule(
        credentialId,
        id,
        OUTDATED_AFTER_LEAVING,
      );
      await notifier.to([credentialId], messages.scheduleReplaced(updated), {
        except: auth.id,
      });
      if (updated.published)
        await notifier.to([substituteId], messages.scheduleAssigned(updated), {
          except: auth.id,
        });
      if (indicatedId && indicatedId !== substituteId) {
        await notifier.discardAboutSchedule(indicatedId, id, [
          "CHANGE_REQUEST_RECEIVED",
        ]);
        await notifier.to(
          [indicatedId],
          messages.changeRequestClosedByLeaders(
            declined.credential.name,
            updated,
          ),
          {
            except: auth.id,
          },
        );
      }
      await resolveDeclinedNotice(id);
      return updated;
    },

    async candidatesAt(auth, { departmentId, scheduleAt, endsAt, scheduleId }) {
      if (!(await departments.findById(departmentId)))
        throw AppError.notFound("Ministério não encontrado");
      assertCanManageSchedulesOf(auth, departmentId);
      const candidates = await availabilityAt(
        {
          id: scheduleId,
          scheduleAt,
          endsAt: endsAt ?? defaultEndsAt(scheduleAt),
          department: { id: departmentId },
        },
        auth,
      );
      return candidates.sort(byAvailabilityThenName);
    },

    async unassign(auth, id, credentialId) {
      const schedule = await findEditableSchedule(auth, id);
      const existingAssignment = (schedule.assignments || []).find(
        (assignment) => assignment.credential?.id === credentialId,
      );
      let targetRole = existingAssignment?.credential?.role;
      if (!targetRole) {
        const member = await repository.findMember(
          schedule.department.id,
          credentialId,
        );
        targetRole = member?.role;
      }
      if (targetRole) {
        assertCanRemoveFromSchedule(auth, targetRole);
      }
      if (!(await repository.removeAssignment(id, credentialId))) {
        throw AppError.notFound("A pessoa não está nesta escala");
      }
      await notifier.discardAboutSchedule(
        credentialId,
        id,
        OUTDATED_AFTER_LEAVING,
      );
      if (schedule.published)
        await notifier.to(
          [credentialId],
          messages.scheduleUnassigned(schedule),
          { except: auth.id },
        );
      await resolveDeclinedNotice(id);
    },
  };
}

export const schedulesService = createSchedulesService();
