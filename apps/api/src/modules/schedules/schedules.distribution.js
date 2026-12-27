import { conflictsWithWorship } from "../../shared/time/worshipServices.js";
import { localDateOf } from "../../shared/time/zonedTime.js";
import { intervalOf, overlaps } from "./schedules.overlap.js";

const dayKey = (credentialId, day) => `${credentialId}|${day}`;

export const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

const REDISTRIBUTION_ATTEMPTS = 50;

const picksSignature = (picksBySlot) =>
  JSON.stringify(
    [...picksBySlot]
      .map(([scheduleId, picks]) => [scheduleId, picks.map((pick) => pick.credential.id).sort()])
      .sort(([a], [b]) => a.localeCompare(b)),
  );

export function seedOfAnotherDistribution(slots, commitments, previousSeed, nextSeed = randomSeed) {
  const signatureOf = (seed) => picksSignature(distribute(slots, { ...commitments, random: seededRandom(seed) }));
  const previousSignature = signatureOf(previousSeed);

  for (let attempt = 0; attempt < REDISTRIBUTION_ATTEMPTS; attempt += 1) {
    const seed = nextSeed();
    if (signatureOf(seed) !== previousSignature) return seed;
  }
  return previousSeed;
}

function shuffle(items, random) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

const scarcity = (slot) => slot.candidates.length - slot.needed;

const mostConstrainedFirst = (a, b) => scarcity(a) - scarcity(b) || a.scheduleAt - b.scheduleAt;

export function distribute(slots, { existingAssignments, upcomingLoad, random = Math.random }) {
  const commitmentsPerDay = new Map();
  const commitmentIntervals = new Map();
  const load = new Map(upcomingLoad);

  const addCommitment = (credentialId, scheduleAt, endsAt) => {
    const key = dayKey(credentialId, localDateOf(scheduleAt));
    commitmentsPerDay.set(key, (commitmentsPerDay.get(key) ?? 0) + 1);
    commitmentIntervals.set(credentialId, [
      ...(commitmentIntervals.get(credentialId) ?? []),
      intervalOf({ scheduleAt, endsAt }),
    ]);
  };
  const isBusyAt = (credentialId, target) =>
    (commitmentIntervals.get(credentialId) ?? []).some((committed) => overlaps(committed, target));
  existingAssignments.forEach((a) => addCommitment(a.credentialId, a.scheduleAt, a.endsAt));

  const sameDayCount = (credentialId, day) => commitmentsPerDay.get(dayKey(credentialId, day)) ?? 0;

  const picksBySlot = new Map();

  for (const slot of [...slots].sort(mostConstrainedFirst)) {
    const day = localDateOf(slot.scheduleAt);
    const pool = shuffle(slot.candidates, random);
    const picks = [];

    while (picks.length < slot.needed) {
      const options = pool.filter(
        (candidate) =>
          !picks.some((pick) => pick.credential.id === candidate.id) &&
          !isBusyAt(candidate.id, {
            scheduleAt: slot.scheduleAt,
            endsAt: slot.endsAt,
          }),
      );
      if (options.length === 0) break;

      const missesWorship = (candidate) => Number(conflictsWithWorship(slot.scheduleAt, candidate.worshipService));
      options.sort(
        (a, b) =>
          missesWorship(a) - missesWorship(b) ||
          sameDayCount(a.id, day) - sameDayCount(b.id, day) ||
          (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0),
      );
      const chosen = options[0];

      picks.push({
        credential: chosen,
        sameDayConflict: sameDayCount(chosen.id, day) > 0,
        worshipConflict: missesWorship(chosen) === 1,
      });
      addCommitment(chosen.id, slot.scheduleAt, slot.endsAt);
      load.set(chosen.id, (load.get(chosen.id) ?? 0) + 1);
    }

    picksBySlot.set(slot.scheduleId, picks);
  }

  return picksBySlot;
}
