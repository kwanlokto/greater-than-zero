import type { EntryToLog, LastTime, PlannedSet, WorkoutSet } from '@/core/tracker';

// The current Exercise's Next set: the one Set its card shows to be logged,
// with everything shown around it, worked out from the entry as read.
export type NextSet = {
  // The planned Set it is, the first one left; undefined when it's a new Set.
  planned: PlannedSet | undefined;
  // Where it stands. A planned Set among those of its kind, warm-ups and
  // working Sets counted apart, the total taking in any logged beyond the
  // plan: "Warm-up 1 of 2", "Set 2 of 4". A new Set by the number the next
  // working Set gets, "Set 3", or "Warm-up".
  heading: string;
  // The mark on its row: a planned working Set's number, as the logged Sets
  // are numbered; W for a warm-up; + for a new working Set.
  badge: string;
  // The Set from last time it's to beat: last time's working Set in the same
  // place, its second against "Set 2". None for a warm-up, as last time keeps
  // working Sets only, nor past the Sets it had.
  lastTime: LastTime['sets'][number] | undefined;
  // Nothing planned is left and a Set logged from the plan is still there, so
  // the card says every planned Set is done. Skipping them all isn't doing
  // the plan.
  planDone: boolean;
  // Once the plan is done, where the new Set's boxes start: the weight the
  // last Set was logged at, in its unit. Undefined otherwise: blank, in the
  // display unit.
  startsFrom: Pick<WorkoutSet, 'weight' | 'weightUnit'> | undefined;
  // A Set more: the Exercise has Sets and nothing planned is left, so another
  // is the lifter's choice, and ending the Exercise is the thing to do.
  isSetMore: boolean;
};

// The entry's Next set, or undefined when it isn't the current Exercise of a
// Workout in progress. `newSet` is the new Set's Warm-up chip, which counts
// only when the Next set is a new one: a planned Set is a warm-up or not as
// planned.
export function nextSetOf(
  entry: EntryToLog,
  newSet: { isWarmUp: boolean } = { isWarmUp: false },
): NextSet | undefined {
  if (entry.state !== 'current') return undefined;
  const { sets, plannedSets } = entry;
  const [planned] = plannedSets;
  const isWarmUp = planned ? planned.isWarmUp : newSet.isWarmUp;
  // Its number among the Sets of its kind.
  const number = ofKind(isWarmUp, sets) + 1;
  const kind = isWarmUp ? 'Warm-up' : 'Set';
  const planDone = !planned && sets.some(set => set.fromPlan);
  const lastSet = sets[sets.length - 1];
  return {
    planned,
    heading: planned
      ? `${kind} ${number} of ${number - 1 + ofKind(isWarmUp, plannedSets)}`
      : isWarmUp
        ? kind
        : `${kind} ${number}`,
    badge: isWarmUp ? 'W' : planned ? String(number) : '+',
    lastTime: isWarmUp ? undefined : entry.lastTime?.sets[number - 1],
    planDone,
    startsFrom:
      planDone && lastSet ? { weight: lastSet.weight, weightUnit: lastSet.weightUnit } : undefined,
    isSetMore: !planned && sets.length > 0,
  };
}

// How many of these Sets are warm-ups, or working Sets.
function ofKind(isWarmUp: boolean, list: { isWarmUp: boolean }[]): number {
  return list.filter(set => set.isWarmUp === isWarmUp).length;
}
