// The Current Exercise: where a Workout in progress stands, and each move that
// changes it. One Exercise at a time is current, the only one a Set can be
// logged for. This decides which one that is, which comes next, which one the
// lifter can still go back to, what ending one makes it, and where an added
// one goes in the Workout's order. Nothing here touches the database: the
// commands in workouts.ts load where the Workout stands, make their move and
// save what it comes to, and workout-reads.ts reads it out through here.

// Where an Exercise stands in a Workout. In one in progress, one Exercise at a
// time is current: the one on screen, and the only one a Set can be logged
// for. Ending it for today makes it done when it has Sets, or skipped when it
// has none, and the next one to do becomes current. In a finished Workout an
// Exercise is done or skipped, by whether it has Sets.
export type ExerciseState = 'to do' | 'current' | 'done' | 'skipped';

// What decides an Exercise entry's state: whether it has Sets, and whether it
// was skipped while the Workout was in progress. Wherever entries are asked
// for here, they're the ones still in the Workout, in the Workout's order.
export type EntryFacts = { id: string; hasSets: boolean; isSkipped: boolean };

// Where a Workout in progress stands: its current Exercise's entry, and the
// Exercise left, the one the lifter left for it and can go back to until a
// Set is logged for the current one (see exerciseLeft). Each null with none.
export type Standing = { currentEntryId: string | null; leftEntryId: string | null };

// What a move comes to: where the Workout stands after it, and the entry
// whose skipped mark it changes, if any.
export type Moved = Standing & { skipChange?: { entryId: string; isSkipped: boolean } };

// A Workout's standing as it's shown: each entry's state, in the order the
// entries were given, the current Exercise's entry, the one ending it for
// today goes to, and the one the lifter can go back to. Each of those null
// with none.
export type ShownStanding = {
  states: ExerciseState[];
  currentEntryId: string | null;
  nextEntryId: string | null;
  backToEntryId: string | null;
};

function entryOf(entries: EntryFacts[], id: string | null): EntryFacts | undefined {
  return entries.find(entry => entry.id === id);
}

// What ending an Exercise for today makes it: done with a Set logged, skipped
// with none. A finished Workout's Exercises stand the same way. Ending the
// current Exercise enforces it; screens use it to word the button that ends
// it, and to say what finishing a Workout leaves not done. It takes an entry
// as it's read, with its Sets, or just whether it has any.
export function endsAs(
  entry: { sets: readonly unknown[] } | { hasSets: boolean },
): 'done' | 'skipped' {
  const hasSets = 'sets' in entry ? entry.sets.length > 0 : entry.hasSets;
  return hasSets ? 'done' : 'skipped';
}

// See ExerciseState.
function stateOf(
  entry: EntryFacts,
  workout: { isFinished: boolean; currentEntryId: string | null },
): ExerciseState {
  if (workout.isFinished) return endsAs(entry);
  if (entry.id === workout.currentEntryId) return 'current';
  if (entry.hasSets) return 'done';
  return entry.isSkipped ? 'skipped' : 'to do';
}

// The Exercise that ending the current one for today goes to: the first, in
// the Workout's order, still to do. So after doing another first, the lifter
// goes back to the one they put off. Null with none left.
function nextToDo(entries: EntryFacts[], currentEntryId: string | null): string | null {
  const workout = { isFinished: false, currentEntryId };
  return entries.find(entry => stateOf(entry, workout) === 'to do')?.id ?? null;
}

// The Exercise left, if the lifter can still go back to it: not once a Set is
// logged for the current Exercise, which closes it, nor once it's been removed
// from the Workout.
function exerciseLeft(standing: Standing, entries: EntryFacts[]): string | null {
  const left = entryOf(entries, standing.leftEntryId);
  const current = entryOf(entries, standing.currentEntryId);
  return left && !current?.hasSets ? left.id : null;
}

// Where the Workout stands once `toEntryId` is current, or none is. The
// Exercise left is then the one that was current, or, when that has no Set, a
// done one left earlier, since nothing has been logged to close it.
function makeCurrent(
  standing: Standing,
  entries: EntryFacts[],
  toEntryId: string | null,
): Standing {
  const hasSets = (id: string | null) => entryOf(entries, id)?.hasSets ?? false;
  const leaving = standing.currentEntryId;
  const left =
    !hasSets(leaving) && hasSets(standing.leftEntryId) ? standing.leftEntryId : leaving;
  return { currentEntryId: toEntryId, leftEntryId: left === toEntryId ? null : left };
}

// The moves. Each takes where the Workout in progress stands and hands back
// where it stands afterwards, or throws, saying why, when it isn't allowed.
// Those made on one Exercise are also asked about an Exercise in no Workout in
// progress, one removed or in a Workout finished or deleted since: `standing`
// is undefined then, and each refuses it in its own words.

// A Workout repeating another opens on its first Exercise. One started empty
// has none current until an Exercise is added. `entryIds` are in the
// Workout's order.
export function start(entryIds: string[]): Standing {
  return { currentEntryId: entryIds[0] ?? null, leftEntryId: null };
}

