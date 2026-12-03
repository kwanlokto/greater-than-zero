// Workouts and their Sets: starting one, empty or by repeating a finished one,
// going through its Exercises one at a time, logging, correcting and deleting
// Sets, the rest between them, finishing, and backfilling or correcting past
// ones.

import { and, asc, between, desc, eq, inArray, isNotNull, sql, type SQL } from 'drizzle-orm';

import type { Categories } from './categories';
import type { Exercise } from './exercises';
import { calendarWeeks, isLocalDate, localDateOf, relativeToToday } from './local-dates';
import { moveInList, notDeleted, positionAfterLast, softDelete } from './records';
import {
  exerciseEntries,
  exercises,
  plannedSets,
  sets,
  workouts,
  type TrackingType,
  type WeightUnit,
} from './schema';
import { finished, inProgress, setStillLogged, type SessionHistory } from './session-history';
import type { TrackerDatabase } from './tracker';
import { problemWithWeight, type Weight } from './weights';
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
  loggedAt: Date;
};

// A Set a Workout plans to do, pre-filled for the lifter to confirm as they do
// it, from what was logged in the finished Workout it repeats. It isn't a
// logged Set until then.
export type PlannedSet = {
  id: string;
  // In weightUnit, which it's shown and confirmed in: the unit of the Set it
  // repeats. Null for plain bodyweight.
  weight: number | null;
  weightUnit: WeightUnit;
  reps: number;
  // Planned as a warm-up, when it repeats one.
  isWarmUp: boolean;
};

// Where an Exercise stands in a Workout. In one in progress, one Exercise at a
// time is current: the one on screen, and the only one a Set can be logged
// for. Ending it for today makes it done when it has Sets, or skipped when it
// has none, and the next one to do becomes current. In a finished Workout an
// Exercise is done or skipped, by whether it has Sets.
export type ExerciseState = 'to do' | 'current' | 'done' | 'skipped';

// An Exercise within a Workout, with its Sets in the order logged, then the
// Sets still planned for it, in order.
export type ExerciseEntry = {
  id: string;
  exercise: Exercise;
  sets: WorkoutSet[];
  plannedSets: PlannedSet[];
  state: ExerciseState;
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
  // In the Workout's order, which a repeat follows.
  entries: ExerciseEntry[];
  // While it's in progress: the current Exercise's entry, the one ending it
  // for today goes to, and the one the lifter left for it, which they can go
  // back to until a Set is logged for the current one. Each null with none,
  // and in a finished Workout.
  currentEntryId: string | null;
  nextEntryId: string | null;
  backToEntryId: string | null;
};

// Where a new Workout goes: today, unless it's backfilling an earlier date.
// Repeating a finished Workout, it's a copy of that Workout's Exercises, in
// its Category, with the Sets logged then planned as they were done.
// Otherwise it starts empty, in a Category if one is given.
export type NewWorkout = {
  localDate?: string;
  // The Category to start an empty Workout in.
  categoryId?: string;
  // The finished Workout to repeat. On its own, and only onto today.
  repeatOf?: string;
};

// What a new Workout starts with: its Exercises in order, each with the Sets
// planned for it.
type WorkoutPlan = {
  exerciseId: string;
  sets: Omit<PlannedSet, 'id'>[];
}[];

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
};

// A Workout with each entry as it's logged: what the Workout screens show.
export type WorkoutToLog = Omit<Workout, 'entries'> & { entries: EntryToLog[] };

