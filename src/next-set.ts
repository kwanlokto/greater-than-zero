import {
  canWarmUp,
  type EntryToLog,
  type LastTime,
  type PlannedSet,
  type WeightUnit,
  type WorkoutSet,
} from '@/core/tracker';
import { canBeSecondTap } from '@/double-tap';
import { nextPlace, placeLabel, setPlaces, type SetPlace } from '@/workout-labels';

// The current Exercise's Next set: the one Set its card shows to be logged,
// with everything shown around it, worked out from the entry as read.
export type NextSet = {
  // The planned Set it is, the first one left; undefined when it's a new Set.
  planned: PlannedSet | undefined;
  // What it is, planned or new. A new one is a working Set, unless the lifter
  // has started a warm-up or a drop.
  kind: SetPlace['kind'];
  // Where it stands. A planned Set among the working Sets, drops left out, the
  // total taking in any logged beyond the plan: "Set 2 of 4". A new Set by the
  // number the next working Set gets, "Set 3". A drop, planned or new, by the
  // Set it drops from: "Set 3 · drop 1". The Exercise's one warm-up, planned or
  // new, is just "Warm-up".
  heading: string;
  // The Set from last time it's to beat: last time's working Set in the same
  // place, its second against "Set 2", or for a drop the same drop of it.
  // None for a warm-up, as last time keeps working Sets only, nor past the
  // Sets it had.
  lastTime: LastTime['sets'][number] | undefined;
  // Where a tap on Last time starts the boxes instead: at that Set's numbers,
  // as they were entered. Undefined with none to beat.
  fromLastTime: SetStart | undefined;
  // Nothing planned is left and one of the working Sets logged came from the
  // plan, so the card says every planned Set is done. With those deleted it
  // isn't done, even with the plan's warm-up logged.
  planDone: boolean;
  // Where the boxes of a warm-up or a drop the lifter has started begin: the
  // warm-up at its Exercise's max one ever, or with none halfway to its working
  // weight (see warmUpFrom), the drop 20% lighter than the Set or drop before it
  // (see dropWeightFrom). Undefined with nothing to go by, so they're blank, in
  // the display unit, and for any other Set.
  startsFrom: SetStart | undefined;
  // Where the row for a Set more begins once the plan is done: the weight the
  // last working Set was logged at, in its unit, its reps to type. The same
  // while a drop is the Next set, as the row is there again after it. Undefined
  // until then: blank, in the display unit.
  setMoreFrom: SetStart | undefined;
  // A Set more: the Exercise has a working Set and nothing planned is left, so
  // another is the lifter's choice, and ending the Exercise is the thing to do.
  isSetMore: boolean;
};

// What a Set's boxes begin with: a weight in its own unit, or null for plain
// bodyweight, whose blank box is in the row's own, the display unit for a new
// Set; and its reps, null when they're left to type.
export type SetStart = (KnownWeight | { weight: null; weightUnit?: undefined }) & {
  reps: number | null;
};

type KnownWeight = { weight: number; weightUnit: WeightUnit };

// The entry's Next set, or undefined when it isn't the current Exercise of a
// Workout in progress. A warm-up or a drop set under way for the entry (see
// EntryToLog.warmUpUnderWay and dropUnderWay) is the Next set, planned Sets or
// not.
export function nextSetOf(entry: EntryToLog): NextSet | undefined {
  if (entry.state !== 'current') return undefined;
  const { sets, plannedSets } = entry;
  const [plannedNext] = plannedSets;
  const started = entry.dropUnderWay ? 'drop' : entry.warmUpUnderWay ? 'warm-up' : undefined;
  // One the lifter starts goes ahead of any Set planned next.
  const planned = started ? undefined : plannedNext;
  const kind = started ?? (planned ? kindOf(planned) : 'working');
  const place = nextPlace(sets, kind);
  const planDone = !plannedNext && sets.some(set => set.fromPlan && !set.isWarmUp);
  const lastWorking = [...sets].reverse().find(set => kindOf(set) === 'working');
  const lastTime = matching(entry.lastTime, place);
  return {
    planned,
    kind,
    heading: headingOf(place, planned, entry),
    lastTime,
    fromLastTime: lastTime && startAt(lastTime, lastTime.reps),
    planDone,
    startsFrom: started && startOf(started, entry),
    setMoreFrom: planDone && lastWorking ? startAt(lastWorking, null) : undefined,
    isSetMore: !plannedNext && lastWorking !== undefined,
  };
}

