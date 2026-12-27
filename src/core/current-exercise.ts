// The Current Exercise: where a Workout in progress stands, and each move that
// changes it. One Exercise at a time is current, the only one a Set can be
// logged for. The latest Exercise is the furthest the lifter has reached: they
// move freely among the Exercises up to it, and only Done on it moves past it.
// This decides which Exercise is current and which is the latest, where Done
// goes, whose turn it is in a Superset, and where an Exercise done out of
// order, added or put in a Superset goes in the Workout's order. Nothing here
// touches the database: the commands in workouts.ts load where the Workout
// stands, make their move and save what it comes to, and workout-reads.ts
// reads it out through here.
//
// The Workout's Exercises fall into groups (see groupsOf), each a page the
// lifter reaches one at a time: each Exercise on its own; the Exercises of a
// Superset, which stand together in the order and are done in turn; or the
// Exercises of an Interval block, which stand together too and are done
// against its clock. Reaching a group reaches all of it, and its current
// Exercise is the one due: a block's first.

// Where an Exercise stands in a Workout. In one in progress, one Exercise at a
// time is current: the one on screen, and the only one a Set can be logged
// for. Any other is done (see isDone) or still to do, warmed up or not. In a
// finished Workout an Exercise is done or skipped, by whether it has Sets, a
// warm-up's enough: finishing leaves out one that isn't done, so one with
// warm-ups alone is from before it did, or was corrected since, and stays as
// it is.
export type ExerciseState = 'to do' | 'current' | 'done' | 'skipped';

// What decides an Exercise entry's state, and the Superset or Interval block
// it's in, if any: whether it's done (see isDone), and whether it has any Set,
// a warm-up's included. An Exercise of a block takes no Sets: it counts as
// both once its block has started, as what it did is the block's. Wherever
// entries are asked for here, they're the ones still in the Workout, in the
// Workout's order.
export type EntryFacts = {
  id: string;
  isDone: boolean;
  hasSets: boolean;
  supersetId: string | null;
  intervalBlockId: string | null;
};

// What also decides whose turn it is in a Superset: how many working Sets it
// has, drops left out; how many Sets are still planned for it; and whether
// the next one planned is a drop, which follows straight on.
export type TurnFacts = EntryFacts & {
  workingSets: number;
  plannedLeft: number;
  dropPlannedNext: boolean;
};

// What decides an entry's state and whose turn it is, from its Sets as
// logged and its planned Sets in order, and for an Exercise of an Interval
// block whether the block has started: the one place it's worked out, for
// the Workout's commands and its read alike.
export function turnFactsOf(entry: {
  id: string;
  supersetId: string | null;
  intervalBlockId: string | null;
  blockStarted: boolean;
  sets: { isWarmUp: boolean; isDrop: boolean }[];
  plannedSets: { isDrop: boolean }[];
}): TurnFacts {
  return {
    id: entry.id,
    supersetId: entry.supersetId,
    intervalBlockId: entry.intervalBlockId,
    isDone: isDoneWith(entry.sets, entry.blockStarted),
    hasSets: entry.sets.length > 0 || entry.blockStarted,
    workingSets: entry.sets.filter(set => !set.isWarmUp && !set.isDrop).length,
    plannedLeft: entry.plannedSets.length,
    dropPlannedNext: entry.plannedSets[0]?.isDrop ?? false,
  };
}

// Where a Workout in progress stands: the entry on screen, and the latest
// one, the furthest the lifter has reached; in a Superset, any of its
// Exercises. With Exercises in the Workout, a null latest means they've
// reached its end, past its last Exercise; a null current then means the end
// is on screen. An empty Workout has neither.
export type Standing = { currentEntryId: string | null; latestEntryId: string | null };

// What a move comes to: where the Workout stands after it, and when it
// changes the Workout's order, every entry's ID in the new order.
export type Moved = Standing & { order?: string[] };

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

// What groups an Exercise with others: the Superset or the Interval block
// it's in. Null for an Exercise on its own.
type Grouped = { supersetId: string | null; intervalBlockId: string | null };

// The key the Exercises of one group share: their Superset's, or their
// block's, apart from any Superset's. Null for an Exercise on its own.
export function groupKeyOf(entry: Grouped): string | null {
  if (entry.supersetId !== null) return `superset ${entry.supersetId}`;
  return entry.intervalBlockId ? `block ${entry.intervalBlockId}` : null;
}

