// The Current Exercise: where a Workout in progress stands, and each move that
// changes it. One Exercise at a time is current, the only one a Set can be
// logged for. The latest Exercise is the furthest the lifter has reached: they
// move freely among the Exercises up to it, and only Done on it moves past it.
// This decides which Exercise is current and which is the latest, where Done
// goes, and where an Exercise done out of order or added goes in the Workout's
// order. Nothing here touches the database: the commands in workouts.ts load
// where the Workout stands, make their move and save what it comes to, and
// workout-reads.ts reads it out through here.

// Where an Exercise stands in a Workout. In one in progress, one Exercise at a
// time is current: the one on screen, and the only one a Set can be logged
// for. Any other is done once it has Sets and to do while it has none. In a
// finished Workout an Exercise is done or skipped, by whether it has Sets.
export type ExerciseState = 'to do' | 'current' | 'done' | 'skipped';

// What decides an Exercise entry's state: whether it has Sets. Wherever
// entries are asked for here, they're the ones still in the Workout, in the
// Workout's order.
export type EntryFacts = { id: string; hasSets: boolean };

// Where a Workout in progress stands: the entry on screen, and the latest
// one, the furthest the lifter has reached. With Exercises in the Workout, a
// null latest means they've reached its end, past its last Exercise; a null
// current then means the end is on screen. An empty Workout has neither.
export type Standing = { currentEntryId: string | null; latestEntryId: string | null };

// What a move comes to: where the Workout stands after it, and for an
// Exercise brought to the place reached, the place it goes: how many entries
// come before it in the Workout's order, from 0.
export type Moved = Standing & { place?: number };

// A Workout's standing as it's shown: each entry's state, in the order the
// entries were given; the current entry and the latest; whether the end has
// been reached; and the entry Done on the latest goes to. Each null with
// none, and all of them in a finished Workout.
export type ShownStanding = {
  states: ExerciseState[];
  currentEntryId: string | null;
  latestEntryId: string | null;
  endReached: boolean;
  nextEntryId: string | null;
};

function entryOf(entries: EntryFacts[], id: string | null): EntryFacts | undefined {
  return entries.find(entry => entry.id === id);
}

function indexOf(entries: EntryFacts[], id: string | null): number {
  return entries.findIndex(entry => entry.id === id);
}

// What ending an Exercise makes it: done with a Set logged, skipped with
// none. A finished Workout's Exercises stand this way, and finishing leaves
// out of a Workout what it says is skipped. It takes an entry as it's read,
// with its Sets, or just whether it has any.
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
  return entry.hasSets ? 'done' : 'to do';
}

// Whether the lifter has been past the Workout's last Exercise.
function endReached(standing: Standing, entries: EntryFacts[]): boolean {
  return entries.length > 0 && entryOf(entries, standing.latestEntryId) === undefined;
}

// How far into the Workout's order the lifter has reached: the latest
// Exercise's index, or the number of entries once the end is reached.
function reached(standing: Standing, entries: EntryFacts[]): number {
  const latest = indexOf(entries, standing.latestEntryId);
  return latest === -1 ? entries.length : latest;
}

// The Exercise Done goes to from the one at `index`: the next one after it
// still to do. Null with none, which is the end.
function nextToDoAfter(entries: EntryFacts[], index: number): string | null {
  return entries.slice(index + 1).find(entry => !entry.hasSets)?.id ?? null;
}

// Where an Exercise brought to the place reached goes, among `others`, the
// Workout's entries but that one: just after the latest when it has Sets, as
// what's done stays done; just before it when it has none, as the new one is
// done first and the one put off comes next. At the end once the end is
// reached.
function placeReached(standing: Standing, others: EntryFacts[]): number {
  const latest = indexOf(others, standing.latestEntryId);
  if (latest === -1) return others.length;
  return others[latest].hasSets ? latest + 1 : latest;
}

// The moves. Each takes where the Workout in progress stands and hands back
// where it stands afterwards, or throws, saying why, when it isn't allowed.
// Those made on one Exercise are also asked about an Exercise in no Workout in
// progress, one removed or in a Workout finished or deleted since: `standing`
// is undefined then, and each refuses it in its own words.

// A Workout started with Exercises, repeating another or from a Category's
// starting Exercises, opens on its first. One started empty has none until an
// Exercise is added. `entryIds` are in the Workout's order.
export function start(entryIds: string[]): Standing {
  const first = entryIds[0] ?? null;
  return { currentEntryId: first, latestEntryId: first };
}

// Why a Set can't be logged for an Exercise, however it's logged: it isn't
// the current one.
export const onlyCurrentTakesSets = 'A Set can only be logged for the current Exercise';

// Logging a Set, which only the current Exercise takes. Where the Workout
// stands doesn't change.
export function logSet(standing: Standing, entryId: string): Standing {
  if (standing.currentEntryId !== entryId) {
    throw new Error(onlyCurrentTakesSets);
  }
  return standing;
}

