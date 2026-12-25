import type { EntryToLog, LastTime, PlannedSet, WeightUnit, WorkoutSet } from '@/core/tracker';
import { doubleTapMs } from '@/double-tap';
import { nextPlace, placeLabel, setPlaces, type SetPlace } from '@/workout-labels';

// The current Exercise's Next set: the one Set its card shows to be logged,
// with everything shown around it, worked out from the entry as read.
export type NextSet = {
  // The planned Set it is, the first one left; undefined when it's a new Set.
  planned: PlannedSet | undefined;
  // Where it stands. A planned Set among those of its kind, warm-ups and
  // working Sets counted apart, drops left out, the total taking in any
  // logged beyond the plan: "Warm-up 1 of 2", "Set 2 of 4". A new Set by the
  // number the next working Set gets, "Set 3", or "Warm-up". A drop, planned
  // or new, by the Set it drops from: "Set 3 · drop 1".
  heading: string;
  // The mark on its row: a planned working Set's number, as the logged Sets
  // are numbered; W for a warm-up; D and its number for a drop; + for a new
  // working Set (see newSetBadge).
  badge: string;
  // The Set from last time it's to beat: last time's working Set in the same
  // place, its second against "Set 2", or for a drop the same drop of it.
  // None for a warm-up, as last time keeps working Sets only, nor past the
  // Sets it had.
  lastTime: LastTime['sets'][number] | undefined;
  // Nothing planned is left and one of the logged Sets came from the plan, so
  // the card says every planned Set is done. With every Set from the plan
  // deleted, it isn't done.
  planDone: boolean;
  // Where a new Set's boxes start. A new drop's, 20% lighter than the Set
  // or drop before it (see dropWeightFrom). Once the plan is done, the
  // weight the last working Set was logged at, in its unit. Undefined
  // otherwise, and when only warm-ups were logged: blank, in the display
  // unit.
  startsFrom: Pick<WorkoutSet, 'weight' | 'weightUnit'> | undefined;
  // A Set more: the Exercise has Sets and nothing planned is left, so another
  // is the lifter's choice, and ending the Exercise is the thing to do.
  isSetMore: boolean;
};

// The entry's Next set, or undefined when it isn't the current Exercise of a
// Workout in progress. `newSet` is the new Set's Warm-up chip, which counts
// only when the Next set is a new one: a planned Set is a warm-up or a drop or
// neither as planned. A drop set under way for the entry (see
// EntryToLog.dropUnderWay) is the Next set, planned Sets or not.
export function nextSetOf(
  entry: EntryToLog,
  newSet: { isWarmUp: boolean } = { isWarmUp: false },
): NextSet | undefined {
  if (entry.state !== 'current') return undefined;
  const { sets, plannedSets } = entry;
  const [plannedNext] = plannedSets;
  const planDone = !plannedNext && sets.some(set => set.fromPlan);
  const isSetMore = !plannedNext && sets.length > 0;
  // A drop the lifter starts goes ahead of any Set planned next.
  const planned = entry.dropUnderWay ? undefined : plannedNext;
  const isDrop = planned ? planned.isDrop : entry.dropUnderWay;
  const isWarmUp = !isDrop && (planned ? planned.isWarmUp : newSet.isWarmUp);
  const lastWorking = [...sets].reverse().find(set => !set.isWarmUp && !set.isDrop);
  const place = nextPlace(sets, isDrop ? 'drop' : isWarmUp ? 'warm-up' : 'working');
  if (place.kind === 'drop') {
    // Dropping from the last working Set, after its drops so far.
    const dropFrom = [...sets].reverse().find(each => !each.isWarmUp);
    return {
      planned,
      heading: `Set ${Math.max(place.set, 1)} · drop ${place.drop}`,
      badge: placeLabel(place),
      lastTime: matching(entry.lastTime, place),
      planDone,
      startsFrom:
        !planned && dropFrom?.weight != null
          ? dropWeightFrom({ weight: dropFrom.weight, weightUnit: dropFrom.weightUnit })
          : undefined,
      isSetMore,
    };
  }
  // Its number among the Sets of its kind: a working Set's place, or how
  // many warm-ups come before it, as warm-ups take no place of their own.
  const number = place.kind === 'working' ? place.set : ofKind(true, sets) + 1;
  const kind = isWarmUp ? 'Warm-up' : 'Set';
  return {
    planned,
    heading: planned
      ? `${kind} ${number} of ${number - 1 + ofKind(isWarmUp, plannedSets)}`
      : isWarmUp
        ? kind
        : `${kind} ${number}`,
    badge: planned ? placeLabel(place) : newSetBadge(isWarmUp),
    lastTime: place.kind === 'working' ? matching(entry.lastTime, place) : undefined,
    planDone,
    startsFrom:
      planDone && lastWorking
        ? { weight: lastWorking.weight, weightUnit: lastWorking.weightUnit }
        : undefined,
    isSetMore,
  };
}