// An Exercise's working Sets from the most recent finished Workout before the
// one it's asked from.
export type LastTime = {
  // The local date of the Workout they're from.
  localDate: string;
  sets: WorkoutSet[];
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

// Swapping an Exercise in a Workout is allowed only while no Set is logged for
// it, since Sets belong to the Exercise they were done on. swapExercise
// enforces it; screens use it to decide whether to offer a swap.
export function canSwapExercise(entry: Pick<ExerciseEntry, 'sets'>): boolean {
  return entry.sets.length === 0;
}

// What decides an Exercise's state: whether it has Sets, and whether it was
// skipped while the Workout was in progress.
export type EntryFacts = { id: string; hasSets: boolean; isSkipped: boolean };

// Where the Workout stands: finished, or in progress with this one current.
type WorkoutFacts = { isFinished: boolean; currentEntryId: string | null };

// See ExerciseState.
export function stateOf(entry: EntryFacts, workout: WorkoutFacts): ExerciseState {
  if (workout.isFinished) return entry.hasSets ? 'done' : 'skipped';
  if (entry.id === workout.currentEntryId) return 'current';
  if (entry.hasSets) return 'done';
  return entry.isSkipped ? 'skipped' : 'to do';
}

// The Exercise that ending the current one for today goes to: the first, in
// the Workout's order, still to do. So after doing another first, the lifter
// goes back to the one they put off. Null with none left. `entries` are in
// the Workout's order.
export function nextToDo(entries: EntryFacts[], currentEntryId: string | null): string | null {
  const workout = { isFinished: false, currentEntryId };
  return entries.find(entry => stateOf(entry, workout) === 'to do')?.id ?? null;
}

// A Workout can be finished only once a Set is logged in it, warm-ups
// included; one with nothing logged is discarded instead, so History never
// marks a day with nothing done. finishWorkout enforces it; screens use it to
// decide whether to offer Finish or Discard.
export function canFinishWorkout(workout: Pick<Workout, 'entries'>): boolean {
  return workout.entries.some(entry => entry.sets.length > 0);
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

type WorkoutDependencies = {
  db: TrackerDatabase;
  now: () => Date;
  history: SessionHistory;
  getDisplayUnit: () => Promise<WeightUnit>;
  getFallbackRestSeconds: () => Promise<number>;
  categories: Pick<Categories, 'requireCategory'>;
  reads: WorkoutReads;
};

export function createWorkouts({
  db,
  now,
  history,
  getDisplayUnit,
  getFallbackRestSeconds,
  categories,
  reads,
}: WorkoutDependencies) {
  const { findWorkout } = reads;

  // Positions aren't renumbered when a Set is deleted, so new Sets always go
  // after every earlier one.
  function nextSetPosition(exerciseEntryId: string, tx: TrackerDatabase = db) {
    return positionAfterLast(tx, sets, sets.position, eq(sets.exerciseEntryId, exerciseEntryId));
  }

  // Synchronous, so startWorkout can check and insert without yielding.
  function idOfWorkoutInProgress(tx: TrackerDatabase = db): string | undefined {
    return tx.select({ id: workouts.id }).from(workouts).where(inProgress()).get()?.id;
  }

  // Adds a Set after the entry's earlier ones, with its weight in weightUnit,
  // as part of a larger transaction. In a Workout in progress only the current
  // Exercise takes one, and its first closes the Exercise the lifter left for
  // it. A finished Workout takes one for any Exercise. The caller starts its
  // rest.
  function insertSetRow(
    tx: TrackerDatabase,
    exerciseEntryId: string,
    set: SetValues,
    weightUnit: WeightUnit,
    loggedAt: Date,
  ) {
    const workout = requireLoggable(tx, exerciseEntryId);
    if (workout?.cameFromEntryId) {
      tx.update(workouts).set({ cameFromEntryId: null }).where(eq(workouts.id, workout.id)).run();
    }
    tx.insert(sets)
      .values({
        exerciseEntryId,
        position: nextSetPosition(exerciseEntryId, tx),
        weight: set.weight,
        weightUnit,
        reps: set.reps,
        isWarmUp: set.isWarmUp ?? false,
        loggedAt,
      })
      .run();
  }

  // Throws unless a Set can be logged for the entry now (see insertSetRow).
  // Says which Workout in progress it's in, if any.
  function requireLoggable(tx: TrackerDatabase, exerciseEntryId: string) {
    const workout = workoutInProgressOf(tx, exerciseEntryId);
    if (workout && workout.currentEntryId !== exerciseEntryId) {
      throw new Error('A Set can only be logged for the current Exercise');
    }
    return workout;
  }

  // Adds a Set after the entry's earlier ones, logged now, and starts its rest.
  async function insertSet(exerciseEntryId: string, set: SetValues, weightUnit: WeightUnit) {
    const loggedAt = now();
    db.transaction(tx => insertSetRow(tx, exerciseEntryId, set, weightUnit, loggedAt));
    await startRest(exerciseEntryId, loggedAt);
  }

  // Every logged Set starts a new rest, replacing the one before, lasting the
  // Exercise's own rest length or the default from Settings.
  async function startRest(exerciseEntryId: string, loggedAt: Date) {
    const [entry] = await db
      .select({
        workoutId: exerciseEntries.workoutId,
        restSeconds: exercises.defaultRestSeconds,
        isBackfilled: workouts.isBackfilled,
      })
      .from(exerciseEntries)
      .innerJoin(exercises, eq(exerciseEntries.exerciseId, exercises.id))
      .innerJoin(workouts, eq(exerciseEntries.workoutId, workouts.id))
      .where(eq(exerciseEntries.id, exerciseEntryId));
    // A backfilled Workout isn't being done as it's logged.
    if (entry.isBackfilled) return;
    const restSeconds = entry.restSeconds ?? (await getFallbackRestSeconds());
    // Only during a Workout: Sets added to a finished one don't start a rest.
    await db
      .update(workouts)
      .set({ restEndsAt: new Date(loggedAt.getTime() + restSeconds * 1000) })
      .where(and(eq(workouts.id, entry.workoutId), inProgress()));
  }

  // The IDs of a Workout's Exercise entries, for use in a subquery.
  function entryIdsOf(tx: TrackerDatabase, workoutId: string) {
    return tx
      .select({ id: exerciseEntries.id })
      .from(exerciseEntries)
      .where(eq(exerciseEntries.workoutId, workoutId));
  }

  function hasLoggedSet(tx: TrackerDatabase, workoutId: string): boolean {
    const logged = tx
      .select({ id: sets.id })
      .from(sets)
      .innerJoin(exerciseEntries, eq(sets.exerciseEntryId, exerciseEntries.id))
      .where(and(eq(exerciseEntries.workoutId, workoutId), setStillLogged()))
      .get();
    return logged !== undefined;
  }

  // For a transaction that has just taken Sets from an Exercise entry: throws,
  // rolling it back, if that left the entry's Workout finished with no Set,
  // since a finished Workout keeps at least one.
  function requireFinishedWorkoutKeepsASet(tx: TrackerDatabase, exerciseEntryId: string) {
    const workout = tx
      .select({ id: workouts.id })
      .from(exerciseEntries)
      .innerJoin(workouts, eq(exerciseEntries.workoutId, workouts.id))
      .where(and(eq(exerciseEntries.id, exerciseEntryId), finished()))
      .get();
    if (workout && !hasLoggedSet(tx, workout.id)) {
      throw new Error('A finished Workout keeps at least one Set: delete the Workout instead');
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

  // The Workout in progress that the Exercise entry is in, with its current
  // entry and the one the lifter left for it. Undefined when the entry was
  // removed, or its Workout is finished or deleted. Synchronous, for use in a
  // transaction.
  function workoutInProgressOf(tx: TrackerDatabase, exerciseEntryId: string) {
    return tx
      .select({
        id: workouts.id,
        currentEntryId: workouts.currentEntryId,
        cameFromEntryId: workouts.cameFromEntryId,
      })
      .from(exerciseEntries)
      .innerJoin(workouts, eq(exerciseEntries.workoutId, workouts.id))
      .where(
        and(eq(exerciseEntries.id, exerciseEntryId), notDeleted(exerciseEntries), inProgress()),
      )
      .get();
  }

  // A Workout's Exercise entries still in it, in its order, with what decides
  // their states (see stateOf). Synchronous, for use in a transaction.
  function entryFactsOf(tx: TrackerDatabase, workoutId: string): EntryFacts[] {
    return tx
      .select({
        id: exerciseEntries.id,
        isSkipped: exerciseEntries.isSkipped,
        hasSets: sql<boolean>`count(${sets.id}) > 0`.mapWith(Boolean),
      })
      .from(exerciseEntries)
      .leftJoin(sets, and(eq(sets.exerciseEntryId, exerciseEntries.id), notDeleted(sets)))
      .where(and(eq(exerciseEntries.workoutId, workoutId), notDeleted(exerciseEntries)))
      .groupBy(exerciseEntries.id)
      .orderBy(asc(exerciseEntries.position))
      .all();
  }

  // Makes `toEntryId` the current Exercise of a Workout in progress, or none,
  // and keeps the one the lifter left for it to go back to: the current one,
  // or, when that has no Set, a done one left earlier, since nothing has been
  // logged to close it. As part of a larger transaction.
  function makeCurrent(
    tx: TrackerDatabase,
    workout: { id: string; currentEntryId: string | null; cameFromEntryId: string | null },
    entries: EntryFacts[],
    toEntryId: string | null,
  ) {
    const hasSets = (id: string | null) => entries.some(entry => entry.id === id && entry.hasSets);
    const leaving = workout.currentEntryId;
    let cameFrom = leaving;
    if (!hasSets(leaving) && hasSets(workout.cameFromEntryId)) cameFrom = workout.cameFromEntryId;
    tx.update(workouts)
      .set({
        currentEntryId: toEntryId,
        cameFromEntryId: cameFrom === toEntryId ? null : cameFrom,
      })
      .where(eq(workouts.id, workout.id))
      .run();
  }

  // Takes back skipping an Exercise, as it's to be done after all.
  function unskip(tx: TrackerDatabase, exerciseEntryId: string) {
    tx.update(exerciseEntries)
      .set({ isSkipped: false })
      .where(eq(exerciseEntries.id, exerciseEntryId))
      .run();
  }

  // Deleted Sets can't change.
  async function updateSet(setId: string, values: Partial<typeof sets.$inferInsert>) {
    const changed = await db
      .update(sets)
      .set(values)
      .where(and(eq(sets.id, setId), notDeleted(sets)))
      .returning({ id: sets.id });
    if (changed.length === 0) throw new Error('No such Set');
  }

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

  // The Workouts matching `where`, in the order Workouts go in, each with its
  // Exercises and Sets in order. Deleted Workouts, removed Exercises and
  // deleted Sets are left out.
  // Each entry with its Last time and hint, looked back for once for the
  // whole Workout.
  async function toLog(workout: Workout): Promise<WorkoutToLog> {
    const exerciseIds = workout.entries.map(entry => entry.exercise.id);
    const before = await history.lookBack(exerciseIds, workout);
    const entries = workout.entries.map((entry): EntryToLog => {
      const { lastTime = null, latestSession = [] } = before.get(entry.exercise.id) ?? {};
      return {
        ...entry,
        lastTime,
        // See EntryToLog.readyToGoHeavier.
        readyToGoHeavier:
          workout.finishedAt === null &&
          latestSession.length > 0 &&
          latestSession.every(set => set.reps >= entry.exercise.maxReps),
      };
    });
    return { ...workout, entries };
  }

  // What repeating a finished Workout starts with: its Exercises in its order,
  // each logged Set planned exactly as it was done, warm-ups and units
  // included. The numbers are that Workout's, not each Exercise's latest,
  // except for an Exercise skipped in it altogether: that's planned from the
  // most recent Workout it was done in, entry by entry, so skipping it once
  // doesn't lose its numbers. One never done comes along with nothing
  // planned. It stays in the Workout's Category.
  async function repeatPlanOf(workoutId: string) {
    const [source] = await reads.findWorkouts(and(eq(workouts.id, workoutId), finished()));
    if (!source) throw new Error('No such finished Workout');
    const done = new Set(
      source.entries.filter(entry => entry.state === 'done').map(entry => entry.exercise.id),
    );
    const skipped = source.entries
      .map(entry => entry.exercise.id)
      .filter(exerciseId => !done.has(exerciseId));
    const lastDone = await history.latestSetsOf(skipped);
    // How many of each skipped Exercise's entries are planned so far.
    const planned = new Map<string, number>();
    const plan: WorkoutPlan = source.entries.map(({ exercise, sets: logged }) => {
      if (done.has(exercise.id)) {
        return {
          exerciseId: exercise.id,
          sets: logged.map(({ weight, weightUnit, reps, isWarmUp }) => ({
            weight,
            weightUnit,
            reps,
            isWarmUp,
          })),
        };
      }
      const nth = planned.get(exercise.id) ?? 0;
      planned.set(exercise.id, nth + 1);
      return { exerciseId: exercise.id, sets: lastDone.get(exercise.id)?.[nth] ?? [] };
    });
    return { categoryId: source.categoryId, plan };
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

  const commands = {
    // Starts a Workout now, recorded on today's date, or on an earlier
    // `localDate` to backfill a session that wasn't logged at the time.
    async startWorkout(start: NewWorkout = {}): Promise<{ id: string }> {
      const { localDate, repeatOf } = start;
      const startedAt = now();
      if (localDate !== undefined) requireBackfillDate(localDate, startedAt);
      if (repeatOf !== undefined && (localDate !== undefined || start.categoryId !== undefined)) {
        throw new Error('A Workout is repeated onto today, on its own');
      }
      const repeated = repeatOf === undefined ? undefined : await repeatPlanOf(repeatOf);
      const plan = repeated?.plan ?? [];
      // Checked and inserted without awaiting in between, so two presses at the
      // same moment can't both start one.
      return db.transaction(tx => {
        if (idOfWorkoutInProgress(tx)) throw new Error('A Workout is already in progress');
        // A repeat stays in the Category of the Workout it repeats.
        const categoryId = repeated
          ? repeated.categoryId
          : start.categoryId === undefined
            ? null
            : categories.requireCategory(tx, start.categoryId).id;
        const started = tx
          .insert(workouts)
          .values({
            startedAt,
            localDate: localDate ?? localDateOf(startedAt),
            isBackfilled: localDate !== undefined,
            categoryId,
          })
          .returning({ id: workouts.id })
          .get();
        const entryIds = plan.map(({ exerciseId, sets: planned }, position) => {
          const entry = tx
            .insert(exerciseEntries)
            .values({ workoutId: started.id, exerciseId, position })
            .returning({ id: exerciseEntries.id })
            .get();
          // An Exercise repeated with nothing logged for it has none.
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
          return entry.id;
        });
        // A repeat opens on its first Exercise; an empty Workout has none
        // current until one is added.
        if (entryIds.length > 0) {
          tx.update(workouts)
            .set({ currentEntryId: entryIds[0] })
            .where(eq(workouts.id, started.id))
            .run();
        }
        return started;
      });
    },

    // Ends the current Exercise for today, and the next one to do becomes
    // current (see nextToDo): Skip before a Set is logged for it, Done after.
    // With none left to do, none is current. Refused for any other Exercise,
    // so a second tap can't end the next one too.
    async endExercise(exerciseEntryId: string): Promise<void> {
      db.transaction(tx => {
        const workout = workoutInProgressOf(tx, exerciseEntryId);
        if (workout?.currentEntryId !== exerciseEntryId) {
          throw new Error("That Exercise isn't the current one");
        }
        const entries = entryFactsOf(tx, workout.id);
        const ending = entries.find(entry => entry.id === exerciseEntryId)!;
        if (!ending.hasSets) {
          tx.update(exerciseEntries)
            .set({ isSkipped: true })
            .where(eq(exerciseEntries.id, exerciseEntryId))
            .run();
          ending.isSkipped = true;
        }
        makeCurrent(tx, workout, entries, nextToDo(entries, exerciseEntryId));
      });
    },

    // Makes an Exercise still to do, or skipped, current, to do it now: before
    // the next one, or again after skipping it. The one left stays to do when
    // it has no Set. Nothing changes when it's current already. Refused for a
    // done Exercise: adding the same Exercise again does more of it.
    async doExerciseNow(exerciseEntryId: string): Promise<void> {
      db.transaction(tx => {
        const workout = workoutInProgressOf(tx, exerciseEntryId);
        if (!workout) throw new Error('No such Exercise in a Workout in progress');
        if (workout.currentEntryId === exerciseEntryId) return;
        const entries = entryFactsOf(tx, workout.id);
        const chosen = entries.find(entry => entry.id === exerciseEntryId)!;
        if (chosen.hasSets) throw new Error('That Exercise is done: add it again to do more');
        if (chosen.isSkipped) unskip(tx, exerciseEntryId);
        makeCurrent(tx, workout, entries, exerciseEntryId);
      });
    },

    // Makes the Exercise the lifter left current again (see
    // Workout.backToEntryId), with its planned Sets as they were, and takes
    // back skipping it. Refused once a Set is logged for the current one,
    // which closes the one left.
    async goBackToExercise(exerciseEntryId: string): Promise<void> {
      db.transaction(tx => {
        const workout = workoutInProgressOf(tx, exerciseEntryId);
        const current = workout && entryFactsOf(tx, workout.id).find(
          entry => entry.id === workout.currentEntryId,
        );
        if (workout?.cameFromEntryId !== exerciseEntryId || current?.hasSets) {
          throw new Error('That Exercise is closed: a Set has been logged since');
        }
        unskip(tx, exerciseEntryId);
        tx.update(workouts)
          .set({ currentEntryId: exerciseEntryId, cameFromEntryId: null })
          .where(eq(workouts.id, workout.id))
          .run();
      });
    },

    // The new Exercise takes the old one's place in the Workout, keeping its
    // planned Sets: as many, with the same reps, but no weight,
    // as that was planned for the Exercise swapped out. The weight is then
    // typed in the display unit, as for any new Set. Enforces
    // canSwapExercise's rule against the saved Sets.
    async swapExercise(exerciseEntryId: string, exerciseId: string): Promise<void> {
      const displayUnit = await getDisplayUnit();
      // All together, so a planned Set confirmed meanwhile can't land on the
      // new Exercise.
      db.transaction(tx => {
        const logged = tx
          .select({ id: sets.id })
          .from(sets)
          .where(and(eq(sets.exerciseEntryId, exerciseEntryId), notDeleted(sets)))
          .get();
        if (logged) throw new Error("An Exercise with logged Sets can't be swapped");
        const swapped = tx
          .update(exerciseEntries)
          .set({ exerciseId })
          .where(and(eq(exerciseEntries.id, exerciseEntryId), notDeleted(exerciseEntries)))
          .returning({ id: exerciseEntries.id })
          .all();
        if (swapped.length === 0) throw new Error('No such Exercise in a Workout');
        tx.update(plannedSets)
          .set({ weight: null, weightUnit: displayUnit })
          .where(and(eq(plannedSets.exerciseEntryId, exerciseEntryId), notDeleted(plannedSets)))
          .run();
      });
    },

    // Soft-deletes the entry and its Sets together, taking the Exercise out of
    // the Workout. In a Workout in progress, the next one to do becomes
    // current when it was, and there's no going back to it.
    async removeExerciseFromWorkout(exerciseEntryId: string): Promise<void> {
      db.transaction(tx => {
        const workout = workoutInProgressOf(tx, exerciseEntryId);
        const removed = softDelete(
          tx,
          exerciseEntries,
          eq(exerciseEntries.id, exerciseEntryId),
          now(),
        );
        if (removed.length === 0) throw new Error('No such Exercise in a Workout');
        requireFinishedWorkoutKeepsASet(tx, exerciseEntryId);
        if (!workout) return;
        const current =
          workout.currentEntryId === exerciseEntryId
            ? nextToDo(entryFactsOf(tx, workout.id), null)
            : workout.currentEntryId;
        const cameFrom = workout.cameFromEntryId;
        tx.update(workouts)
          .set({
            currentEntryId: current,
            cameFromEntryId: cameFrom === exerciseEntryId || cameFrom === current ? null : cameFrom,
          })
          .where(eq(workouts.id, workout.id))
          .run();
      });
    },

    // Adds the Exercise to the Workout. In one in progress it becomes current,
    // at the place the lifter has reached in its order: just after the
    // current Exercise when that has Sets, just before it when it has none, as
    // the new one is done first, and at the end with none current. A finished
    // Workout gets it at the end.
    async addExerciseToWorkout(workoutId: string, exerciseId: string): Promise<{ id: string }> {
      return db.transaction(tx => {
        const workout = tx
          .select({
            id: workouts.id,
            finishedAt: workouts.finishedAt,
            currentEntryId: workouts.currentEntryId,
            cameFromEntryId: workouts.cameFromEntryId,
          })
          .from(workouts)
          .where(and(eq(workouts.id, workoutId), notDeleted(workouts)))
          .get();
        if (!workout) throw new Error('No such Workout');
        // At the end first, then moved into its place in a Workout in progress.
        const entry = tx
          .insert(exerciseEntries)
          .values({
            workoutId,
            exerciseId,
            position: positionAfterLast(
              tx,
              exerciseEntries,
              exerciseEntries.position,
              eq(exerciseEntries.workoutId, workoutId),
            ),
          })
          .returning({ id: exerciseEntries.id })
          .get();
        if (workout.finishedAt !== null) return entry;
        const entries = entryFactsOf(tx, workoutId);
        const at = entries.findIndex(each => each.id === workout.currentEntryId);
        if (at !== -1) {
          const place = entries[at].hasSets ? at + 1 : at;
          moveInList(tx, exerciseEntries, exerciseEntries.workoutId, entry.id, place);
        }
        makeCurrent(tx, workout, entries, entry.id);
        return entry;
      });
    },

    // Saved the moment it's logged, after the entry's earlier Sets. The weight is
    // in `weightUnit`, the unit the lifter sees while typing it (the display
    // unit, for a new Set), and the Set keeps it.
    async logSet(exerciseEntryId: string, set: SetValues, weightUnit: WeightUnit): Promise<void> {
      requireValidSet(await trackingTypeOfEntry(exerciseEntryId), set);
      await insertSet(exerciseEntryId, set, weightUnit);
    },

    // The weight is in the unit the Set was logged in, which is the unit shown
    // while correcting it; the Set keeps that unit.
    async editSet(setId: string, set: SetValues): Promise<void> {
      requireValidSet(await trackingTypeOfSet(setId), set);
      await updateSet(setId, { weight: set.weight, reps: set.reps, isWarmUp: set.isWarmUp });
    },

    // Copies the entry's latest Set, weight unit and warm-up flag included.
    async logSameAsLastSet(exerciseEntryId: string): Promise<void> {
      const loggedAt = now();
      db.transaction(tx => {
        // First, so an Exercise that isn't current is refused for that, Set
        // or no Set to copy.
        requireLoggable(tx, exerciseEntryId);
        const last = tx
          .select({
            weight: sets.weight,
            weightUnit: sets.weightUnit,
            reps: sets.reps,
            isWarmUp: sets.isWarmUp,
          })
          .from(sets)
          .where(and(eq(sets.exerciseEntryId, exerciseEntryId), notDeleted(sets)))
          .orderBy(desc(sets.position))
          .limit(1)
          .get();
        if (!last) throw new Error('No Set to copy yet');
        insertSetRow(tx, exerciseEntryId, last, last.weightUnit, loggedAt);
      });
      await startRest(exerciseEntryId, loggedAt);
    },

    // Logs the planned Set with the numbers the lifter confirms, in the unit it
    // was planned in, and takes it off the plan. From then on it's a logged Set
    // like any other, so it starts the rest.
    async confirmPlannedSet(plannedSetId: string, set: SetValues): Promise<void> {
      const [planned] = await db
        .select({
          exerciseEntryId: plannedSets.exerciseEntryId,
          weightUnit: plannedSets.weightUnit,
          isWarmUp: plannedSets.isWarmUp,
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
        const taken = softDelete(tx, plannedSets, eq(plannedSets.id, plannedSetId), loggedAt);
        if (taken.length === 0) throw new Error('No such planned Set');
        // A warm-up as planned, unless the lifter says otherwise.
        const confirmed = { ...set, isWarmUp: set.isWarmUp ?? planned.isWarmUp };
        insertSetRow(tx, planned.exerciseEntryId, confirmed, planned.weightUnit, loggedAt);
      });
      await startRest(planned.exerciseEntryId, loggedAt);
    },

    // Soft delete: the others keep their positions, so their order holds.
    async deleteSet(setId: string): Promise<void> {
      db.transaction(tx => {
        const [deleted] = tx
          .update(sets)
          .set({ deletedAt: now() })
          .where(and(eq(sets.id, setId), notDeleted(sets)))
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
          .select({ id: workouts.id })
          .from(workouts)
          .where(and(eq(workouts.id, id), inProgress()))
          .get();
        if (!workout) throw new Error('That Workout is not in progress');
        if (!hasLoggedSet(tx, id))
          throw new Error('A Workout needs at least one Set to be finished');
        // Only what was done is recorded.
        softDelete(
          tx,
          plannedSets,
          inArray(plannedSets.exerciseEntryId, entryIdsOf(tx, id)),
          finishedAt,
        );
        tx.update(workouts)
          // The rest and the current Exercise belong to the Workout in
          // progress, so they end here too. Exercises with no Set stay in it.
          .set({ finishedAt, restEndsAt: null, currentEntryId: null, cameFromEntryId: null })
          .where(eq(workouts.id, id))
          .run();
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

  return { commands };
}