// Going to an Exercise the lifter has reached, as a swipe does: any one up to
// the latest, or any at all once the end is reached. It becomes current, to
// log Sets for or correct. Refused for one past the latest.
export function goTo(
  standing: Standing | undefined,
  entries: EntryFacts[],
  entryId: string,
): Moved {
  const at = indexOf(entries, entryId);
  if (!standing || at === -1) throw new Error('No such Exercise in a Workout in progress');
  if (at > reached(standing, entries)) {
    throw new Error("That Exercise hasn't been reached yet");
  }
  return { currentEntryId: entryId, latestEntryId: standing.latestEntryId };
}

// Going to the end, past the last Exercise, once it has been reached.
export function goToEnd(standing: Standing, entries: EntryFacts[]): Standing {
  if (!endReached(standing, entries)) {
    throw new Error("The end of the workout hasn't been reached yet");
  }
  return { currentEntryId: null, latestEntryId: null };
}

// Done: moving on from the latest Exercise once a Set is logged for it. The
// next Exercise after it still to do becomes current and the latest, and
// with none left the end is reached and shown. Refused for any other
// Exercise, so a second tap can't end the next one too, and for one with no
// Set: an Exercise is put off or removed instead.
export function end(
  standing: Standing | undefined,
  entries: EntryFacts[],
  entryId: string,
): Moved {
  if (standing?.currentEntryId !== entryId) {
    throw new Error("That Exercise isn't the current one");
  }
  if (standing.latestEntryId !== entryId) {
    throw new Error('Only the latest exercise moves on with Done');
  }
  if (!entryOf(entries, entryId)?.hasSets) throw new Error('Log a set before moving on');
  const next = nextToDoAfter(entries, indexOf(entries, entryId));
  return { currentEntryId: next, latestEntryId: next };
}

// Doing an Exercise still to do now, out of the Workout's order: it moves to
// the place reached (see placeReached) and becomes current and the latest,
// so the order stays the order the Exercises were done in. Nothing changes
// when it's both already. Refused for a done Exercise: adding the same
// Exercise again does more of it.
export function doNow(
  standing: Standing | undefined,
  entries: EntryFacts[],
  entryId: string,
): Moved {
  const chosen = entryOf(entries, entryId);
  if (!standing || !chosen) throw new Error('No such Exercise in a Workout in progress');
  if (chosen.hasSets) throw new Error('That Exercise is done: add it again to do more');
  if (standing.currentEntryId === entryId && standing.latestEntryId === entryId) return standing;
  const others = entries.filter(entry => entry.id !== entryId);
  return {
    currentEntryId: entryId,
    latestEntryId: entryId,
    place: placeReached(standing, others),
  };
}

// Adding an Exercise: it goes in at the place reached (see placeReached) and
// becomes current and the latest. `entries` have the new one last.
export function add(standing: Standing, entries: EntryFacts[], entryId: string): Moved {
  const others = entries.filter(entry => entry.id !== entryId);
  return {
    currentEntryId: entryId,
    latestEntryId: entryId,
    place: placeReached(standing, others),
  };
}

// Removing an Exercise. `entries` still have it. When it was the latest, the
// next one still to do after it is the latest, or the end is reached. When it
// was current, the one after it in the order is: the new latest when it was
// the latest too, and the end with none after it. With none left, the
// Workout is empty.
export function remove(standing: Standing, entries: EntryFacts[], entryId: string): Standing {
  const at = indexOf(entries, entryId);
  if (at === -1) return standing;
  if (entries.length === 1) return { currentEntryId: null, latestEntryId: null };
  const wasLatest = standing.latestEntryId === entryId;
  const latestEntryId = wasLatest ? nextToDoAfter(entries, at) : standing.latestEntryId;
  const after = entries[at + 1]?.id ?? null;
  const currentEntryId =
    standing.currentEntryId !== entryId
      ? standing.currentEntryId
      : wasLatest
        ? latestEntryId
        : after;
  return { currentEntryId, latestEntryId };
}

// Finishing the Workout. Being current and the latest belong to a Workout in
// progress, so a finished one has neither.
export function finish(): Standing {
  return { currentEntryId: null, latestEntryId: null };
}

// What a Workout shows of where it stands, finished or in progress, from
// where its row says it stands. A finished Workout has no current Exercise,
// no latest one, no end reached and none next, and an entry no longer in the
// Workout isn't current.
export function standingToShow(
  workout: Standing & { isFinished: boolean },
  entries: EntryFacts[],
): ShownStanding {
  if (workout.isFinished) {
    return {
      states: entries.map(entry => endsAs(entry)),
      currentEntryId: null,
      latestEntryId: null,
      endReached: false,
      nextEntryId: null,
    };
  }
  const currentEntryId = entryOf(entries, workout.currentEntryId)?.id ?? null;
  const latestEntryId = entryOf(entries, workout.latestEntryId)?.id ?? null;
  return {
    states: entries.map(entry => stateOf(entry, { isFinished: false, currentEntryId })),
    currentEntryId,
    latestEntryId,
    endReached: endReached(workout, entries),
    nextEntryId:
      latestEntryId === null ? null : nextToDoAfter(entries, indexOf(entries, latestEntryId)),
  };
}