function kindOf(set: { isWarmUp: boolean; isDrop: boolean }): SetPlace['kind'] {
  return set.isDrop ? 'drop' : set.isWarmUp ? 'warm-up' : 'working';
}

// The heading of the Set logged next in this place (see NextSet.heading).
function headingOf(
  place: SetPlace,
  planned: PlannedSet | undefined,
  { plannedSets }: EntryToLog,
): string {
  if (place.kind === 'warm-up') return 'Warm-up';
  // A drop, of the last working Set, after its drops so far.
  if (place.kind === 'drop') return `Set ${Math.max(place.set, 1)} · drop ${place.drop}`;
  if (!planned) return `Set ${place.set}`;
  const left = plannedSets.filter(set => kindOf(set) === 'working').length;
  return `Set ${place.set} of ${place.set - 1 + left}`;
}

// Boxes starting at another Set's weight, as it was entered, for this many reps.
function startAt(
  { weight, weightUnit }: Pick<WorkoutSet, 'weight' | 'weightUnit'>,
  reps: number | null,
): SetStart {
  return weight === null ? { weight, reps } : { weight, weightUnit, reps };
}

// Where the boxes of a warm-up or a drop the lifter has started begin (see
// NextSet.startsFrom).
function startOf(
  started: 'warm-up' | 'drop',
  { sets, maxWarmUp, warmsUpTo }: EntryToLog,
): SetStart | undefined {
  if (started === 'warm-up' && maxWarmUp) return startAt(maxWarmUp, maxWarmUp.reps);
  const from =
    started === 'warm-up' ? warmsUpTo : [...sets].reverse().find(each => !each.isWarmUp);
  if (from?.weight == null) return undefined;
  const known = { weight: from.weight, weightUnit: from.weightUnit };
  return started === 'warm-up' ? warmUpFrom(known) : { ...dropWeightFrom(known), reps: null };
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

// Where a drop from a Set starts: 20% lighter (see shareOf).
export function dropWeightFrom(set: KnownWeight): KnownWeight {
  return shareOf(set, 0.8);
}

// Where the warm-up of an Exercise never warmed up for starts, working up to
// this weight: half of it, for 10 reps (see shareOf).
export function warmUpFrom(upTo: KnownWeight): SetStart {
  return { ...shareOf(upTo, 0.5), reps: 10 };
}

// A lighter weight than this one, this share of it: to the nearest 2.5 kg or
// 5 lb in its own unit, and a step lighter again when that comes back to it.
// Never below nothing.
function shareOf({ weight, weightUnit }: KnownWeight, share: number): KnownWeight {
  const step = weightUnit === 'kg' ? 2.5 : 5;
  const rounded = Math.round((weight * share) / step) * step;
  return { weight: Math.max(0, rounded < weight ? rounded : weight - step), weightUnit };
}

// The button beside the Next set's heading, by its label.
export type HeadingAction = 'Warm-up' | 'Cancel warm-up' | 'Drop set' | 'Cancel drop';

// Which button is beside the entry's Next set. While that's a warm-up or a
// drop, planned or started, the way back from it. Otherwise Warm-up until the
// Exercise has a Set, as it takes one warm-up, first (see canWarmUp), and Drop
// set from then on, while one is offered on the page (see dropSetOffer). So an
// Exercise on its own has none between its warm-up and its first working Set.
// In a Superset the drop may be of another of its Exercises: one with no Set
// yet has Warm-up all the same, as the other's drop is a tap on its chip away.
export function headingActionOf(
  entry: EntryToLog,
  { kind }: NextSet,
  dropOffered: boolean,
): HeadingAction | undefined {
  if (kind === 'warm-up') return 'Cancel warm-up';
  if (kind === 'drop') return 'Cancel drop';
  if (canWarmUp(entry)) return 'Warm-up';
  return dropOffered ? 'Drop set' : undefined;
}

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

// Whether a Set of this Exercise was logged so lately that a tap now can be the
// second of a double tap on Log, which the Next set's own Log and the button
// beside its heading can come up under. Any of its Sets, as the one logged last
// isn't always the last: a warm-up added to a finished Workout goes first.
export function justLogged(entry: Pick<EntryToLog, 'sets'>, now: Date): boolean {
  return entry.sets.some(set => canBeSecondTap(set.loggedAt, now));
}