// Logging a Set, which only the current Exercise takes. It closes the
// Exercise left.
export function logSet(standing: Standing, entryId: string): Standing {
  if (standing.currentEntryId !== entryId) {
    throw new Error('A Set can only be logged for the current Exercise');
  }
  return { currentEntryId: entryId, leftEntryId: null };
}

// Ending the current Exercise for today: Skip before a Set is logged for it,
// Done after (see endsAs). The next one to do becomes current, and with none
// left to do, none is. Refused for any other Exercise, so a second tap can't
// end the next one too.
export function end(
  standing: Standing | undefined,
  entries: EntryFacts[],
  entryId: string,
): Moved {
  if (standing?.currentEntryId !== entryId) {
    throw new Error("That Exercise isn't the current one");
  }
  const hasSets = entryOf(entries, entryId)?.hasSets ?? false;
  return {
    ...makeCurrent(standing, entries, nextToDo(entries, entryId)),
    skipChange: endsAs({ hasSets }) === 'skipped' ? { entryId, isSkipped: true } : undefined,
  };
}

// Taking a Set off the current Exercise's plan, by logging it or skipping it.
// While Sets are still planned, it stays current. Once its plan has run out,
// it ends for today as Done or Skip would end it (see end), so the next one
// comes up by itself. Refused for any other Exercise: only the current one's
// planned Sets are logged or skipped. `stillPlanned` counts its planned Sets
// left after this one.
export function takeFromPlan(
  standing: Standing | undefined,
  entries: EntryFacts[],
  entryId: string,
  stillPlanned: number,
): Moved {
  if (standing?.currentEntryId !== entryId) {
    throw new Error("Only the current Exercise's planned Sets can be logged or skipped");
  }
  return stillPlanned > 0 ? standing : end(standing, entries, entryId);
}

// Doing an Exercise still to do, or skipped, now: before the next one, or
// after all. It becomes current, and the one left for it stays to do when it
// has no Set. Nothing changes when it's current already. Refused for a done
// Exercise: adding the same Exercise again does more of it.
export function doNow(
  standing: Standing | undefined,
  entries: EntryFacts[],
  entryId: string,
): Moved {
  if (!standing) throw new Error('No such Exercise in a Workout in progress');
  if (standing.currentEntryId === entryId) return standing;
  const chosen = entryOf(entries, entryId);
  if (chosen?.hasSets) throw new Error('That Exercise is done: add it again to do more');
  return {
    ...makeCurrent(standing, entries, entryId),
    skipChange: chosen?.isSkipped ? { entryId, isSkipped: false } : undefined,
  };
}

// Going back to the Exercise left: it's current again, and no longer skipped
// if it was. Refused for any other Exercise, and once a Set is logged for the
// current one, which closes the one left.
export function goBack(
  standing: Standing | undefined,
  entries: EntryFacts[],
  entryId: string,
): Moved {
  if (!standing || exerciseLeft(standing, entries) !== entryId) {
    throw new Error('That Exercise is closed: a Set has been logged since');
  }
  return {
    currentEntryId: entryId,
    leftEntryId: null,
    skipChange: entryOf(entries, entryId)?.isSkipped ? { entryId, isSkipped: false } : undefined,
  };
}

// Adding an Exercise: it becomes current, at the place the lifter has reached
// in the Workout's order. That's just after the current Exercise when that
// has Sets, and just before it when it has none, as the new one is done
// first. `place` counts the entries before it, from 0; null leaves it at the
// end, where it goes with no Exercise current. `entries` have the new one
// last.
export function add(
  standing: Standing,
  entries: EntryFacts[],
  entryId: string,
): Moved & { place: number | null } {
  const at = entries.findIndex(entry => entry.id === standing.currentEntryId);
  const place = at === -1 ? null : entries[at].hasSets ? at + 1 : at;
  return { ...makeCurrent(standing, entries, entryId), place };
}

// Removing an Exercise. When it was current, the next one to do becomes
// current; when it was the Exercise left, there's no going back to it.
export function remove(standing: Standing, entries: EntryFacts[], entryId: string): Standing {
  const others = entries.filter(entry => entry.id !== entryId);
  const current =
    standing.currentEntryId === entryId ? nextToDo(others, null) : standing.currentEntryId;
  const left = standing.leftEntryId;
  return {
    currentEntryId: current,
    leftEntryId: left === entryId || left === current ? null : left,
  };
}

// Finishing the Workout. The current Exercise and the one left belong to a
// Workout in progress, so a finished one has neither.
export function finish(): Standing {
  return { currentEntryId: null, leftEntryId: null };
}

// What a Workout shows of where it stands, finished or in progress, from
// where its row says it stands. A finished Workout has no current Exercise,
// none next and none to go back to, and an entry no longer in the Workout
// isn't current.
export function standingToShow(
  workout: Standing & { isFinished: boolean },
  entries: EntryFacts[],
): ShownStanding {
  const { isFinished } = workout;
  const currentEntryId = isFinished ? null : (entryOf(entries, workout.currentEntryId)?.id ?? null);
  return {
    states: entries.map(entry => stateOf(entry, { isFinished, currentEntryId })),
    currentEntryId,
    nextEntryId: isFinished ? null : nextToDo(entries, currentEntryId),
    backToEntryId: isFinished ? null : exerciseLeft(workout, entries),
  };
}