// A list of Exercises in groups, in its order: the Exercises of a Superset
// together, those of an Interval block together, each other Exercise on its
// own. A group's entries stand next to each other, so a group is a stretch
// of them. A Workout's order falls into groups, each a page on its screen,
// and moves a group as one.
export function groupsOf<E extends Grouped>(entries: E[]): E[][] {
  const groups: E[][] = [];
  for (const entry of entries) {
    const last = groups[groups.length - 1];
    const key = groupKeyOf(entry);
    if (last && key !== null && groupKeyOf(last[0]) === key) {
      last.push(entry);
    } else {
      groups.push([entry]);
    }
  }
  return groups;
}

// The Exercise due on a Superset's page as it's come to, from another page or
// at the start: of those in the turn (see inTurn), the one with the fewest
// working Sets, the first of them on a tie. An Exercise on its own is its
// page's.
export function dueOn<E extends TurnFacts>(page: E[]): E {
  return inTurn(page).reduce((due, entry) => (entry.workingSets < due.workingSets ? entry : due));
}

// The Exercises of a Superset that take turns: those with Sets still
// planned, so one whose plan is done drops out; or with none planned for any,
// all of them.
function inTurn<E extends TurnFacts>(page: E[]): E[] {
  const planned = page.filter(entry => entry.plannedLeft > 0);
  return planned.length > 0 ? planned : page;
}

// Where the page holding the entry at `index` starts and ends, by index.
function spanAt(entries: Placed[], index: number): { start: number; end: number } {
  const key = groupKeyOf(entries[index]);
  let start = index;
  let end = index;
  if (key !== null) {
    while (start > 0 && groupKeyOf(entries[start - 1]) === key) start--;
    while (end < entries.length - 1 && groupKeyOf(entries[end + 1]) === key) end++;
  }
  return { start, end };
}

function entryOf<E extends EntryFacts>(entries: E[], id: string | null): E | undefined {
  return entries.find(entry => entry.id === id);
}

function indexOf(entries: Placed[], id: string | null): number {
  return entries.findIndex(entry => entry.id === id);
}

// What places an entry on its page: its ID, and its Superset or block.
type Placed = Pick<EntryFacts, 'id'> & Grouped;

// The entries of the page holding the entry `id`; none when it isn't there.
export function pageHolding<E extends Placed>(entries: E[], id: string | null): E[] {
  const at = indexOf(entries, id);
  if (at === -1) return [];
  const { start, end } = spanAt(entries, at);
  return entries.slice(start, end + 1);
}

function onSamePage(entries: EntryFacts[], a: string | null, b: string | null): boolean {
  return a !== null && pageHolding(entries, a).some(entry => entry.id === b);
}

// The entry to stand on in the page holding `id`, come to from elsewhere: the
// Exercise due there. Null stays null, the end.
function landOn(entries: TurnFacts[], id: string | null): string | null {
  if (id === null) return null;
  return dueOn(pageHolding(entries, id)).id;
}

// Whether an Exercise is done: it has a working Set, as warming up for it isn't
// doing it, or its Interval block has started. Done, the button, waits for it,
// and finishing leaves out of the Workout an Exercise that isn't, any warm-ups
// with it. It takes an entry as it's read, with its Sets and its block.
export function isDone(entry: {
  sets: readonly { isWarmUp: boolean }[];
  inBlock?: { block: { clock: { startedAt: Date | null } } } | null;
}): boolean {
  return isDoneWith(entry.sets, Boolean(entry.inBlock?.block.clock.startedAt));
}

function isDoneWith(sets: readonly { isWarmUp: boolean }[], blockStarted: boolean): boolean {
  return blockStarted || sets.some(set => !set.isWarmUp);
}

// Where an Exercise of a Workout in progress stands (see ExerciseState).
function stateOf(entry: EntryFacts, currentEntryId: string | null): ExerciseState {
  if (entry.id === currentEntryId) return 'current';
  return entry.isDone ? 'done' : 'to do';
}

// Whether the lifter has been past the Workout's last Exercise.
function endReached(standing: Standing, entries: EntryFacts[]): boolean {
  return entries.length > 0 && entryOf(entries, standing.latestEntryId) === undefined;
}

// How far into the Workout's order the lifter has reached: the index of the
// latest page's last Exercise, or the number of entries once the end is
// reached.
function reached(standing: Standing, entries: EntryFacts[]): number {
  const latest = indexOf(entries, standing.latestEntryId);
  return latest === -1 ? entries.length : spanAt(entries, latest).end;
}

