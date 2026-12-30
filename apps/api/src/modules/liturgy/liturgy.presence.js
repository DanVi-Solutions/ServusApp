import { isDeveloper } from "../../shared/auth/roles.js";

const normalizeMember = (profile) => ({
  id: profile.id,
  name: profile.name ?? "",
  username: profile.username ?? null,
  role: profile.role,
  departments: (profile.departments ?? []).map(({ id, name }) => ({ id, name })),
});

const byName = (a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });

export function createControlPresenceRegistry() {
  const byProgram = new Map();

  const snapshotOf = (programId) => {
    const participants = byProgram.get(programId);
    if (!participants) return [];
    return [...participants.values()].map((entry) => entry.member).sort(byName);
  };

  return {
    join(programId, profile) {
      if (isDeveloper(profile)) {
        return {
          changed: false,
          controllers: snapshotOf(programId),
          leave: () => ({ changed: false, controllers: snapshotOf(programId) }),
        };
      }

      let participants = byProgram.get(programId);
      if (!participants) {
        participants = new Map();
        byProgram.set(programId, participants);
      }

      const connection = Symbol("control-presence");
      const member = normalizeMember(profile);
      const existing = participants.get(member.id);
      let changed = false;

      if (existing) {
        existing.member = member;
        existing.connections.add(connection);
      } else {
        participants.set(member.id, { member, connections: new Set([connection]) });
        changed = true;
      }

      let released = false;
      const leave = () => {
        if (released) return { changed: false, controllers: snapshotOf(programId) };
        released = true;

        const currentParticipants = byProgram.get(programId);
        const entry = currentParticipants?.get(member.id);
        if (!entry) return { changed: false, controllers: snapshotOf(programId) };

        entry.connections.delete(connection);
        if (entry.connections.size > 0) {
          return { changed: false, controllers: snapshotOf(programId) };
        }

        currentParticipants.delete(member.id);
        if (currentParticipants.size === 0) {
          byProgram.delete(programId);
        }
        return { changed: true, controllers: snapshotOf(programId) };
      };

      return { changed, controllers: snapshotOf(programId), leave };
    },

    list: snapshotOf,
  };
}

export const controlPresence = createControlPresenceRegistry();
