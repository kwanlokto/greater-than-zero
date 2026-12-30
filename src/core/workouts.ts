// Workouts and their Sets: starting one, empty, from a Category's starting
// Exercises or by repeating a finished one, going through its Exercises one at
// a time, logging, correcting and deleting Sets, the rest between them,
// finishing, and backfilling or correcting past ones.

import {
  and,
  asc,
  between,
  desc,
  eq,
  inArray,
  isNotNull,
  ne,
  sql,
  type SQL,
} from 'drizzle-orm';

import type { Categories } from './categories';
import * as currentExercise from './current-exercise';
import type { ExerciseState, Moved, Standing, TurnFacts } from './current-exercise';
import { endLoneSupersets, saveOrder } from './exercise-order';
import type { Exercise } from './exercises';
import {
  blockHoldsOn,
  clockOf,
  insertBlock,
  lastResultsOf,
  type InBlock,
  type LastBlockResult,
  type WorkoutEntries,
} from './interval-blocks';
import { endClock, type BlockSettings } from './interval-clock';
import { calendarWeeks, isLocalDate, localDateOf, relativeToToday } from './local-dates';
import {
  moveInList,
  notDeleted,
  positionAfterLast,
  positionBeforeFirst,
  softDelete,
} from './records';
import {
  exerciseEntries,
  exercises,
  intervalBlocks,
  plannedSets,
  sets,
  workouts,
  type TrackingType,
  type WeightUnit,
} from './schema';
import {
  finished,
  inProgress,
  workingSetsOf,
  type LoggedSet,
  type SessionHistory,
  type SessionSet,
  type UsualLength,
} from './session-history';
import { startsWith } from './starting-exercises';
import type { TrackerDatabase } from './tracker';
import { heavierBy, problemWithWeight, type EnteredWeight, type Weight } from './weights';
import type { WorkoutReads } from './workout-reads';

// What the lifter enters for a Set. Each command says which unit the weight is
// in. For a bodyweight Exercise the weight is the added weight: null for plain
// bodyweight, positive for a belt or vest, negative when assisted.
export type SetValues = {
  weight: number | null;
  reps: number;
  // A working Set unless marked as a warm-up.
  isWarmUp?: boolean;
};

// What's written for a Set: the lifter's values, and whether it's a drop
// set, which the lifter doesn't say. A planned drop is one, and so is a new
// Set while a drop set is under way (see startDropSet).
type LoggedValues = SetValues & { isDrop?: boolean };

export type WorkoutSet = {
  id: string;
  // As entered, in weightUnit. Never rewritten when the display unit changes.
  weight: number | null;
  weightUnit: WeightUnit;
  // What to show: the weight in the display unit, to at most one decimal place.
  // Null when the Set has no weight.
  displayWeight: Weight | null;
  reps: number;
  isWarmUp: boolean;
  // A drop set: it belongs to the nearest Set before it that isn't one.
  isDrop: boolean;
  loggedAt: Date;
  // Logged by confirming a planned Set, rather than any other way.
  fromPlan: boolean;
};

// A Set a Workout plans to do, pre-filled for the lifter to confirm as they do
// it, when the Workout repeats a finished one (see plannedFrom). It isn't a
// logged Set until then.
export type PlannedSet = {
  id: string;
  // In weightUnit, which it's shown and confirmed in: the unit of the Set it's
  // filled in from. Null for plain bodyweight.
  weight: number | null;
  weightUnit: WeightUnit;
  reps: number;
  // Planned as the Exercise's warm-up, ahead of the others.
  isWarmUp: boolean;
  // Planned as a drop set, when it repeats one, after the Set it drops from.
  isDrop: boolean;
};

// An Exercise within a Workout, with its Sets in the order logged, its warm-up
// first, then the Sets still planned for it, in order, and where it stands in
// the Workout.
export type ExerciseEntry = {
  id: string;
  exercise: Exercise;
  // The Superset it's done in, in turn with the others that share it, which
  // stand next to it in the Workout's order. Null when it's done on its own.
  supersetId: string | null;
  // The Interval block it's done in, by ID and with its part there, the
  // others of the block standing next to it. It takes no Sets. Null for an
  // Exercise done with Sets.
  intervalBlockId: string | null;
  inBlock: InBlock | null;
  sets: WorkoutSet[];
  plannedSets: PlannedSet[];
  state: ExerciseState;
  // In a Workout in progress, the Exercise due on its page: on the page on
  // screen the current one, and on any other the one coming to it would make
  // current. Each Exercise on its own is due on its page. Never in a finished
  // Workout.
  isDue: boolean;
  // Drop set was pressed after its last Set, so the Set it takes next is a
  // drop of that one. Only ever the current Exercise's (see
  // currentExercise.isDropUnderWay).
  dropUnderWay: boolean;
  // Warm-up was pressed, so the Set it takes next is its warm-up, ahead of
  // any planned. Only ever the current Exercise's (see
  // currentExercise.isWarmUpUnderWay).
  warmUpUnderWay: boolean;
};

export type Workout = {
  id: string;
  // The phone's local calendar date the Workout counts toward, as YYYY-MM-DD:
  // the date it started on, or the earlier one it was backfilled onto.
  localDate: string;
  startedAt: Date;
  finishedAt: Date | null;
  // Added afterwards onto an earlier date, to backfill a session that wasn't
  // logged at the time. It's not being done as it's logged, so it has no rest,
  // and its start and finish times are only when it was entered.
  isBackfilled: boolean;
  // When the current rest ends; the timer shows the time left until then.
  restEndsAt: Date | null;
  // The Category it's in, or null for none: one the lifter gave it, or the
  // one of the Workout it repeats.
  categoryId: string | null;
  // That Category's name as it is now, e.g. after a rename. Null with none.
  categoryName: string | null;
  // It started in that Category, so it stays in it (see canChangeCategory).
  startedInCategory: boolean;
  // In the Workout's order, which a repeat follows.
  entries: ExerciseEntry[];
  // While it's in progress: the entry on screen; the latest, the furthest
  // the lifter has reached, up to which they move freely; whether they've
  // reached the end, past the last Exercise; and the entry Done on the latest
  // goes to. Each null, or false, with none, and in a finished Workout.
  currentEntryId: string | null;
  latestEntryId: string | null;
  endReached: boolean;
  nextEntryId: string | null;
};

// Where a new Workout goes: today, unless it's backfilling an earlier date.
// Repeating a finished Workout, it's a copy of that Workout's Exercises, in
// its Category, with as many Sets planned as were logged then (see
// plannedFrom). Otherwise it starts empty, in no Category. A Category's
// Workout is started with startCategory.
export type NewWorkout = {
  localDate?: string;
  // The finished Workout to repeat. On its own, and only onto today.
  repeatOf?: string;
  // The Category an empty Workout is in, as "Start new workout" on its list
  // starts it. None without one. Not with repeatOf, which keeps its own.
  categoryId?: string;
};

// What a new Workout starts with: its Exercises in order, each with the Sets
// planned for it, and those done together in a Superset sharing a key, which
// the new Workout gives fresh. Those of an Interval block share its key and
// numbers, and have their parts in it and nothing planned: the new Workout
// gives each block afresh, not started.
type WorkoutPlan = {
  exerciseId: string;
  supersetId: string | null;
  block: PlannedBlock | null;
  sets: Omit<PlannedSet, 'id'>[];
}[];

// An Exercise's part in a block a new Workout starts with, and the block's.
export type PlannedBlock = {
  key: string;
  settings: BlockSettings;
  weight: number | null;
  weightUnit: WeightUnit | null;
  targetReps: number | null;
};

// An Exercise entry with what the lifter sees beside it while logging.
export type EntryToLog = ExerciseEntry & {
  // The Exercise's working Sets from the most recent finished Workout before
  // this one with one in it, to beat; null when there's none. So a past or
  // backfilled Workout sees the session before it, and one where the Exercise
  // was only warmed up doesn't hide the one before that.
  lastTime: LastTime | null;
  // "Ready to go heavier": in a Workout in progress, every working Set of the
  // Exercise's most recent session before it, in any Workout, reached the top
  // of the Exercise's rep range as it is now. Worked out when asked, never
  // stored. False otherwise: after a session with no working Set of it, or
  // when it's never been done.
  readyToGoHeavier: boolean;
  // Where the warm-up under way for it starts: the Exercise's max warm-up ever
  // (see SessionHistory.maxWarmUpsOf). Null when it's never been warmed up for,
  // and while none is under way.
  maxWarmUp: SessionSet | null;
  // The weight the warm-up under way works up to, where a weighted Exercise has
  // no max one to start at: its first working Set planned's, or with none
  // planned its best Set's ever (see SessionHistory.bestSetsOf). Null with
  // neither, and wherever it isn't needed.
  warmsUpTo: EnteredWeight | null;
  // In an Interval block, the block's last result, to beat; null with none,
  // and for an Exercise done with Sets.
  lastBlockResult: LastBlockResult | null;
};

// A Workout with each entry as it's logged: what the Workout screens show.
export type WorkoutToLog = Omit<Workout, 'entries'> & { entries: EntryToLog[] };

// An Exercise's working Sets from the most recent finished Workout before the
// one it's asked from.
export type LastTime = {
  // The local date of the Workout they're from.
  localDate: string;
  sets: Omit<WorkoutSet, 'fromPlan'>[];
};

// Why a Set can't be logged for an Exercise of this tracking type, or undefined
// when it can. logSet enforces it; screens use it to decide when to allow logging.
export function problemWithSet(
  trackingType: TrackingType,
  { weight, reps }: SetValues,
): string | undefined {
  const weightProblem = problemWithWeight(trackingType, weight);
  if (weightProblem) return weightProblem;
  if (!Number.isInteger(reps) || reps < 1) return 'A Set needs a whole number of reps, at least 1';
  return undefined;
}