// The Exercise Done goes to from the page ending at `index`: the next one
// after it still to do. Null with none, which is the end.
function nextToDoAfter(entries: EntryFacts[], index: number): string | null {
  return entries.slice(index + 1).find(entry => !entry.isDone)?.id ?? null;
}

// A list's order, by ID, with the rows `moving` taken out and put back
// together at `place` among the rest: how many of the others come before
// them. A Workout's moves and a Category's both go by it.
export function orderWith(list: { id: string }[], moving: string[], place: number): string[] {
  const others = list.map(row => row.id).filter(id => !moving.includes(id));
  return [...others.slice(0, place), ...moving, ...others.slice(place)];
}

// Where Exercises brought to the place reached go, among `others`, the
// Workout's entries but those: just after the latest page once one of its
// Exercises is done, as what's done stays done; just before it until then, as
// the new one is done first and the one put off, warmed up or not, comes next.
// At the end once the end is reached.
function placeReached(standing: Standing, others: EntryFacts[]): number {
  const latest = indexOf(others, standing.latestEntryId);
  if (latest === -1) return others.length;
  const { start, end } = spanAt(others, latest);
  const begun = others.slice(start, end + 1).some(entry => entry.isDone);
  return begun ? end + 1 : start;
}

// The moves. Each takes where the Workout in progress stands and hands back
// where it stands afterwards, or throws, saying why, when it isn't allowed.
// Those made on one Exercise are also asked about an Exercise in no Workout in
// progress, one removed or in a Workout finished or deleted since: `standing`
// is undefined then, and each refuses it in its own words.

// A Workout started with Exercises, repeating another, opens on its first
// page: on a Superset, its Exercise due. One started empty has none until an
// Exercise is added.
export function start(entries: TurnFacts[]): Standing {
  const first = entries.length > 0 ? landOn(entries, entries[0].id) : null;
  return { currentEntryId: first, latestEntryId: first };
}

// Why a Set can't be logged for an Exercise, however it's logged: it isn't
// the current one.
export const onlyCurrentTakesSets = 'A Set can only be logged for the current Exercise';

// Logging a Set, which only the current Exercise takes. Where the Workout
// stands doesn't change until it's logged (see turn).
export function logSet(standing: Standing, entryId: string): Standing {
  if (standing.currentEntryId !== entryId) {
    throw new Error(onlyCurrentTakesSets);
  }
  return standing;
}

// Once a Set of a Superset's Exercise is logged, or a drop of it cancelled,
// the turn passes to the next of its Exercises in the turn (see inTurn), in
// the Superset's order, coming round again from the first. It `stays` on the
// same Exercise after a warm-up, or when a drop is planned next. An Exercise
// on its own stays current.
export function turn(
  standing: Standing,
  entries: TurnFacts[],
  entryId: string,
  { stays }: { stays: boolean },
): Standing {
  const page = pageHolding(entries, entryId);
  if (page.length < 2 || stays) return standing;
  const turning = inTurn(page);
  const at = page.findIndex(entry => entry.id === entryId);
  const next =
    turning.find(entry => page.indexOf(entry) > at) ??
    turning.find(entry => page.indexOf(entry) <= at);
  return { ...standing, currentEntryId: next?.id ?? entryId };
}

// Going to an Exercise the lifter has reached, as a swipe does: any one up to
// the latest page, or any at all once the end is reached. Come to from
// another page, it's that page's Exercise due; on the page on screen, as a
// Superset's chips do, the one asked for. It becomes current, to log Sets
// for or correct. Refused for one past the latest page.
export function goTo(
  standing: Standing | undefined,
  entries: TurnFacts[],
  entryId: string,
): Moved {
  const at = indexOf(entries, entryId);
  if (!standing || at === -1) throw new Error('No such Exercise in a Workout in progress');
  if (at > reached(standing, entries)) {
    throw new Error("That Exercise hasn't been reached yet");
  }
  const currentEntryId = onSamePage(entries, standing.currentEntryId, entryId)
    ? entryId
    : landOn(entries, entryId);
  return { currentEntryId, latestEntryId: standing.latestEntryId };
}

// Going to the end, past the last Exercise, once it has been reached.
export function goToEnd(standing: Standing, entries: EntryFacts[]): Standing {
  if (!endReached(standing, entries)) {
    throw new Error("The end of the workout hasn't been reached yet");
  }
  return { currentEntryId: null, latestEntryId: null };
}