// Last time's Set in this place: the same working Set, or the same drop of it
// (see setPlaces).
function matching(lastTime: LastTime | null, place: SetPlace) {
  if (!lastTime || place.kind === 'warm-up') return undefined;
  const places = setPlaces(lastTime.sets);
  return lastTime.sets.find((_, index) => {
    const each = places[index];
    // The same label of the same working Set: it, or the same drop of it.
    return (
      each.kind !== 'warm-up' && each.set === place.set && placeLabel(each) === placeLabel(place)
    );
  });
}

// Where a drop from a Set starts: 20% lighter, to the nearest 2.5 kg or 5 lb
// in the Set's own unit, and a step lighter again when that comes back to
// the Set's weight. Never below nothing.
export function dropWeightFrom({ weight, weightUnit }: DroppedFrom): DroppedFrom {
  const step = weightUnit === 'kg' ? 2.5 : 5;
  const rounded = Math.round((weight * 0.8) / step) * step;
  return { weight: Math.max(0, rounded < weight ? rounded : weight - step), weightUnit };
}

type DroppedFrom = { weight: number; weightUnit: WeightUnit };

// Whose Set Drop set is offered for on a page of the Workout screen, by its
// entry's ID: the Exercise whose Set was logged last there, when that's a
// working Set or a drop of a weighted Exercise and the Exercise has no drop
// planned next, which would be its Next set already. In a Superset the turn
// has moved on by then; dropping goes back to it. Undefined when there's
// none to offer.
export function dropSetOffer(page: EntryToLog[]): string | undefined {
  const lastLogged = page
    .flatMap(entry => entry.sets.map(set => ({ entry, set })))
    .reduce<{ entry: EntryToLog; set: WorkoutSet } | undefined>(
      (latest, each) =>
        !latest || each.set.loggedAt.getTime() >= latest.set.loggedAt.getTime() ? each : latest,
      undefined,
    );
  if (!lastLogged) return undefined;
  const { entry, set } = lastLogged;
  if (entry.state !== 'current' || entry.exercise.trackingType !== 'weighted') return undefined;
  if (set.isWarmUp || set.id !== entry.sets[entry.sets.length - 1].id) return undefined;
  if (entry.plannedSets[0]?.isDrop) return undefined;
  return entry.id;
}

// Whether this Exercise's last Set was logged so lately that a tap now can be
// the second of a double tap on Log, which Drop set can come up under.
export function justLogged(entry: Pick<EntryToLog, 'sets'>, now: Date): boolean {
  const last = entry.sets.at(-1);
  if (!last) return false;
  const since = now.getTime() - last.loggedAt.getTime();
  return since >= 0 && since < doubleTapMs;
}

// The mark on a new Set's row, whether or not it's the Next set: W for a
// warm-up, + for a working Set.
export function newSetBadge(isWarmUp: boolean): string {
  return isWarmUp ? 'W' : '+';
}

// How many of these Sets are warm-ups, or working Sets, drops left out.
function ofKind(isWarmUp: boolean, list: { isWarmUp: boolean; isDrop: boolean }[]): number {
  return list.filter(set => !set.isDrop && set.isWarmUp === isWarmUp).length;
}