// An Exercise's Sets, logged and still planned, each in order, by which it can
// have a warm-up or not.
type SetsSoFar = {
  sets: Pick<WorkoutSet, 'id' | 'isWarmUp' | 'isDrop'>[];
  plannedSets: Pick<PlannedSet, 'isWarmUp' | 'isDrop'>[];
};

// An Exercise has one warm-up at most, and it comes first. So in a Workout in
// progress one is started only while the Exercise has no Set logged, nor a
// warm-up planned. startWarmUp and logSet enforce it; screens use it to decide
// whether to offer one.
export function canWarmUp(entry: SetsSoFar): boolean {
  return entry.sets.length === 0 && canAddWarmUp(entry);
}

// In a finished Workout, a warm-up that wasn't logged at the time can still be
// added while the Exercise has none, and goes ahead of its other Sets. logSet
// enforces it; screens use it to decide whether to offer one.
export function canAddWarmUp({ sets: logged, plannedSets: planned }: SetsSoFar): boolean {
  return ![...logged, ...planned].some(set => set.isWarmUp);
}

const onlyOneWarmUp = 'An exercise has only one warm-up';
const warmUpComesFirst = 'A warm-up comes before the first working set';

// Why one of an Exercise's Sets can't be marked as its warm-up when it's
// corrected, or undefined when it can: the first, while there's no other and
// it has no drops, one planned or under way for it counting too. One that's a
// warm-up already can stay one. editSet enforces it; screens use it to decide
// whether to offer it.
export function problemWithWarmUpMark(
  entry: SetsSoFar & Pick<ExerciseEntry, 'dropUnderWay'>,
  setId: string,
): string | undefined {
  const { sets: logged, plannedSets: planned, dropUnderWay } = entry;
  const index = logged.findIndex(set => set.id === setId);
  const set = logged[index];
  if (!set || set.isWarmUp) return undefined;
  if (set.isDrop) return "A drop set can't be a warm-up";
  if (!canAddWarmUp(entry)) return onlyOneWarmUp;
  if (index > 0) return warmUpComesFirst;
  // What's still to come is a drop of it only while it's the last logged.
  const next = logged[1] ?? planned[0];
  const hasDrops = next?.isDrop || (dropUnderWay && logged.length === 1);
  return hasDrops ? "A set with drop sets can't be a warm-up" : undefined;
}

// A Workout can be finished only once one of its Exercises is done: a working
// Set logged, or an Interval block started. One with nothing done, or only
// warm-ups, is discarded instead, so History never marks a day with nothing
// done. finishWorkout enforces it; screens use it to decide whether to offer
// Finish or Discard.
export function canFinishWorkout(workout: Pick<Workout, 'entries'>): boolean {
  return workout.entries.some(entry => currentExercise.isDone(entry));
}

// A Workout can be added to a date before today's, to backfill a session that
// wasn't logged; today's are started as they happen. startWorkout enforces it;
// screens use it, with today from useToday, to decide whether to offer adding
// one.
export function canAddWorkoutOn(localDate: string, today: string): boolean {
  return relativeToToday(localDate, today) === 'past';
}

// The time left to rest, in seconds, worked out from the rest's end time so
// it's right whenever it's asked, even after the app has been in the
// background. Zero once the rest is over or when none has started.
export function restSecondsLeft(restEndsAt: Date | null, now: Date): number {
  if (!restEndsAt) return 0;
  return Math.max(0, (restEndsAt.getTime() - now.getTime()) / 1000);
}

// The items at the start of `list` that `keep` holds for, up to the first it
// doesn't.
function takeWhile<T>(list: T[], keep: (item: T) => boolean): T[] {
  const end = list.findIndex(item => !keep(item));
  return end === -1 ? list : list.slice(0, end);
}

// The drops right after a Set at `position` in its Exercise entry, logged or
// planned, by ID: those after it up to the next Set that isn't a drop, which
// go with it. Synchronous, for use in a transaction.
function dropsFollowing(
  tx: TrackerDatabase,
  table: typeof sets | typeof plannedSets,
  { entryId, position }: { entryId: string; position: number },
): string[] {
  const after = tx
    .select({ id: table.id, isDrop: table.isDrop })
    .from(table)
    .where(
      and(
        eq(table.exerciseEntryId, entryId),
        notDeleted(table),
        sql`${table.position} > ${position}`,
      ),
    )
    .orderBy(asc(table.position))
    .all();
  return takeWhile(after, each => each.isDrop).map(each => each.id);
}

// An Exercise's part in a block, and the block's numbers, to start a new
// Workout with it.
function plannedBlockOf(inBlock: InBlock): PlannedBlock {
  const { block, weight, weightUnit, targetReps } = inBlock;
  return { key: block.id, settings: block.settings, weight, weightUnit, targetReps };
}

// The Sets a repeat plans for an Exercise, from those it was done in: as many
// working Sets, each at the weight and reps of the Exercise's best Set (see
// SessionHistory.bestSetsOf), or as it was done when it has none. If it was
// warmed up for, a warm-up comes ahead of them, at the Exercise's max warm-up
// (see SessionHistory.maxWarmUpsOf), even one heavier than they are. Drops come
// after the Set they dropped from, as they were done; one of a day heavier than
// the best, for fewer reps, may be no lighter than it, and is left out. With no
// working Set there are none to plan, nor to warm up for.
function plannedFrom(
  logged: LoggedSet[],
  { best, maxWarmUp }: { best: SessionSet | undefined; maxWarmUp: SessionSet | undefined },
): LoggedSet[] {
  const working = workingSetsOf(logged);
  if (working.length === 0) return [];
  const planned = working.flatMap(({ weight, weightUnit, reps, isDrop }): LoggedSet[] => {
    const done = { weight, weightUnit, reps, isWarmUp: false, isDrop };
    if (!best) return [done];
    if (!isDrop) return [{ ...done, ...best }];
    return heavierBy(done, best) >= 0 ? [] : [done];
  });
  const warmedUp = working.length < logged.length;
  return warmedUp && maxWarmUp
    ? [{ ...maxWarmUp, isWarmUp: true, isDrop: false }, ...planned]
    : planned;
}

// A planned Set not yet confirmed or dropped, whose Exercise is still in the
// Workout. For queries joining planned Sets to their Exercise entries.
function plannedSetStillThere() {
  return and(notDeleted(plannedSets), notDeleted(exerciseEntries));
}

function requireValidSet(trackingType: TrackingType, set: SetValues) {
  const problem = problemWithSet(trackingType, set);
  if (problem) throw new Error(problem);
}

// A YYYY-MM-DD date on the calendar that canAddWorkoutOn allows.
function requireBackfillDate(localDate: string, now: Date) {
  if (!isLocalDate(localDate)) throw new Error(`No such date as ${localDate}`);
  if (!canAddWorkoutOn(localDate, localDateOf(now))) {
    throw new Error('A Workout can only be added to a past date');
  }
}

// Where a Workout stands, as its row keeps it (see Standing), and what's under
// way for the current Exercise: the Set a drop set drops from, or a warm-up.
const standingColumns = {
  currentEntryId: workouts.currentEntryId,
  latestEntryId: workouts.latestEntryId,
  dropFromSetId: workouts.dropFromSetId,
  warmUpUnderWay: workouts.warmUpUnderWay,
};

// Neither a drop set nor a warm-up under way, for a Workout's row.
const nothingUnderWay = { dropFromSetId: null, warmUpUnderWay: false };

// What the numbers of a warm-up under way go by, and an entry with nothing for
// one, or none under way.
type WarmUpStart = Pick<EntryToLog, 'maxWarmUp' | 'warmsUpTo'>;
const noWarmUpStart: WarmUpStart = { maxWarmUp: null, warmsUpTo: null };

type WorkoutDependencies = {
  db: TrackerDatabase;
  now: () => Date;
  history: SessionHistory;
  getFallbackRestSeconds: () => Promise<number>;
  getRestTimerOn: () => Promise<boolean>;
  categories: Pick<Categories, 'requireCategory'>;
  reads: WorkoutReads;
};