// Done: moving on from the latest page once each of its Exercises is done. The
// next Exercise after it still to do becomes current and the latest, the one
// due when it's in a Superset, and with none left the end is reached and
// shown. Refused from any other page, so a second tap can't end the next one
// too, and while an Exercise on it has no working Set, warmed up or not: one is
// put off or removed instead.
export function end(
  standing: Standing | undefined,
  entries: TurnFacts[],
  entryId: string,
): Moved {
  if (standing?.currentEntryId !== entryId) {
    throw new Error("That Exercise isn't the current one");
  }
  if (!onSamePage(entries, entryId, standing.latestEntryId)) {
    throw new Error('Only the latest exercise can move on');
  }
  const page = pageHolding(entries, entryId);
  if (!page.every(entry => entry.isDone)) {
    throw new Error(
      page.length > 1
        ? 'Log a working set of each exercise before moving on'
        : 'Log a working set before moving on',
    );
  }
  const next = landOn(entries, nextToDoAfter(entries, indexOf(entries, page[page.length - 1].id)));
  return { currentEntryId: next, latestEntryId: next };
}

// Doing an Exercise still to do now, out of the Workout's order: it moves to
// the place reached (see placeReached), with its Superset when it's in one
// not reached yet, and becomes current and the latest, so the order stays
// the order the Exercises were done in. One in a Superset already reached is
// just made current. Nothing changes when it's both already. Refused for a
// done Exercise: adding the same Exercise again does more of it.
export function doNow(
  standing: Standing | undefined,
  entries: TurnFacts[],
  entryId: string,
): Moved {
  const chosen = entryOf(entries, entryId);
  if (!standing || !chosen) throw new Error('No such Exercise in a Workout in progress');
  if (chosen.isDone) throw new Error('That Exercise is done: add it again to do more');
  if (standing.currentEntryId === entryId && standing.latestEntryId === entryId) return standing;
  const page = pageHolding(entries, entryId);
  if (page.length > 1 && indexOf(entries, page[0].id) <= reached(standing, entries)) {
    return { currentEntryId: entryId, latestEntryId: standing.latestEntryId };
  }
  const moving = page.map(entry => entry.id);
  const others = entries.filter(entry => !moving.includes(entry.id));
  return {
    currentEntryId: entryId,
    latestEntryId: entryId,
    order: orderWith(entries, moving, placeReached(standing, others)),
  };
}

// Adding an Exercise, or an Interval block's Exercises: they go in at the
// place reached (see placeReached), together, and the first becomes current
// and the latest. `entries` have the new ones last.
export function add(standing: Standing, entries: EntryFacts[], adding: string[]): Moved {
  const others = entries.filter(entry => !adding.includes(entry.id));
  return {
    currentEntryId: adding[0],
    latestEntryId: adding[0],
    order: orderWith(entries, adding, placeReached(standing, others)),
  };
}

// Putting another Exercise in a Superset with the one on the latest page,
// as "Superset with…" does: `joiningId` goes right after the latest page's
// last Exercise. Only one still to do joins, never one done, nor one in the
// Superset already. Where the Workout stands doesn't change: the Exercise on
// screen stays current. `entries` have a new one last.
export function join(
  standing: Standing | undefined,
  entries: EntryFacts[],
  entryId: string,
  joiningId: string,
): Moved {
  if (!standing || !entryOf(entries, entryId)) {
    throw new Error('No such Exercise in a Workout in progress');
  }
  if (!onSamePage(entries, entryId, standing.latestEntryId)) {
    throw new Error('Only the latest exercise can be put in a superset');
  }
  const joining = entryOf(entries, joiningId);
  if (!joining) throw new Error('No such Exercise in the workout');
  if (entryOf(entries, entryId)?.intervalBlockId || joining.intervalBlockId) {
    throw new Error("An interval block's exercises can't be in a superset");
  }
  const page = pageHolding(entries, entryId);
  if (page.includes(joining)) throw new Error('That Exercise is in the superset already');
  if (joining.isDone) throw new Error("An exercise with working sets can't join a superset");
  const others = entries.filter(entry => entry.id !== joiningId);
  const last = indexOf(others, page[page.length - 1].id);
  return { ...standing, order: orderWith(entries, [joiningId], last + 1) };
}

// Taking an Exercise out of its Superset: done, it goes just before the
// Superset, among what's been done; still to do, warmed up or not, just after
// it, to come next. When it was current, the turn passes to another of the
// Superset's Exercises, and one of them is the latest when it was.
export function takeOut(standing: Standing, entries: TurnFacts[], entryId: string): Moved {
  const leaving = entryOf(entries, entryId);
  const page = pageHolding(entries, entryId);
  if (!leaving || leaving.supersetId === null || page.length < 2) {
    throw new Error("That Exercise isn't in a superset");
  }
  const staying = page.filter(entry => entry !== leaving);
  const others = entries.filter(entry => entry !== leaving);
  const place = leaving.isDone
    ? indexOf(others, staying[0].id)
    : indexOf(others, staying[staying.length - 1].id) + 1;
  return {
    currentEntryId:
      standing.currentEntryId === entryId ? dueOn(staying).id : standing.currentEntryId,
    latestEntryId: standing.latestEntryId === entryId ? staying[0].id : standing.latestEntryId,
    order: orderWith(entries, [entryId], place),
  };
}

// Removing an Exercise. `entries` still have it. From a Superset, the turn
// passes to another of its Exercises when it was current, and one of them is
// the latest when it was. On its own, when it was the latest, the next one
// still to do after it is the latest, or the end is reached; when it was
// current, the one after it in the order is: the new latest when it was the
// latest too, and the end with none after it. With none left, the Workout is
// empty.
export function remove(standing: Standing, entries: TurnFacts[], entryId: string): Standing {
  const at = indexOf(entries, entryId);
  if (at === -1) return standing;
  if (entries.length === 1) return { currentEntryId: null, latestEntryId: null };
  const page = pageHolding(entries, entryId);
  if (page.length > 1) {
    const staying = page.filter(entry => entry.id !== entryId);
    return {
      currentEntryId:
        standing.currentEntryId === entryId ? dueOn(staying).id : standing.currentEntryId,
      latestEntryId: standing.latestEntryId === entryId ? staying[0].id : standing.latestEntryId,
    };
  }
  const wasLatest = standing.latestEntryId === entryId;
  const latestEntryId = wasLatest
    ? landOn(entries, nextToDoAfter(entries, at))
    : standing.latestEntryId;
  const after = landOn(entries, entries[at + 1]?.id ?? null);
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

// The Exercise due on each of a Workout in progress's pages, by entry ID: on
// the page on screen, the current one; on any other, the one coming to it
// would make current (see dueOn).
export function dueOnEachPage(
  standing: Pick<Standing, 'currentEntryId'>,
  entries: TurnFacts[],
): string[] {
  return groupsOf(entries).map(
    page => page.find(entry => entry.id === standing.currentEntryId)?.id ?? dueOn(page).id,
  );
}

// Whether a drop set is under way for the entry `entryId`: Drop set was
// pressed after the Set `dropFromSetId`, which is still the entry's last Set
// and one a drop follows, and the entry is still current. `lastSet` is the
// entry's last Set, if it has one.
export function isDropUnderWay(
  workout: { currentEntryId: string | null; dropFromSetId: string | null },
  entryId: string,
  lastSet: { id: string; isWarmUp: boolean } | undefined,
): boolean {
  return (
    workout.dropFromSetId !== null &&
    workout.currentEntryId === entryId &&
    lastSet?.id === workout.dropFromSetId &&
    !lastSet.isWarmUp
  );
}

// Whether a warm-up is under way for the entry `entryId`: Warm-up was pressed
// for it, and it's still current.
export function isWarmUpUnderWay(
  workout: { currentEntryId: string | null; warmUpUnderWay: boolean },
  entryId: string,
): boolean {
  return workout.warmUpUnderWay && workout.currentEntryId === entryId;
}

// What a Workout shows of where it stands, finished or in progress, from
// where its row says it stands. A finished Workout has no current Exercise,
// no latest one, no end reached and none next, and an entry no longer in the
// Workout isn't current. Next is the Exercise still to do after the latest
// page, which Done goes to.
export function standingToShow(
  workout: Standing & { isFinished: boolean },
  entries: EntryFacts[],
): ShownStanding {
  if (workout.isFinished) {
    return {
      states: entries.map(entry => (entry.hasSets ? 'done' : 'skipped')),
      currentEntryId: null,
      latestEntryId: null,
      endReached: false,
      nextEntryId: null,
    };
  }
  const currentEntryId = entryOf(entries, workout.currentEntryId)?.id ?? null;
  const latest = indexOf(entries, workout.latestEntryId);
  return {
    states: entries.map(entry => stateOf(entry, currentEntryId)),
    currentEntryId,
    latestEntryId: latest === -1 ? null : entries[latest].id,
    endReached: endReached(workout, entries),
    nextEntryId: latest === -1 ? null : nextToDoAfter(entries, spanAt(entries, latest).end),
  };
}