export function createWorkouts({
  db,
  now,
  history,
  getFallbackRestSeconds,
  getRestTimerOn,
  categories,
  reads,
}: WorkoutDependencies) {
  const { findWorkout } = reads;

  // Where a new Set goes among the entry's: a warm-up ahead of them all, and any
  // other after them. Positions aren't renumbered when a Set is deleted, so it
  // goes by every one ever logged.
  function newSetPosition(tx: TrackerDatabase, exerciseEntryId: string, isWarmUp: boolean) {
    const position = isWarmUp ? positionBeforeFirst : positionAfterLast;
    return position(tx, sets, sets.position, eq(sets.exerciseEntryId, exerciseEntryId));
  }

  // Synchronous, so startWorkout can check and insert without yielding.
  function idOfWorkoutInProgress(tx: TrackerDatabase = db): string | undefined {
    return tx.select({ id: workouts.id }).from(workouts).where(inProgress()).get()?.id;
  }

  // Adds a Set after the entry's earlier ones, or a warm-up ahead of them, with
  // its weight in weightUnit, as part of a larger transaction, once the entry
  // can take one (see takeSet and requireCanWarmUp), and in a Superset passes
  // the turn. The caller starts its rest.
  // `plannedSetId` is the planned Set it's logged from, when it's confirmed
  // from the plan.
  function insertSetRow(
    tx: TrackerDatabase,
    exerciseEntryId: string,
    set: LoggedValues,
    weightUnit: WeightUnit,
    loggedAt: Date,
    plannedSetId: string | null = null,
  ) {
    const workout = takeSet(tx, exerciseEntryId);
    const { isWarmUp = false, isDrop = false } = set;
    if (isWarmUp) requireCanWarmUp(tx, exerciseEntryId, workout !== undefined);
    // A planned drop was planned after the Set it drops from.
    if (isDrop && plannedSetId === null) requireCanDropFrom(tx, exerciseEntryId);
    tx.insert(sets)
      .values({
        exerciseEntryId,
        position: newSetPosition(tx, exerciseEntryId, isWarmUp),
        weight: set.weight,
        weightUnit,
        reps: set.reps,
        isWarmUp,
        isDrop,
        loggedAt,
        plannedSetId,
      })
      .run();
    if (!workout) return;
    // Any Set logged ends a drop set or a warm-up under way: it's the one, or
    // the lifter went on without it.
    const underWay = workout.dropFromSetId !== null || workout.warmUpUnderWay;
    const ends = underWay ? nothingUnderWay : undefined;
    passTurn(tx, workout, exerciseEntryId, isWarmUp, ends);
  }

  // Has the entry take a Set, or throws when it can't now. In a Workout in
  // progress only the current Exercise takes one: it gives back that Workout,
  // as it stands. A finished Workout takes one for any Exercise.
  function takeSet(tx: TrackerDatabase, exerciseEntryId: string) {
    const inBlock = tx
      .select({ intervalBlockId: exerciseEntries.intervalBlockId })
      .from(exerciseEntries)
      .where(eq(exerciseEntries.id, exerciseEntryId))
      .get()?.intervalBlockId;
    if (inBlock) throw new Error("An interval block's exercises take no sets");
    const workout = workoutInProgressOf(tx, exerciseEntryId);
    if (workout) currentExercise.logSet(workout, exerciseEntryId);
    return workout;
  }

  // Once a Set of the entry is logged or a drop of it cancelled, the turn in a
  // Superset passes on, unless it was a warm-up or a drop is planned next
  // (see currentExercise.turn).
  // `also` sets more of the Workout's columns along with where it stands.
  function passTurn(
    tx: TrackerDatabase,
    workout: { id: string } & Standing,
    exerciseEntryId: string,
    wasWarmUp: boolean,
    also?: Partial<typeof workouts.$inferInsert>,
  ) {
    const entries = entryFactsOf(tx, workout.id);
    const stays =
      wasWarmUp || (entries.find(entry => entry.id === exerciseEntryId)?.dropPlannedNext ?? false);
    const turned = currentExercise.turn(workout, entries, exerciseEntryId, { stays });
    saveStanding(tx, workout, turned, also);
  }

  // The entry's last Set, if it has one.
  function lastSetOf(tx: TrackerDatabase, exerciseEntryId: string) {
    return tx
      .select({ id: sets.id, isWarmUp: sets.isWarmUp })
      .from(sets)
      .where(and(eq(sets.exerciseEntryId, exerciseEntryId), notDeleted(sets)))
      .orderBy(desc(sets.position))
      .limit(1)
      .get();
  }

  // The entry's Sets, logged and still planned, each in order, as its warm-up
  // goes by them.
  function setsSoFarOf(tx: TrackerDatabase, exerciseEntryId: string): SetsSoFar {
    return {
      sets: tx
        .select({ id: sets.id, isWarmUp: sets.isWarmUp, isDrop: sets.isDrop })
        .from(sets)
        .where(and(eq(sets.exerciseEntryId, exerciseEntryId), notDeleted(sets)))
        .orderBy(asc(sets.position))
        .all(),
      plannedSets: tx
        .select({ isWarmUp: plannedSets.isWarmUp, isDrop: plannedSets.isDrop })
        .from(plannedSets)
        .where(and(eq(plannedSets.exerciseEntryId, exerciseEntryId), notDeleted(plannedSets)))
        .orderBy(asc(plannedSets.position))
        .all(),
    };
  }

  // An Exercise has one warm-up at most, ahead of its other Sets: throws when
  // the entry can't take a new one, by canWarmUp in a Workout in progress and by
  // canAddWarmUp in a finished one.
  function requireCanWarmUp(tx: TrackerDatabase, exerciseEntryId: string, isInProgress: boolean) {
    const entry = setsSoFarOf(tx, exerciseEntryId);
    if (!canAddWarmUp(entry)) throw new Error(onlyOneWarmUp);
    if (isInProgress && !canWarmUp(entry)) throw new Error(warmUpComesFirst);
  }

  // Whether a drop set is under way for the entry in `workout`, its Workout
  // in progress, so a new Set logged for it is the drop (see
  // currentExercise.isDropUnderWay). None in no Workout in progress.
  function dropUnderWayFor(
    tx: TrackerDatabase,
    workout: { currentEntryId: string | null; dropFromSetId: string | null } | undefined,
    exerciseEntryId: string,
  ): boolean {
    return (
      workout !== undefined &&
      currentExercise.isDropUnderWay(workout, exerciseEntryId, lastSetOf(tx, exerciseEntryId))
    );
  }

  // A drop set follows a working Set of a weighted Exercise: the entry's last
  // Set, or a drop from it, which it gives back. Throws when it doesn't.
  function requireCanDropFrom(tx: TrackerDatabase, exerciseEntryId: string) {
    const entry = tx
      .select({ trackingType: exercises.trackingType })
      .from(exerciseEntries)
      .innerJoin(exercises, eq(exerciseEntries.exerciseId, exercises.id))
      .where(and(eq(exerciseEntries.id, exerciseEntryId), notDeleted(exerciseEntries)))
      .get();
    if (!entry) throw new Error('No such Exercise in a Workout');
    if (entry.trackingType !== 'weighted') throw new Error('Only a weighted exercise has drop sets');
    const last = lastSetOf(tx, exerciseEntryId);
    if (!last || last.isWarmUp) throw new Error('A drop set follows a working set');
    return last;
  }

  // Adds a Set to the entry's, logged now, and starts its rest: a drop, while a
  // drop set is under way for the entry.
  async function insertSet(exerciseEntryId: string, set: SetValues, weightUnit: WeightUnit) {
    const loggedAt = now();
    db.transaction(tx => {
      const workout = workoutInProgressOf(tx, exerciseEntryId);
      const isDrop = dropUnderWayFor(tx, workout, exerciseEntryId);
      insertSetRow(tx, exerciseEntryId, { ...set, isDrop }, weightUnit, loggedAt);
    });
    await startRest(exerciseEntryId, loggedAt);
  }

  // A logged Set starts a new rest, replacing the one before, lasting the
  // Exercise's own rest length or the default from Settings. In a Superset
  // only the Set that ends a round does, the turn coming back round, and its
  // rest lasts the longest of its Exercises'. A Set with a drop planned next
  // starts none: the drop follows straight on. Nor does any Set while the
  // rest timer is switched off in Settings. Either way, no rest runs on from
  // before.
  async function startRest(exerciseEntryId: string, loggedAt: Date) {
    const fallbackSeconds = await getFallbackRestSeconds();
    const timerOn = await getRestTimerOn();
    db.transaction(tx => {
      // Only during a Workout: Sets added to a finished one don't start a
      // rest.
      const workout = workoutInProgressOf(tx, exerciseEntryId);
      if (!workout) return;
      const backfilled = tx
        .select({ isBackfilled: workouts.isBackfilled })
        .from(workouts)
        .where(eq(workouts.id, workout.id))
        .get();
      // A backfilled Workout isn't being done as it's logged.
      if (backfilled?.isBackfilled) return;
      const entries = entryFactsOf(tx, workout.id);
      const page = currentExercise.pageHolding(entries, exerciseEntryId);
      const logged = page.findIndex(entry => entry.id === exerciseEntryId);
      const turnedTo = page.findIndex(entry => entry.id === workout.currentEntryId);
      const rests = timerOn && !page[logged]?.dropPlannedNext && !(turnedTo > logged);
      const restSeconds = rests
        ? Math.max(...restLengthsOf(tx, page.map(entry => entry.id), fallbackSeconds))
        : 0;
      tx.update(workouts)
        .set({ restEndsAt: rests ? new Date(loggedAt.getTime() + restSeconds * 1000) : null })
        .where(eq(workouts.id, workout.id))
        .run();
    });
  }

  // Each of these entries' rest lengths, in seconds: its Exercise's own, or
  // `fallbackSeconds`, the default from Settings.
  function restLengthsOf(tx: TrackerDatabase, entryIds: string[], fallbackSeconds: number) {
    return tx
      .select({ restSeconds: exercises.defaultRestSeconds })
      .from(exerciseEntries)
      .innerJoin(exercises, eq(exerciseEntries.exerciseId, exercises.id))
      .where(inArray(exerciseEntries.id, entryIds))
      .all()
      .map(({ restSeconds }) => restSeconds ?? fallbackSeconds);
  }

  // The IDs of a Workout's Exercise entries, for use in a subquery.
  function entryIdsOf(tx: TrackerDatabase, workoutId: string) {
    return tx
      .select({ id: exerciseEntries.id })
      .from(exerciseEntries)
      .where(eq(exerciseEntries.workoutId, workoutId));
  }

  // For a transaction that has just taken Sets from an Exercise entry: throws,
  // rolling it back, if that left the entry's Workout finished with no Set nor
  // Interval block, since a finished Workout keeps at least one. A warm-up is
  // enough: once it's in History, what's in a Workout is the lifter's to put
  // right, and nothing goes by itself.
  function requireFinishedWorkoutKeepsASet(tx: TrackerDatabase, exerciseEntryId: string) {
    const workout = tx
      .select({ id: workouts.id })
      .from(exerciseEntries)
      .innerJoin(workouts, eq(exerciseEntries.workoutId, workouts.id))
      .where(and(eq(exerciseEntries.id, exerciseEntryId), finished()))
      .get();
    if (workout && !entryFactsOf(tx, workout.id).some(entry => entry.hasSets)) {
      throw new Error(
        'A finished Workout keeps a Set or an Interval block: delete the Workout instead',
      );
    }
  }

  // Soft-deletes the Workout with its Exercise entries and Sets, all together,
  // if it also matches `where`. Returns whether it did.
  function softDeleteWorkout(id: string, where: SQL | undefined): boolean {
    const deletedAt = now();
    return db.transaction(tx => {
      // Its rest ends with it.
      const deleted = softDelete(tx, workouts, and(eq(workouts.id, id), where), deletedAt, {
        restEndsAt: null,
      });
      return deleted.length > 0;
    });
  }

  // The Workout in progress that the Exercise entry is in, with where it
  // stands. Undefined when the entry was removed, or its Workout is finished
  // or deleted. Synchronous, for use in a transaction.
  function workoutInProgressOf(tx: TrackerDatabase, exerciseEntryId: string) {
    return tx
      .select({ id: workouts.id, ...standingColumns })
      .from(exerciseEntries)
      .innerJoin(workouts, eq(exerciseEntries.workoutId, workouts.id))
      .where(
        and(eq(exerciseEntries.id, exerciseEntryId), notDeleted(exerciseEntries), inProgress()),
      )
      .get();
  }

  // A Workout's Exercise entries still in it, in its order, with what decides
  // their states and whose turn it is in a Superset (see turnFactsOf), from
  // their Sets as the Workout's read has them. Synchronous, for use in a
  // transaction.
  function entryFactsOf(tx: TrackerDatabase, workoutId: string): TurnFacts[] {
    const inWorkout = and(eq(exerciseEntries.workoutId, workoutId), notDeleted(exerciseEntries));
    const entries = tx
      .select({
        id: exerciseEntries.id,
        supersetId: exerciseEntries.supersetId,
        intervalBlockId: exerciseEntries.intervalBlockId,
        blockStartedAt: intervalBlocks.startedAt,
      })
      .from(exerciseEntries)
      .leftJoin(intervalBlocks, eq(exerciseEntries.intervalBlockId, intervalBlocks.id))
      .where(inWorkout)
      .orderBy(asc(exerciseEntries.position))
      .all();
    const logged = tx
      .select({ entryId: sets.exerciseEntryId, isWarmUp: sets.isWarmUp, isDrop: sets.isDrop })
      .from(sets)
      .innerJoin(exerciseEntries, eq(sets.exerciseEntryId, exerciseEntries.id))
      .where(and(inWorkout, notDeleted(sets)))
      .all();
    const planned = tx
      .select({ entryId: plannedSets.exerciseEntryId, isDrop: plannedSets.isDrop })
      .from(plannedSets)
      .innerJoin(exerciseEntries, eq(plannedSets.exerciseEntryId, exerciseEntries.id))
      .where(and(inWorkout, notDeleted(plannedSets)))
      .orderBy(asc(plannedSets.position))
      .all();
    return entries.map(({ blockStartedAt, ...entry }) =>
      currentExercise.turnFactsOf({
        ...entry,
        blockStarted: blockStartedAt !== null,
        sets: logged.filter(set => set.entryId === entry.id),
        plannedSets: planned.filter(set => set.entryId === entry.id),
      }),
    );
  }

  // Saves where a move leaves a Workout: the one place its current and
  // latest entries are written. `workout` is as it stood before, and nothing
  // is written for what the move left as it was. `also` sets more of the
  // Workout's columns along with them. As part of a larger transaction.
  function saveStanding(
    tx: TrackerDatabase,
    workout: { id: string } & Standing,
    { currentEntryId, latestEntryId }: Standing,
    also?: Partial<typeof workouts.$inferInsert>,
  ) {
    const changed =
      currentEntryId !== workout.currentEntryId || latestEntryId !== workout.latestEntryId;
    // What's under way is the current Exercise's, so it ends once another one
    // is current.
    const ends = currentEntryId !== workout.currentEntryId ? nothingUnderWay : {};
    if (changed || also) {
      tx.update(workouts)
        .set({ ...ends, ...also, currentEntryId, latestEntryId })
        .where(eq(workouts.id, workout.id))
        .run();
    }
  }

  // Makes a move on one Exercise of a Workout in progress, and saves where it
  // leaves the Workout. `move` is one of the Current Exercise's: it's told
  // where the Workout stands, with its entries, or that the entry is in no
  // Workout in progress, which it refuses. As part of a larger transaction.
  function makeMove(
    tx: TrackerDatabase,
    exerciseEntryId: string,
    move: (standing: Standing | undefined, entries: TurnFacts[], entryId: string) => Moved,
  ) {
    const workout = workoutInProgressOf(tx, exerciseEntryId);
    const entries = workout ? entryFactsOf(tx, workout.id) : [];
    const moved = move(workout, entries, exerciseEntryId);
    if (!workout) return;
    // Brought to the place reached, so the order is the order done in.
    if (moved.order) saveOrder(tx, { workoutId: workout.id }, moved.order);
    saveStanding(tx, workout, moved);
  }

  // Planned Sets are a Workout in progress's, and only its current Exercise's
  // are logged, or a planned drop or warm-up cancelled: not another's, nor any
  // left on a finished Workout.
  // As part of the transaction taking one off the plan; `refusal` says why
  // when it can't be.
  function requireCurrentToTakeFromPlan(
    tx: TrackerDatabase,
    exerciseEntryId: string,
    refusal: string,
  ) {
    if (workoutInProgressOf(tx, exerciseEntryId)?.currentEntryId !== exerciseEntryId) {
      throw new Error(refusal);
    }
  }

  // The entry's next planned Set, if it has one left.
  function nextPlannedOf(tx: TrackerDatabase, exerciseEntryId: string) {
    return tx
      .select({
        id: plannedSets.id,
        position: plannedSets.position,
        isWarmUp: plannedSets.isWarmUp,
        isDrop: plannedSets.isDrop,
      })
      .from(plannedSets)
      .where(and(eq(plannedSets.exerciseEntryId, exerciseEntryId), notDeleted(plannedSets)))
      .orderBy(asc(plannedSets.position))
      .limit(1)
      .get();
  }

  // Deleted Sets can't change.
  async function trackingTypeOfEntry(exerciseEntryId: string): Promise<TrackingType> {
    const [exercise] = await db
      .select({ trackingType: exercises.trackingType })
      .from(exerciseEntries)
      .innerJoin(exercises, eq(exerciseEntries.exerciseId, exercises.id))
      .where(and(eq(exerciseEntries.id, exerciseEntryId), notDeleted(exerciseEntries)));
    if (!exercise) throw new Error('No such Exercise in a Workout');
    return exercise.trackingType;
  }

  async function trackingTypeOfSet(setId: string): Promise<TrackingType> {
    const [exercise] = await db
      .select({ trackingType: exercises.trackingType })
      .from(sets)
      .innerJoin(exerciseEntries, eq(sets.exerciseEntryId, exerciseEntries.id))
      .innerJoin(exercises, eq(exerciseEntries.exerciseId, exercises.id))
      .where(and(eq(sets.id, setId), notDeleted(sets)));
    if (!exercise) throw new Error('No such Set');
    return exercise.trackingType;
  }

  // What the warm-up under way for the entry goes by (see EntryToLog.maxWarmUp
  // and warmsUpTo). Its best Set is looked for only where neither a max warm-up
  // nor a planned Set says it.
  async function warmUpStartOf(entry: ExerciseEntry): Promise<WarmUpStart> {
    const { id, trackingType } = entry.exercise;
    const maxWarmUp = (await history.maxWarmUpsOf([id])).get(id);
    if (maxWarmUp) return { maxWarmUp, warmsUpTo: null };
    if (trackingType !== 'weighted') return noWarmUpStart;
    const planned = entry.plannedSets.find(set => !set.isWarmUp && !set.isDrop);
    const upTo = planned ?? (await history.bestSetsOf([id])).get(id);
    if (!upTo) return noWarmUpStart;
    return { maxWarmUp: null, warmsUpTo: { weight: upTo.weight, weightUnit: upTo.weightUnit } };
  }

  // Each entry with its Last time and hint, looked back for once for the
  // whole Workout.
  async function toLog(workout: Workout): Promise<WorkoutToLog> {
    const exerciseIds = workout.entries
      .filter(entry => !entry.inBlock)
      .map(entry => entry.exercise.id);
    const isInProgress = workout.finishedAt === null;
    const before = await history.lookBack(exerciseIds, workout);
    const blocks = currentExercise
      .groupsOf(workout.entries)
      .flatMap(group => {
        const block = group[0].inBlock?.block;
        if (!block) return [];
        const ids = group.map(entry => entry.exercise.id);
        return [{ id: block.id, format: block.settings.format, exerciseIds: ids }];
      });
    const lastResults = await lastResultsOf(db, history, workout, blocks);
    // Looked for only once the lifter has started one, as a Workout in progress
    // is read again after every change.
    const warmingUp = workout.entries.find(entry => entry.warmUpUnderWay);
    const warmUpStart = warmingUp ? await warmUpStartOf(warmingUp) : noWarmUpStart;
    const entries = workout.entries.map((entry): EntryToLog => {
      if (entry.inBlock) {
        const lastBlockResult = lastResults.get(entry.inBlock.block.id) ?? null;
        return {
          ...entry,
          lastTime: null,
          readyToGoHeavier: false,
          ...noWarmUpStart,
          lastBlockResult,
        };
      }
      const { lastTime = null, latestSession = [] } = before.get(entry.exercise.id) ?? {};
      return {
        ...entry,
        lastTime,
        // See EntryToLog.readyToGoHeavier.
        readyToGoHeavier:
          isInProgress &&
          latestSession.length > 0 &&
          latestSession.every(set => set.reps >= entry.exercise.maxReps),
        ...(entry === warmingUp ? warmUpStart : noWarmUpStart),
        lastBlockResult: null,
      };
    });
    return { ...workout, entries };
  }

  // What repeating a finished Workout starts with: its Exercises in its order,
  // each with as many working Sets planned as were logged there, at the
  // Exercise's best Set ever, and a warm-up at its max one ever if it was
  // warmed up for there (see plannedFrom). An Exercise not done in it
  // (see currentExercise.isDone), added from History since, as finishing leaves
  // those out, or finished with a warm-up alone before it did, has the Sets of
  // the most recent Workout it was done in instead, entry by entry. One never
  // done comes along with nothing planned. It stays in the Workout's Category.
  async function repeatPlanOf(workoutId: string) {
    const [source] = await reads.findWorkouts(and(eq(workouts.id, workoutId), finished()));
    if (!source) throw new Error('No such finished Workout');
    const withSets = source.entries.filter(entry => !entry.inBlock);
    const done = new Set(
      withSets.filter(entry => currentExercise.isDone(entry)).map(entry => entry.exercise.id),
    );
    const notDone = withSets
      .map(entry => entry.exercise.id)
      .filter(exerciseId => !done.has(exerciseId));
    const lastDone = await history.latestSetsOf(notDone);
    const exerciseIds = withSets.map(entry => entry.exercise.id);
    const best = await history.bestSetsOf(exerciseIds);
    const maxWarmUps = await history.maxWarmUpsOf(exerciseIds);
    // How many of the entries of each Exercise not done are planned so far.
    const planned = new Map<string, number>();
    const plan: WorkoutPlan = source.entries.map(entry => {
      const { exercise, supersetId, inBlock, sets: logged } = entry;
      const ever = { best: best.get(exercise.id), maxWarmUp: maxWarmUps.get(exercise.id) };
      // A block comes back with its numbers and its parts, not its results.
      if (inBlock) {
        return {
          exerciseId: exercise.id,
          supersetId,
          block: plannedBlockOf(inBlock),
          sets: [],
        };
      }
      if (done.has(exercise.id)) {
        return {
          exerciseId: exercise.id,
          supersetId,
          block: null,
          sets: plannedFrom(logged, ever),
        };
      }
      const nth = planned.get(exercise.id) ?? 0;
      planned.set(exercise.id, nth + 1);
      return {
        exerciseId: exercise.id,
        supersetId,
        block: null,
        sets: plannedFrom(lastDone.get(exercise.id)?.[nth] ?? [], ever),
      };
    });
    return { categoryId: source.categoryId, plan };
  }

  // What a Workout starting today in a Category begins with (see
  // StartsWith): a repeat of its latest finished Workout, or with none,
  // nothing planned.
  async function startingPlanOf(categoryId: string): Promise<WorkoutPlan> {
    const starting = startsWith(db, categoryId);
    return starting.from === 'latest workout' ? (await repeatPlanOf(starting.workout.id)).plan : [];
  }

  // Every finished Workout by ID, the most recently done first, told apart by
  // whether it's the latest of its kind. Workouts in the same Category are one
  // kind. Those in none are one kind when they hold the same Exercises,
  // whatever the order, the weights or the reps.
  async function finishedByKind(): Promise<{ latestOfEach: string[]; earlier: string[] }> {
    const kinds = new Set<string>();
    const latestOfEach: string[] = [];
    const earlier: string[] = [];
    for (const { id, categoryId, exerciseIds } of await history.finishedWorkoutsLatestFirst()) {
      const kind = categoryId
        ? `category ${categoryId}`
        : `exercises ${[...new Set(exerciseIds)].sort().join(' ')}`;
      (kinds.has(kind) ? earlier : latestOfEach).push(id);
      kinds.add(kind);
    }
    return { latestOfEach, earlier };
  }

  // These Workouts, the most recently done first.
  async function latestFirst(ids: string[]): Promise<Workout[]> {
    const found = await reads.findWorkouts(inArray(workouts.id, ids));
    // They come in the order Workouts go in, the earliest first.
    return found.reverse();
  }

  // Starts a Workout with these Exercises planned, the first current: today,
  // or backfilled onto `localDate`. `categoryOf` finds the Category it goes
  // in, if any, inside the transaction, so a Category deleted meanwhile is
  // refused; one that starts in a Category stays in it. Checked and inserted without awaiting in between, so two presses
  // at the same moment can't both start one.
  function begin({
    startedAt,
    localDate,
    plan,
    categoryOf,
  }: {
    startedAt: Date;
    localDate?: string;
    plan: WorkoutPlan;
    categoryOf: (tx: TrackerDatabase) => string | null;
  }): { id: string } {
    return db.transaction(tx => {
      if (idOfWorkoutInProgress(tx)) throw new Error('A Workout is already in progress');
      const categoryId = categoryOf(tx);
      const started = tx
        .insert(workouts)
        .values({
          startedAt,
          localDate: localDate ?? localDateOf(startedAt),
          isBackfilled: localDate !== undefined,
          categoryId,
          startedInCategory: categoryId !== null,
        })
        .returning({ id: workouts.id, ...standingColumns })
        .get();
      // Each Superset planned gets a fresh key: its first new entry's ID.
      const freshKeys = new Map<string, string>();
      // Each block planned is made afresh, by its key.
      const freshBlocks = new Map<string, string>();
      plan.forEach(({ exerciseId, supersetId, block, sets: planned }, position) => {
        const intervalBlockId = block && freshBlockFor(tx, freshBlocks, block);
        const entry = tx
          .insert(exerciseEntries)
          .values({
            workoutId: started.id,
            exerciseId,
            position,
            ...(block && {
              intervalBlockId,
              blockWeight: block.weight,
              blockWeightUnit: block.weightUnit,
              targetReps: block.targetReps,
            }),
          })
          .returning({ id: exerciseEntries.id })
          .get();
        if (supersetId !== null) {
          const key = freshKeys.get(supersetId) ?? entry.id;
          freshKeys.set(supersetId, key);
          tx.update(exerciseEntries)
            .set({ supersetId: key })
            .where(eq(exerciseEntries.id, entry.id))
            .run();
        }
        // An Exercise repeated or starting with nothing logged for it has none.
        if (planned.length > 0) {
          tx.insert(plannedSets)
            .values(
              planned.map((set, index) => ({
                ...set,
                exerciseEntryId: entry.id,
                position: index,
              })),
            )
            .run();
        }
      });
      endLoneSupersets(tx, { workoutId: started.id });
      // One started with Exercises, a repeat or a Category's starting
      // Exercises, opens on its first; an empty Workout has none current
      // until one is added.
      saveStanding(tx, started, currentExercise.start(entryFactsOf(tx, started.id)));
      return { id: started.id };
    });
  }

  // The block made afresh for a block planned by `key`, made once among
  // `fresh`, a new Workout's blocks by key.
  function freshBlockFor(tx: TrackerDatabase, fresh: Map<string, string>, block: PlannedBlock) {
    const made = fresh.get(block.key) ?? insertBlock(tx, block.settings);
    fresh.set(block.key, made);
    return made;
  }

  // Puts new Exercise entries in the Workout, together. In one in progress
  // they go in at the place reached, the first current and the latest (see
  // currentExercise.add), or just after the entry `after`, where the Workout
  // stands not changing. A finished Workout gets them at the end. Gives back
  // their IDs.
  function addEntries(
    tx: TrackerDatabase,
    workoutId: string,
    rows: Omit<typeof exerciseEntries.$inferInsert, 'workoutId' | 'position'>[],
    after?: string,
  ): string[] {
    const workout = tx
      .select({ id: workouts.id, finishedAt: workouts.finishedAt, ...standingColumns })
      .from(workouts)
      .where(and(eq(workouts.id, workoutId), notDeleted(workouts)))
      .get();
    if (!workout) throw new Error('No such Workout');
    // At the end first, then moved into their place in a Workout in progress.
    const first = positionAfterLast(
      tx,
      exerciseEntries,
      exerciseEntries.position,
      eq(exerciseEntries.workoutId, workoutId),
    );
    const ids = rows.map(
      (row, index) =>
        tx
          .insert(exerciseEntries)
          .values({ ...row, workoutId, position: first + index })
          .returning({ id: exerciseEntries.id })
          .get().id,
    );
    if (workout.finishedAt !== null) return ids;
    const entries = entryFactsOf(tx, workoutId);
    if (after !== undefined) {
      const others = entries.filter(entry => !ids.includes(entry.id));
      const place = others.findIndex(entry => entry.id === after) + 1;
      saveOrder(tx, { workoutId }, currentExercise.orderWith(entries, ids, place));
      return ids;
    }
    const added = currentExercise.add(workout, entries, ids);
    if (added.order) saveOrder(tx, { workoutId }, added.order);
    saveStanding(tx, workout, added);
    return ids;
  }

  // Soft-deletes these Exercise entries and their Sets, one after another,
  // taking them out of their Workout. In one in progress, where it stands
  // moves on as removing each one moves it (see currentExercise.remove).
  // Refused when it leaves a finished Workout with nothing in it.
  function removeEntries(tx: TrackerDatabase, entryIds: string[]) {
    let workoutId: string | undefined;
    for (const entryId of entryIds) {
      const workout = workoutInProgressOf(tx, entryId);
      // Read before it goes, for where it stood in the order.
      const entries = workout ? entryFactsOf(tx, workout.id) : [];
      const removed = softDelete(tx, exerciseEntries, eq(exerciseEntries.id, entryId), now());
      if (removed.length === 0) throw new Error('No such Exercise in a Workout');
      requireFinishedWorkoutKeepsASet(tx, entryId);
      workoutId = tx
        .select({ workoutId: exerciseEntries.workoutId })
        .from(exerciseEntries)
        .where(eq(exerciseEntries.id, entryId))
        .get()!.workoutId;
      if (workout) saveStanding(tx, workout, currentExercise.remove(workout, entries, entryId));
    }
    if (workoutId) endLoneSupersets(tx, { workoutId });
  }

  // Finishing a Workout: each of its blocks still running ends `at`, and
  // each never started goes. Synchronous, for use in a transaction.
  function endRunningBlocks(tx: TrackerDatabase, workoutId: string, at: Date) {
    const blockIds = tx
      .selectDistinct({ id: exerciseEntries.intervalBlockId })
      .from(exerciseEntries)
      .where(and(eq(exerciseEntries.workoutId, workoutId), notDeleted(exerciseEntries)))
      .all()
      .flatMap(({ id }) => (id === null ? [] : [id]));
    const blocks = tx
      .select()
      .from(intervalBlocks)
      .where(and(inArray(intervalBlocks.id, blockIds), notDeleted(intervalBlocks)))
      .all();
    for (const block of blocks) {
      if (!block.startedAt) {
        softDelete(tx, intervalBlocks, eq(intervalBlocks.id, block.id), at);
      } else if (!block.endedAt) {
        tx.update(intervalBlocks)
          .set(endClock(clockOf(block), at))
          .where(eq(intervalBlocks.id, block.id))
          .run();
      }
    }
  }

  // A logged Set still there.
  function stillLoggedSet(setId: string) {
    return and(eq(sets.id, setId), notDeleted(sets));
  }

  // The drops of the logged Set `setId`, by ID (see dropsFollowing). None for a
  // drop itself, nor for a warm-up, which is never dropped from: a drop right
  // after one is another Set's, deleted since. Synchronous, for use in a
  // transaction.
  function dropsOfSet(tx: TrackerDatabase, setId: string): string[] {
    const set = tx
      .select({
        entryId: sets.exerciseEntryId,
        position: sets.position,
        isWarmUp: sets.isWarmUp,
        isDrop: sets.isDrop,
      })
      .from(sets)
      .where(stillLoggedSet(setId))
      .get();
    return !set || set.isWarmUp || set.isDrop ? [] : dropsFollowing(tx, sets, set);
  }

  // Puts a warm-up just corrected to a working Set where it was logged among
  // the entry's: a warm-up goes ahead of Sets logged before it when it's added
  // to a finished Workout. It goes after them, and after any drop of the last.
  function moveToWhereLogged(
    tx: TrackerDatabase,
    setId: string,
    { entryId, loggedAt }: { entryId: string; loggedAt: Date },
  ) {
    const others = tx
      .select({ isDrop: sets.isDrop, loggedAt: sets.loggedAt })
      .from(sets)
      .where(and(eq(sets.exerciseEntryId, entryId), ne(sets.id, setId), notDeleted(sets)))
      .orderBy(asc(sets.position))
      .all();
    const earlier = others.filter(each => each.loggedAt < loggedAt).length;
    if (earlier === 0) return;
    const drops = takeWhile(others.slice(earlier), each => each.isDrop).length;
    moveInList(tx, sets, sets.exerciseEntryId, setId, earlier + drops);
  }

  const commands = {
    // Starts a Workout now, recorded on today's date, or on an earlier
    // `localDate` to backfill a session that wasn't logged at the time.
    async startWorkout(start: NewWorkout = {}): Promise<{ id: string }> {
      const { localDate, repeatOf, categoryId } = start;
      const startedAt = now();
      if (localDate !== undefined) requireBackfillDate(localDate, startedAt);
      if (repeatOf !== undefined && (localDate !== undefined || categoryId !== undefined)) {
        throw new Error('A Workout is repeated onto today, on its own');
      }
      if (repeatOf === undefined) {
        return begin({
          startedAt,
          localDate,
          plan: [],
          categoryOf: tx =>
            categoryId === undefined ? null : categories.requireCategory(tx, categoryId).id,
        });
      }
      // A repeat stays in the Category of the Workout it repeats.
      const repeat = await repeatPlanOf(repeatOf);
      return begin({ startedAt, plan: repeat.plan, categoryOf: () => repeat.categoryId });
    },

    // Starts the Category's next Workout now, as Next up says it starts (see
    // StartsWith): a repeat of its latest finished Workout, or empty in it.
    async startCategory(categoryId: string): Promise<{ id: string }> {
      const startedAt = now();
      const plan = await startingPlanOf(categoryId);
      return begin({
        startedAt,
        plan,
        categoryOf: tx => categories.requireCategory(tx, categoryId).id,
      });
    },

    // Done: moves on from the latest Exercise once a working Set is logged for
    // it, to the next one still to do, which becomes current and the latest, or
    // to the end with none left. Refused for any other Exercise, so a second
    // tap can't end the next one too, and for one with no working Set.
    async endExercise(exerciseEntryId: string): Promise<void> {
      const at = now();
      db.transaction(tx => {
        const workout = workoutInProgressOf(tx, exerciseEntryId);
        if (workout && workout.currentEntryId === exerciseEntryId) {
          const holds = blockHoldsOn(tx, entryFactsOf(tx, workout.id), exerciseEntryId, at);
          if (holds === 'not started') throw new Error('Start the block before moving on');
          if (holds === 'running') throw new Error('End the block before moving on');
        }
        makeMove(tx, exerciseEntryId, currentExercise.end);
      });
    },

    // Does an Exercise still to do now, out of the Workout's order: it moves to
    // the place the lifter has reached and becomes current and the latest, the
    // one put off coming next when it has no working Set. Refused for a done
    // Exercise: adding the same Exercise again does more of it.
    async doExerciseNow(exerciseEntryId: string): Promise<void> {
      db.transaction(tx => makeMove(tx, exerciseEntryId, currentExercise.doNow));
    },

    // Goes to an Exercise the lifter has reached, as a swipe does: it becomes
    // current, with its planned Sets as they were, to log or correct Sets.
    // Refused for one past the latest.
    async goToExercise(exerciseEntryId: string): Promise<void> {
      db.transaction(tx => makeMove(tx, exerciseEntryId, currentExercise.goTo));
    },

    // Goes to the end of the Workout in progress, past its last Exercise, once
    // the lifter has reached it.
    async goToWorkoutEnd(workoutId: string): Promise<void> {
      db.transaction(tx => {
        const workout = tx
          .select({ id: workouts.id, ...standingColumns })
          .from(workouts)
          .where(and(eq(workouts.id, workoutId), inProgress()))
          .get();
        if (!workout) throw new Error('That Workout is not in progress');
        saveStanding(tx, workout, currentExercise.goToEnd(workout, entryFactsOf(tx, workoutId)));
      });
    },

    // Soft-deletes the entry and its Sets together, taking the Exercise out of
    // the Workout. In a Workout in progress, the one after it is current when
    // it was, and the next one still to do is the latest when it was.
    async removeExerciseFromWorkout(exerciseEntryId: string): Promise<void> {
      db.transaction(tx => {
        const entry = tx
          .select({ intervalBlockId: exerciseEntries.intervalBlockId })
          .from(exerciseEntries)
          .where(and(eq(exerciseEntries.id, exerciseEntryId), notDeleted(exerciseEntries)))
          .get();
        if (!entry) throw new Error('No such Exercise in a Workout');
        if (entry.intervalBlockId) throw new Error('Remove the whole interval block instead');
        removeEntries(tx, [exerciseEntryId]);
      });
    },

    // Puts another Exercise in a Superset with the one on the latest page of
    // the Workout in progress, as "Superset with…" does: one from the library,
    // added, or one of the Workout's still to do, which leaves any Superset
    // it was in. It goes right after the Superset's Exercises, or after the
    // Exercise, which starts a Superset with it. Refused for one that's done.
    // Gives back the entry that joined.
    async supersetWith(
      exerciseEntryId: string,
      joining: { exerciseId: string } | { entryId: string },
    ): Promise<{ id: string }> {
      return db.transaction(tx => {
        const workout = workoutInProgressOf(tx, exerciseEntryId);
        if (!workout) throw new Error('No such Exercise in a Workout in progress');
        const joiningId =
          'entryId' in joining
            ? joining.entryId
            : tx
                .insert(exerciseEntries)
                .values({
                  workoutId: workout.id,
                  exerciseId: joining.exerciseId,
                  position: positionAfterLast(
                    tx,
                    exerciseEntries,
                    exerciseEntries.position,
                    eq(exerciseEntries.workoutId, workout.id),
                  ),
                })
                .returning({ id: exerciseEntries.id })
                .get().id;
        const entries = entryFactsOf(tx, workout.id);
        const moved = currentExercise.join(workout, entries, exerciseEntryId, joiningId);
        // A new Superset takes the ID of the entry it was made from.
        const supersetId =
          entries.find(entry => entry.id === exerciseEntryId)?.supersetId ?? exerciseEntryId;
        tx.update(exerciseEntries)
          .set({ supersetId })
          .where(inArray(exerciseEntries.id, [exerciseEntryId, joiningId]))
          .run();
        if (moved.order) saveOrder(tx, { workoutId: workout.id }, moved.order);
        endLoneSupersets(tx, { workoutId: workout.id });
        saveStanding(tx, workout, moved);
        return { id: joiningId };
      });
    },

    // Takes an Exercise out of its Superset in the Workout in progress: done,
    // it goes just before the Superset, and still to do, just after it. A
    // Superset left with one Exercise stops being one.
    async takeOutOfSuperset(exerciseEntryId: string): Promise<void> {
      db.transaction(tx => {
        const workout = workoutInProgressOf(tx, exerciseEntryId);
        if (!workout) throw new Error('No such Exercise in a Workout in progress');
        const moved = currentExercise.takeOut(workout, entryFactsOf(tx, workout.id), exerciseEntryId);
        tx.update(exerciseEntries)
          .set({ supersetId: null })
          .where(eq(exerciseEntries.id, exerciseEntryId))
          .run();
        if (moved.order) saveOrder(tx, { workoutId: workout.id }, moved.order);
        endLoneSupersets(tx, { workoutId: workout.id });
        saveStanding(tx, workout, moved);
      });
    },

    // Drop set: the Exercise of the page on screen whose working Set was just
    // logged is to drop from it. It's made current, if another in its
    // Superset had the turn, and the rest stops, as the drop follows straight
    // on. The drop set is under way until a Set is logged for it, which is
    // the drop, or until another Exercise is current. Refused for one not on
    // screen, one not weighted, and one whose last Set is a warm-up or none.
    async startDropSet(exerciseEntryId: string): Promise<void> {
      db.transaction(tx => {
        const workout = workoutInProgressOf(tx, exerciseEntryId);
        if (!workout) throw new Error('No such Exercise in a Workout in progress');
        const onScreen = currentExercise.pageHolding(
          entryFactsOf(tx, workout.id),
          workout.currentEntryId,
        );
        if (!onScreen.some(entry => entry.id === exerciseEntryId)) {
          throw new Error("That Exercise isn't on screen");
        }
        const from = requireCanDropFrom(tx, exerciseEntryId);
        saveStanding(
          tx,
          workout,
          { currentEntryId: exerciseEntryId, latestEntryId: workout.latestEntryId },
          { ...nothingUnderWay, restEndsAt: null, dropFromSetId: from.id },
        );
      });
    },

    // Cancel drop: ends the drop set under way for the Exercise, with no drop
    // logged; or, when its next planned Set is a drop, drops that for good,
    // with the drops planned after it, so the plan goes on to its next working
    // Set. Either way the Set it was to drop from held its rest back, which
    // starts now, unless Sets of other Exercises have been logged since, and in
    // a Superset the turn passes on, as after logging that Set. Nothing
    // happens with neither. Refused for an Exercise in no Workout
    // in progress, and for a planned drop of one that isn't current.
    async cancelDropSet(exerciseEntryId: string): Promise<void> {
      const at = now();
      const cancelled = db.transaction(tx => {
        const workout = workoutInProgressOf(tx, exerciseEntryId);
        if (!workout) throw new Error('No such Exercise in a Workout in progress');
        if (dropUnderWayFor(tx, workout, exerciseEntryId)) {
          passTurn(tx, workout, exerciseEntryId, false, nothingUnderWay);
          return true;
        }
        const planned = nextPlannedOf(tx, exerciseEntryId);
        if (!planned?.isDrop) return false;
        requireCurrentToTakeFromPlan(
          tx,
          exerciseEntryId,
          "Only the current Exercise's planned drops can be cancelled",
        );
        const drops = dropsFollowing(tx, plannedSets, {
          entryId: exerciseEntryId,
          position: planned.position,
        });
        softDelete(tx, plannedSets, inArray(plannedSets.id, [planned.id, ...drops]), at);
        passTurn(tx, workout, exerciseEntryId, false);
        // The rest is held back only while the Set it was to drop from is the
        // Workout's latest: not once the lifter has gone on and come back.
        const latest = tx
          .select({ exerciseEntryId: sets.exerciseEntryId })
          .from(sets)
          .innerJoin(exerciseEntries, eq(sets.exerciseEntryId, exerciseEntries.id))
          .where(and(eq(exerciseEntries.workoutId, workout.id), notDeleted(sets)))
          .orderBy(desc(sets.loggedAt))
          .limit(1)
          .get();
        return latest?.exerciseEntryId === exerciseEntryId;
      });
      if (cancelled) await startRest(exerciseEntryId, at);
    },

    // Warm-up: the current Exercise is to take its warm-up next, ahead of any
    // Set planned for it, none of which it uses up. It's under way until a Set
    // is logged for the Exercise, or another one is current. Refused for one
    // that can't take a Set, and once it has one, or a warm-up planned (see
    // canWarmUp).
    async startWarmUp(exerciseEntryId: string): Promise<void> {
      db.transaction(tx => {
        const workout = takeSet(tx, exerciseEntryId);
        if (!workout) throw new Error('No such Exercise in a Workout in progress');
        requireCanWarmUp(tx, exerciseEntryId, true);
        saveStanding(tx, workout, workout, { ...nothingUnderWay, warmUpUnderWay: true });
      });
    },

    // Cancel warm-up: ends the warm-up under way for the Exercise, or, when its
    // next planned Set is a warm-up, drops that one for good, so the plan goes
    // on to the Set after it. It holds no rest back, as a drop does, so none
    // starts, and the turn in a Superset stays. Nothing happens with neither.
    // Refused for an Exercise in no Workout in progress, and for a planned
    // warm-up of one that isn't current.
    async cancelWarmUp(exerciseEntryId: string): Promise<void> {
      const at = now();
      db.transaction(tx => {
        const workout = workoutInProgressOf(tx, exerciseEntryId);
        if (!workout) throw new Error('No such Exercise in a Workout in progress');
        if (currentExercise.isWarmUpUnderWay(workout, exerciseEntryId)) {
          saveStanding(tx, workout, workout, nothingUnderWay);
          return;
        }
        const planned = nextPlannedOf(tx, exerciseEntryId);
        if (!planned?.isWarmUp) return;
        requireCurrentToTakeFromPlan(
          tx,
          exerciseEntryId,
          "Only the current Exercise's planned warm-up can be cancelled",
        );
        softDelete(tx, plannedSets, eq(plannedSets.id, planned.id), at);
      });
    },

    // Adds the Exercise to the Workout. In one in progress it becomes current
    // and the latest, at the place the lifter has reached in its order: just
    // after the latest Exercise when that has a working Set, just before it
    // when it has none, as the new one is done first, and at the end once the
    // end is reached. A finished Workout gets it at the end.
    async addExerciseToWorkout(workoutId: string, exerciseId: string): Promise<{ id: string }> {
      return db.transaction(tx => {
        const [id] = addEntries(tx, workoutId, [{ exerciseId }]);
        return { id };
      });
    },

    // Saved the moment it's logged, after the entry's earlier Sets, or for a
    // warm-up ahead of them. The weight is in `weightUnit`, the unit the lifter
    // sees while typing it (the display unit, for a new Set), and the Set keeps
    // it. A warm-up is refused once the Exercise has one, and in a Workout in
    // progress once it has any Set (see canWarmUp and canAddWarmUp).
    async logSet(exerciseEntryId: string, set: SetValues, weightUnit: WeightUnit): Promise<void> {
      requireValidSet(await trackingTypeOfEntry(exerciseEntryId), set);
      await insertSet(exerciseEntryId, set, weightUnit);
    },

    // The weight is in the unit the Set was logged in, which is the unit shown
    // while correcting it; the Set keeps that unit. Only the Exercise's first
    // Set can be made its warm-up (see problemWithWarmUpMark), and a warm-up
    // made a working Set goes where it was logged (see moveToWhereLogged).
    async editSet(setId: string, set: SetValues): Promise<void> {
      requireValidSet(await trackingTypeOfSet(setId), set);
      db.transaction(tx => {
        const logged = tx
          .select({
            entryId: sets.exerciseEntryId,
            isWarmUp: sets.isWarmUp,
            loggedAt: sets.loggedAt,
          })
          .from(sets)
          .where(stillLoggedSet(setId))
          .get();
        if (!logged) throw new Error('No such Set');
        if (set.isWarmUp) {
          const { entryId } = logged;
          const dropUnderWay = dropUnderWayFor(tx, workoutInProgressOf(tx, entryId), entryId);
          const entry = { ...setsSoFarOf(tx, entryId), dropUnderWay };
          const problem = problemWithWarmUpMark(entry, setId);
          if (problem) throw new Error(problem);
        }
        tx.update(sets)
          .set({ weight: set.weight, reps: set.reps, isWarmUp: set.isWarmUp })
          .where(eq(sets.id, setId))
          .run();
        if (logged.isWarmUp && set.isWarmUp === false) moveToWhereLogged(tx, setId, logged);
      });
    },

    // Copies the entry's latest working Set, or drop, weight unit included. It
    // isn't a drop unless a drop set is under way, as for any Set logged: a
    // drop is started only by Drop set. A warm-up isn't copied, as there's only
    // one, so it's refused with nothing else logged.
    async logSameAsLastSet(exerciseEntryId: string): Promise<void> {
      const loggedAt = now();
      db.transaction(tx => {
        // First, so an Exercise that isn't current is refused for that, Set
        // or no Set to copy.
        const workout = takeSet(tx, exerciseEntryId);
        const isDrop = dropUnderWayFor(tx, workout, exerciseEntryId);
        const last = tx
          .select({ weight: sets.weight, weightUnit: sets.weightUnit, reps: sets.reps })
          .from(sets)
          .where(
            and(
              eq(sets.exerciseEntryId, exerciseEntryId),
              notDeleted(sets),
              eq(sets.isWarmUp, false),
            ),
          )
          .orderBy(desc(sets.position))
          .limit(1)
          .get();
        if (!last) throw new Error('No working set to copy yet');
        insertSetRow(tx, exerciseEntryId, { ...last, isDrop }, last.weightUnit, loggedAt);
      });
      await startRest(exerciseEntryId, loggedAt);
    },

    // Logs the planned Set with the numbers the lifter confirms, in the unit it
    // was planned in unless given another, and takes it off the plan. From then
    // on it's a logged Set like any other, so it starts the rest. The Exercise
    // stays current after the last one planned, for a Set more, until the lifter
    // says Done.
    async confirmPlannedSet(
      plannedSetId: string,
      set: SetValues,
      weightUnit?: WeightUnit,
    ): Promise<void> {
      const [planned] = await db
        .select({
          exerciseEntryId: plannedSets.exerciseEntryId,
          weightUnit: plannedSets.weightUnit,
          isWarmUp: plannedSets.isWarmUp,
          isDrop: plannedSets.isDrop,
          trackingType: exercises.trackingType,
        })
        .from(plannedSets)
        .innerJoin(exerciseEntries, eq(plannedSets.exerciseEntryId, exerciseEntries.id))
        .innerJoin(exercises, eq(exerciseEntries.exerciseId, exercises.id))
        .where(and(eq(plannedSets.id, plannedSetId), plannedSetStillThere()));
      if (!planned) throw new Error('No such planned Set');
      requireValidSet(planned.trackingType, set);
      const loggedAt = now();
      // Taken off the plan and logged together, so a double tap logs it once.
      db.transaction(tx => {
        requireCurrentToTakeFromPlan(
          tx,
          planned.exerciseEntryId,
          currentExercise.onlyCurrentTakesSets,
        );
        const taken = softDelete(tx, plannedSets, eq(plannedSets.id, plannedSetId), loggedAt);
        if (taken.length === 0) throw new Error('No such planned Set');
        // A warm-up as planned, unless the lifter says otherwise, and a drop
        // as planned.
        const confirmed = {
          ...set,
          isWarmUp: set.isWarmUp ?? planned.isWarmUp,
          isDrop: planned.isDrop,
        };
        insertSetRow(
          tx,
          planned.exerciseEntryId,
          confirmed,
          weightUnit ?? planned.weightUnit,
          loggedAt,
          plannedSetId,
        );
      });
      await startRest(planned.exerciseEntryId, loggedAt);
    },

    // Soft delete: the others keep their positions, so their order holds. A
    // Set's drops go with it.
    async deleteSet(setId: string): Promise<void> {
      db.transaction(tx => {
        const drops = dropsOfSet(tx, setId);
        const [deleted] = tx
          .update(sets)
          .set({ deletedAt: now() })
          .where(and(inArray(sets.id, [setId, ...drops]), notDeleted(sets)))
          .returning({ exerciseEntryId: sets.exerciseEntryId })
          .all();
        if (!deleted) throw new Error('No such Set');
        requireFinishedWorkoutKeepsASet(tx, deleted.exerciseEntryId);
      });
    },

    // The Workout in progress is never recorded: it doesn't reach History,
    // "last time" or charts.
    async discardWorkout(id: string): Promise<void> {
      if (!softDeleteWorkout(id, inProgress())) throw new Error('That Workout is not in progress');
    },

    // A finished Workout leaves History, "last time" and charts.
    async deleteWorkout(id: string): Promise<void> {
      if (!softDeleteWorkout(id, finished())) throw new Error('No such finished Workout');
    },

    // Moves the current rest's end by `seconds`: later when positive, earlier
    // when negative. Works even once the rest is over, to add a little more.
    async moveRestEnd(workoutId: string, seconds: number): Promise<void> {
      const moved = await db
        .update(workouts)
        .set({ restEndsAt: sql`${workouts.restEndsAt} + ${seconds * 1000}` })
        .where(and(eq(workouts.id, workoutId), inProgress(), isNotNull(workouts.restEndsAt)))
        .returning({ id: workouts.id });
      if (moved.length === 0) throw new Error('No rest has started');
    },

    // Enforces canFinishWorkout's rule against the saved Sets. Nothing comes
    // back: finishing asks the lifter nothing, and next up is read when it's
    // shown (see getNextUp).
    async finishWorkout(id: string): Promise<void> {
      const finishedAt = now();
      db.transaction(tx => {
        const workout = tx
          .select({ id: workouts.id, ...standingColumns })
          .from(workouts)
          .where(and(eq(workouts.id, id), inProgress()))
          .get();
        if (!workout) throw new Error('That Workout is not in progress');
        const entries = entryFactsOf(tx, id);
        if (!entries.some(entry => entry.isDone)) {
          throw new Error(
            'A Workout needs a working Set, or an Interval block started, to be finished',
          );
        }
        endRunningBlocks(tx, id, finishedAt);
        // Only what was done is recorded: no planned Sets, and no Exercise
        // that isn't done, whose warm-up goes with it, so History and the next
        // repeat leave out what was skipped (ADR 0003's amendments).
        softDelete(
          tx,
          plannedSets,
          inArray(plannedSets.exerciseEntryId, entryIdsOf(tx, id)),
          finishedAt,
        );
        const leftOut = entries.filter(entry => !entry.isDone).map(entry => entry.id);
        softDelete(tx, exerciseEntries, inArray(exerciseEntries.id, leftOut), finishedAt);
        endLoneSupersets(tx, { workoutId: id });
        // The rest and the current Exercise belong to the Workout in
        // progress, so they end here too.
        saveStanding(tx, workout, currentExercise.finish(), { finishedAt, restEndsAt: null });
      });
    },

    // A Workout with each entry as it's logged (see WorkoutToLog).
    async getWorkout(id: string): Promise<WorkoutToLog | undefined> {
      const workout = await findWorkout(id);
      return workout && toLog(workout);
    },

    // Null when no Workout is in progress.
    // The Workout in progress with each entry as it's logged; null when
    // there's none.
    async getWorkoutInProgress(): Promise<WorkoutToLog | null> {
      const id = idOfWorkoutInProgress();
      const workout = id === undefined ? undefined : await findWorkout(id);
      return workout ? toLog(workout) : null;
    },

    // The Workouts to offer for repeating, the most recently done first: one
    // for each kind of Workout, its latest finished one (see finishedByKind).
    async getWorkoutsToRepeat(): Promise<Workout[]> {
      const { latestOfEach } = await finishedByKind();
      return latestFirst(latestOfEach);
    },

    // The finished Workouts that list leaves out, the most recently done
    // first: for repeating one that isn't the latest of its kind. As many as
    // `limit`, so a long History is read a page at a time, and whether there
    // are more: asking for more hands back the same ones, then the next.
    async getEarlierWorkouts(limit: number): Promise<{ workouts: Workout[]; more: boolean }> {
      const { earlier } = await finishedByKind();
      return {
        workouts: await latestFirst(earlier.slice(0, limit)),
        more: earlier.length > limit,
      };
    },

    // The Category's finished Workouts, to choose one to repeat, the newest
    // first, those that read the same listed once: the newest of them. Two
    // read the same when they hold the same Exercises in the same order, each
    // counted once, whatever their Sets. Exercises go by name, as the list
    // shows them, so no two rows read the same. As many as `limit`, and
    // whether there are more, as getEarlierWorkouts gives them.
    async getCategoryWorkouts(
      categoryId: string,
      limit: number,
    ): Promise<{ workouts: Workout[]; more: boolean }> {
      // What each listed Workout reads as: its Exercises' names, each once.
      const listed = new Set<string>();
      const ids: string[] = [];
      for (const { id, exerciseNames } of await history.finishedInCategoryLatestFirst(categoryId)) {
        const readsAs = JSON.stringify([...new Set(exerciseNames)]);
        if (listed.has(readsAs)) continue;
        listed.add(readsAs);
        ids.push(id);
      }
      return { workouts: await latestFirst(ids.slice(0, limit)), more: ids.length > limit };
    },

    // The Usual length of each of these Workouts' kinds, by the Workout's ID:
    // about how long starting it again takes. Null with nothing to go by, and
    // none for a Workout that's gone.
    async getUsualLengths(workoutIds: string[]): Promise<Record<string, UsualLength | null>> {
      const kinds = [...(await history.kindsOf(workoutIds))];
      const lengths = await history.usualLengths(kinds.map(([, kind]) => kind));
      return Object.fromEntries(kinds.map(([id], at) => [id, lengths[at]]));
    },

    // The local dates on a month's calendar, given as YYYY-MM, with at least
    // one finished Workout, in order: the month's own, and those of the days
    // either side that fill its first and last weeks (see calendarWeeks).
    async getTrainingDays(month: string): Promise<string[]> {
      const shown = calendarWeeks(month).flat();
      const days = await db
        .selectDistinct({ localDate: workouts.localDate })
        .from(workouts)
        .where(and(finished(), between(workouts.localDate, shown[0], shown[shown.length - 1])))
        .orderBy(asc(workouts.localDate));
      return days.map(day => day.localDate);
    },
  };

  // What the Interval blocks area does to a Workout's entries.
  const workoutEntries: WorkoutEntries = { addEntries, removeEntries };

  return { commands, workoutEntries };
}
