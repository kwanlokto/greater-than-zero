// Which past sessions count, and what was done in them. Last time, the "ready
// to go heavier" hint, the Workouts to repeat, next up and progress charts all
// look back at earlier Workouts; they ask here, so the order Workouts go in
// and what a working Set is are each decided once.

import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';

import { notDeleted } from './records';
import {
  exerciseEntries,
  exercises,
  intervalBlocks,
  sets,
  workouts,
  type IntervalFormat,
  type WeightUnit,
} from './schema';
import type { TrackerDatabase } from './tracker';
import { heavierBy, withDisplayWeight, type EnteredWeight, type Weight } from './weights';
import type { LastTime, Workout, WorkoutSet } from './workouts';

// A Workout that's neither finished nor discarded. Starting, finishing and
// discarding all go by this, so a discarded Workout can never be finished.
export function inProgress(): SQL {
  return and(isNull(workouts.finishedAt), notDeleted(workouts)) as SQL;
}

// A Workout that's been finished and not deleted since: one that's recorded.
export function finished(): SQL {
  return and(isNotNull(workouts.finishedAt), notDeleted(workouts)) as SQL;
}

// Workouts go in order by date. Within a date the backfilled ones come first,
// in the order they were added, since when they happened isn't known; then
// the rest by start time. latestWorkoutFirst and cameBefore follow it too.
export const workoutOrder = [
  asc(workouts.localDate),
  desc(workouts.isBackfilled),
  asc(workouts.startedAt),
];
const latestWorkoutFirst = [
  desc(workouts.localDate),
  asc(workouts.isBackfilled),
  desc(workouts.startedAt),
];

// A Workout's place in that order. One about to start has no ID yet.
export type WorkoutPlace = Pick<Workout, 'localDate' | 'startedAt' | 'isBackfilled'> & {
  id?: string;
};

// The other Workouts that come before this one in that order. Those started at
// the same moment count too, so it doesn't hang on a millisecond.
function cameBefore(workout: WorkoutPlace) {
  const startedNoLater = lte(workouts.startedAt, workout.startedAt);
  const earlierThatDay = workout.isBackfilled
    ? and(eq(workouts.isBackfilled, true), startedNoLater)
    : or(eq(workouts.isBackfilled, true), startedNoLater);
  return or(
    lt(workouts.localDate, workout.localDate),
    and(
      eq(workouts.localDate, workout.localDate),
      earlierThatDay,
      workout.id === undefined ? undefined : ne(workouts.id, workout.id),
    ),
  );
}

// The latest finished Workout in a Category, in the order Workouts go in:
// its ID and date. Undefined when there's none. Synchronous, so it can run
// inside a transaction.
export function latestFinishedWorkoutIn(
  q: TrackerDatabase,
  categoryId: string,
): Pick<Workout, 'id' | 'localDate'> | undefined {
  return q
    .select({ id: workouts.id, localDate: workouts.localDate })
    .from(workouts)
    .where(and(eq(workouts.categoryId, categoryId), finished()))
    .orderBy(...latestWorkoutFirst)
    .limit(1)
    .get();
}

// A Set that hasn't been deleted, on its own or with its Exercise. For queries
// joining Sets to their Exercise entries.
export function setStillLogged(): SQL {
  return and(notDeleted(sets), notDeleted(exerciseEntries)) as SQL;
}

// A working Set is one not marked as a warm-up: here for queries, and below
// for Sets already read.
function workingSetStillLogged() {
  return and(setStillLogged(), eq(sets.isWarmUp, false));
}

// The same, drops left out: the Sets that say how heavy an Exercise is done.
function fullSetStillLogged() {
  return and(workingSetStillLogged(), eq(sets.isDrop, false));
}

function warmUpStillLogged() {
  return and(setStillLogged(), eq(sets.isWarmUp, true));
}

export function workingSetsOf<S extends Pick<WorkoutSet, 'isWarmUp'>>(loggedSets: S[]): S[] {
  return loggedSets.filter(set => !set.isWarmUp);
}

// A Set of a past session, as entered.
export type SessionSet = EnteredWeight & { reps: number };

// A Set of a past session as logged, warm-up or working, drop or not.
export type LoggedSet = SessionSet & { isWarmUp: boolean; isDrop: boolean };

// The fewest reps a Set is one of an Exercise's best with (see bestSetsOf): a
// weight done for fewer isn't yet one to do Set after Set.
const bestSetReps = 6;

// Whether a Set is better than another: heavier, or as heavy for more reps.
function isBetter(set: SessionSet, than: SessionSet): boolean {
  const heavier = heavierBy(set, than);
  return heavier > 0 || (heavier === 0 && set.reps > than.reps);
}

// What an Exercise was done at, to choose it by: working Sets from finished
// Workouts, drops left out.
export type BestAndLast = {
  // Its best Set ever (see SessionHistory.bestSetsOf), where a repeat starts.
  // Never done for 6 reps, its heaviest for fewer, which a repeat doesn't go
  // by.
  best: SetToShow;
  // The heaviest of the most recent Workout it was done in, with the most reps
  // done at it, and that Workout's local date. It can be heavier than the best
  // Set, for fewer than 6 reps.
  last: SetToShow & { localDate: string };
};

type SetToShow = SessionSet & { displayWeight: Weight | null };

// What came before a Workout for one Exercise.
export type LookBack = {
  // Its working Sets from the most recent finished Workout with one of them:
  // so a past or backfilled Workout sees the session before it, and a session
  // where the Exercise was only warmed up doesn't hide the one before that.
  // Null when there's none.
  lastTime: LastTime | null;
  // The working Sets of its most recent session, drops left out: the latest
  // finished Workout with any Set of it logged, warm-ups included. So a
  // session where it was only warmed up counts, with no working Sets: it
  // isn't one to go heavier from.
  latestSession: SessionSet[];
};

// What makes two Workouts the same kind for their Usual length: the Category
// they're in, or none, and the Exercises still in them, by name, each once,
// in order, as S38 lists a Category's Workouts once (getCategoryWorkouts).
export type WorkoutKind = { categoryId: string | null; exerciseNames: string[] };

// About how long a Workout takes (see usualLengths): the median length of
// the latest Workouts of its kind, in milliseconds, or of its Category's,
// whatever their Exercises, when none is of its kind. `sameKind` says which,
// as a range from the Category is wider.
export type UsualLength = { median: number; sameKind: boolean };

// How many of a kind's latest Workouts, or of a Category's, its Usual length
// is the median of, so it follows how the lifter trains now.
const usualLengthOf = 5;

// How many of a Category's latest timed Workouts, or of those in none, a
// Usual length looks among for its kind's 5: enough for any kind still done,
// and a read that doesn't grow with History.
export const usualLengthLooksBack = 50;

function kindKey({ categoryId, exerciseNames }: WorkoutKind): string {
  return JSON.stringify([categoryId, [...new Set(exerciseNames)]]);
}

// The middle one of these, or the mean of the middle two. Null with none.
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

type Dependencies = {
  getDisplayUnit: () => Promise<WeightUnit>;
};

export type SessionHistory = ReturnType<typeof createSessionHistory>;

export function createSessionHistory(
  db: TrackerDatabase,
  { getDisplayUnit }: Dependencies,
) {
  // The working Sets of these Exercises in these Workouts, as the lifter sees
  // them. An Exercise can be in a Workout twice, so its Sets go in the order
  // of its entries, then their own. They may include an Exercise's Sets from
  // a Workout that was asked about for another.
  async function workingSetsIn(sessions: { exerciseId: string; workoutId: string }[]) {
    if (sessions.length === 0) return [];
    const found = await db
      .select({
        exerciseId: exerciseEntries.exerciseId,
        workoutId: exerciseEntries.workoutId,
        id: sets.id,
        weight: sets.weight,
        weightUnit: sets.weightUnit,
        reps: sets.reps,
        isWarmUp: sets.isWarmUp,
        isDrop: sets.isDrop,
        loggedAt: sets.loggedAt,
      })
      .from(sets)
      .innerJoin(exerciseEntries, eq(sets.exerciseEntryId, exerciseEntries.id))
      .where(
        and(
          workingSetStillLogged(),
          inArray(exerciseEntries.workoutId, [...new Set(sessions.map(each => each.workoutId))]),
          inArray(exerciseEntries.exerciseId, [...new Set(sessions.map(each => each.exerciseId))]),
        ),
      )
      .orderBy(asc(exerciseEntries.position), asc(sets.position));
    const displayUnit = await getDisplayUnit();
    return found.map(({ exerciseId, workoutId, ...set }) => ({
      exerciseId,
      workoutId,
      set: withDisplayWeight(set, displayUnit),
    }));
  }


  // The Workouts `where` picks, the latest first, each with its Category, its
  // times and the names of the Exercises still in it, in the Workout's order.
  async function withExerciseNames(where: SQL) {
    const rows = await db
      .select({
        id: workouts.id,
        categoryId: workouts.categoryId,
        startedAt: workouts.startedAt,
        finishedAt: workouts.finishedAt,
        exerciseName: exercises.name,
      })
      .from(workouts)
      .leftJoin(
        exerciseEntries,
        and(eq(exerciseEntries.workoutId, workouts.id), notDeleted(exerciseEntries)),
      )
      .leftJoin(exercises, eq(exercises.id, exerciseEntries.exerciseId))
      .where(where)
      // By ID before position, so a Workout's rows stay together.
      .orderBy(...latestWorkoutFirst, asc(workouts.id), asc(exerciseEntries.position));
    const found = new Map<
      string,
      WorkoutKind & { id: string; startedAt: Date; finishedAt: Date | null }
    >();
    for (const { exerciseName, ...workout } of rows) {
      const kind = found.get(workout.id) ?? { ...workout, exerciseNames: [] };
      if (exerciseName !== null) kind.exerciseNames.push(exerciseName);
      found.set(workout.id, kind);
    }
    return [...found.values()];
  }

  // Each Exercise's most recent finished Workout with a Set `among` picks, by
  // date: of these Exercises, or of every one ever done. An Exercise with no
  // such Set has none.
  async function latestSessionsOf(among: SQL | undefined, exerciseIds?: string[]) {
    const latestFirst = sql.join(latestWorkoutFirst, sql`, `);
    const sessions = db
      .select({
        exerciseId: exerciseEntries.exerciseId,
        workoutId: exerciseEntries.workoutId,
        localDate: workouts.localDate,
        place: sql<number>`row_number() over (
          partition by ${exerciseEntries.exerciseId} order by ${latestFirst}
        )`.as('place'),
      })
      .from(sets)
      .innerJoin(exerciseEntries, eq(sets.exerciseEntryId, exerciseEntries.id))
      .innerJoin(workouts, eq(exerciseEntries.workoutId, workouts.id))
      .where(
        and(
          exerciseIds && inArray(exerciseEntries.exerciseId, [...new Set(exerciseIds)]),
          among,
          finished(),
        ),
      )
      .groupBy(exerciseEntries.exerciseId, workouts.id)
      .as('sessions');
    return db
      .select({
        exerciseId: sessions.exerciseId,
        workoutId: sessions.workoutId,
        localDate: sessions.localDate,
      })
      .from(sessions)
      .where(eq(sessions.place, 1));
  }

  // The heaviest of the Sets `among` picks for each of these Exercises, in any
  // finished Workout: that weight, with the most reps done at it. An Exercise
  // with none of them has none.
  async function heaviestOf(
    exerciseIds: string[],
    among: SQL | undefined,
  ): Promise<Map<string, SessionSet>> {
    const heaviest = new Map<string, SessionSet>();
    if (exerciseIds.length === 0) return heaviest;
    // Each weight once, the one lifted latest first: of two as heavy, such as
    // no added weight in kg and in lb, that's the one taken.
    const atEachWeight = await db
      .select({
        exerciseId: exerciseEntries.exerciseId,
        weight: sets.weight,
        weightUnit: sets.weightUnit,
        reps: sql<number>`max(${sets.reps})`,
      })
      .from(sets)
      .innerJoin(exerciseEntries, eq(sets.exerciseEntryId, exerciseEntries.id))
      .innerJoin(workouts, eq(exerciseEntries.workoutId, workouts.id))
      .where(
        and(inArray(exerciseEntries.exerciseId, [...new Set(exerciseIds)]), among, finished()),
      )
      .groupBy(exerciseEntries.exerciseId, sets.weight, sets.weightUnit)
      .orderBy(desc(sql`max(${sets.loggedAt})`));
    for (const { exerciseId, ...set } of atEachWeight) {
      const soFar = heaviest.get(exerciseId);
      if (!soFar || isBetter(set, soFar)) heaviest.set(exerciseId, set);
    }
    return heaviest;
  }

  // The best Set of each of these Exercises, ever: the heaviest weight it's
  // been done at for 6 reps or more, in any finished Workout, with the most
  // reps done at it. Warm-ups and drops don't count. An Exercise never done
  // for 6 reps has none.
  async function bestSetsOf(exerciseIds: string[]): Promise<Map<string, SessionSet>> {
    return heaviestOf(exerciseIds, and(fullSetStillLogged(), gte(sets.reps, bestSetReps)));
  }

  return {
    // What came before `before` for each of these Exercises, read for all of
    // them at once, so a Workout costs the same few statements however many
    // Exercises it has. An Exercise never done before has no entry.
    async lookBack(exerciseIds: string[], before: WorkoutPlace): Promise<Map<string, LookBack>> {
      const found = new Map<string, LookBack>();
      if (exerciseIds.length === 0) return found;
      // Each Exercise's sessions before it: the finished Workouts with a Set
      // of it still logged, numbered from the latest, and numbered again
      // among those with a working Set and among those without.
      const hasWorkingSet = sql<number>`max(${sets.isWarmUp} = 0)`;
      const latestFirst = sql.join(latestWorkoutFirst, sql`, `);
      const placeAmong = (those: SQL) =>
        sql<number>`row_number() over (partition by ${those} order by ${latestFirst})`;
      const ofExercise = sql`${exerciseEntries.exerciseId}`;
      const sessions = db
        .select({
          exerciseId: exerciseEntries.exerciseId,
          workoutId: exerciseEntries.workoutId,
          localDate: workouts.localDate,
          hasWorkingSet: hasWorkingSet.as('has_working_set'),
          place: placeAmong(ofExercise).as('place'),
          placeInKind: placeAmong(sql`${ofExercise}, ${hasWorkingSet}`).as('place_in_kind'),
        })
        .from(sets)
        .innerJoin(exerciseEntries, eq(sets.exerciseEntryId, exerciseEntries.id))
        .innerJoin(workouts, eq(exerciseEntries.workoutId, workouts.id))
        .where(
          and(
            inArray(exerciseEntries.exerciseId, [...new Set(exerciseIds)]),
            setStillLogged(),
            finished(),
            cameBefore(before),
          ),
        )
        .groupBy(exerciseEntries.exerciseId, workouts.id)
        .as('sessions');
      // The latest of all, and the latest with a working Set: one session
      // unless the Exercise was only warmed up since.
      const latest = await db
        .select()
        .from(sessions)
        .where(
          or(
            eq(sessions.place, 1),
            and(eq(sessions.hasWorkingSet, 1), eq(sessions.placeInKind, 1)),
          ),
        );
      const withWorkingSets = latest.filter(session => session.hasWorkingSet === 1);
      const workingSets = await workingSetsIn(withWorkingSets);
      for (const session of latest.filter(({ place }) => place === 1)) {
        const { exerciseId } = session;
        const lastWorked = withWorkingSets.find(worked => worked.exerciseId === exerciseId);
        const lastTime = lastWorked
          ? {
              localDate: lastWorked.localDate,
              sets: workingSets
                .filter(
                  each =>
                    each.exerciseId === exerciseId && each.workoutId === lastWorked.workoutId,
                )
                .map(each => each.set),
            }
          : null;
        // Only warmed up in its latest session: nothing to go heavier from.
        // Drops are lighter than the rep range was meant for, so they don't
        // count either way.
        const latestSession =
          lastWorked === session && lastTime ? lastTime.sets.filter(set => !set.isDrop) : [];
        found.set(exerciseId, { lastTime, latestSession });
      }
      return found;
    },

    // The Sets of each of these Exercises, warm-ups included, as logged in
    // the most recent finished Workout with a working one of them: what a
    // repeat goes by for an Exercise with none in the Workout it repeats. An
    // Exercise can be in a Workout twice, so they come entry by entry, in the
    // Workout's order, leaving out one only warmed up. An Exercise never done
    // has none.
    async latestSetsOf(exerciseIds: string[]): Promise<Map<string, LoggedSet[][]>> {
      const found = new Map<string, LoggedSet[][]>();
      if (exerciseIds.length === 0) return found;
      const latest = await latestSessionsOf(workingSetStillLogged(), exerciseIds);
      if (latest.length === 0) return found;
      const logged = await db
        .select({
          exerciseId: exerciseEntries.exerciseId,
          workoutId: exerciseEntries.workoutId,
          entryId: exerciseEntries.id,
          weight: sets.weight,
          weightUnit: sets.weightUnit,
          reps: sets.reps,
          isWarmUp: sets.isWarmUp,
          isDrop: sets.isDrop,
        })
        .from(sets)
        .innerJoin(exerciseEntries, eq(sets.exerciseEntryId, exerciseEntries.id))
        .where(
          and(
            setStillLogged(),
            inArray(exerciseEntries.workoutId, [...new Set(latest.map(each => each.workoutId))]),
            inArray(exerciseEntries.exerciseId, [...new Set(latest.map(each => each.exerciseId))]),
          ),
        )
        .orderBy(asc(exerciseEntries.position), asc(sets.position));
      for (const { exerciseId, workoutId } of latest) {
        const entries = new Map<string, LoggedSet[]>();
        for (const set of logged) {
          if (set.exerciseId !== exerciseId || set.workoutId !== workoutId) continue;
          const { weight, weightUnit, reps, isWarmUp, isDrop } = set;
          entries.set(set.entryId, [
            ...(entries.get(set.entryId) ?? []),
            { weight, weightUnit, reps, isWarmUp, isDrop },
          ]);
        }
        const done = [...entries.values()].filter(each => workingSetsOf(each).length > 0);
        found.set(exerciseId, done);
      }
      return found;
    },

    bestSetsOf,

    // The best and last of every Exercise ever done (see BestAndLast), by
    // Exercise ID.
    async bestAndLast(): Promise<Map<string, BestAndLast>> {
      const sessions = await latestSessionsOf(fullSetStillLogged());
      const exerciseIds = sessions.map(({ exerciseId }) => exerciseId);
      const best = await bestSetsOf(exerciseIds);
      const heaviest = await heaviestOf(
        exerciseIds.filter(id => !best.has(id)),
        fullSetStillLogged(),
      );
      // These can hold an Exercise's Sets from a Workout that's only another's
      // latest.
      const workoutOf = new Map(sessions.map(each => [each.exerciseId, each.workoutId]));
      const last = new Map<string, SessionSet>();
      for (const { exerciseId, workoutId, set } of await workingSetsIn(sessions)) {
        if (set.isDrop || workoutOf.get(exerciseId) !== workoutId) continue;
        const soFar = last.get(exerciseId);
        if (!soFar || isBetter(set, soFar)) last.set(exerciseId, set);
      }
      const displayUnit = await getDisplayUnit();
      const toShow = ({ weight, weightUnit, reps }: SessionSet) =>
        withDisplayWeight({ weight, weightUnit, reps }, displayUnit);
      const found = new Map<string, BestAndLast>();
      for (const { exerciseId, localDate } of sessions) {
        const bestSet = best.get(exerciseId) ?? heaviest.get(exerciseId);
        const lastSet = last.get(exerciseId);
        if (!bestSet || !lastSet) continue;
        found.set(exerciseId, { best: toShow(bestSet), last: { ...toShow(lastSet), localDate } });
      }
      return found;
    },

    // The max warm-up of each of these Exercises, ever: the heaviest weight
    // it's been warmed up at, for any number of reps, in any finished Workout,
    // with the most reps done at it. An Exercise never warmed up for has none.
    async maxWarmUpsOf(exerciseIds: string[]): Promise<Map<string, SessionSet>> {
      return heaviestOf(exerciseIds, warmUpStillLogged());
    },

    // Which of these Categories was done last: the Category of the most recent
    // finished Workout in one of them. Undefined when none of them has been
    // done.
    async lastDoneAmong(categoryIds: string[]): Promise<string | undefined> {
      if (categoryIds.length === 0) return undefined;
      const [last] = await db
        .select({ categoryId: workouts.categoryId })
        .from(workouts)
        .where(and(inArray(workouts.categoryId, categoryIds), finished()))
        .orderBy(...latestWorkoutFirst)
        .limit(1);
      return last?.categoryId ?? undefined;
    },

    // Every finished Workout in the Category, the latest first, with the names
    // of the Exercises still in it, in the Workout's order. For telling which
    // of them read the same.
    async finishedInCategoryLatestFirst(
      categoryId: string,
    ): Promise<{ id: string; exerciseNames: string[] }[]> {
      const rows = await db
        .select({ id: workouts.id, exerciseName: exercises.name })
        .from(workouts)
        .leftJoin(
          exerciseEntries,
          and(eq(exerciseEntries.workoutId, workouts.id), notDeleted(exerciseEntries)),
        )
        .leftJoin(exercises, eq(exercises.id, exerciseEntries.exerciseId))
        .where(and(eq(workouts.categoryId, categoryId), finished()))
        // By ID before position, so a Workout's rows stay together.
        .orderBy(...latestWorkoutFirst, asc(workouts.id), asc(exerciseEntries.position));
      const found = new Map<string, string[]>();
      for (const { id, exerciseName } of rows) {
        const names = found.get(id) ?? [];
        if (exerciseName !== null) names.push(exerciseName);
        found.set(id, names);
      }
      return [...found].map(([id, exerciseNames]) => ({ id, exerciseNames }));
    },

    // The kind of each of these Workouts that's still there, by ID.
    async kindsOf(ids: string[]): Promise<Map<string, WorkoutKind>> {
      if (ids.length === 0) return new Map();
      const found = await withExerciseNames(
        and(inArray(workouts.id, [...new Set(ids)]), notDeleted(workouts)) as SQL,
      );
      return new Map(found.map(({ id, categoryId, exerciseNames }) => [id, { categoryId, exerciseNames }]));
    },

    // The Usual length of each of these kinds, in the order asked: from the
    // latest finished Workouts of the kind, or else of its Category whatever
    // their Exercises, which is all an empty Workout goes by. Backfilled ones
    // are left out, as their times are only when they were entered. Null with
    // none to go by among its Category's latest (see usualLengthLooksBack): a
    // Workout in no Category has no Category to go by. Each Category is read
    // on its own, by its index and only so far back, so the read stays one
    // size however long the lifter trains: Next up asks after every change.
    async usualLengths(kinds: WorkoutKind[]): Promise<(UsualLength | null)[]> {
      const ofKind = new Map<string, number[]>();
      const inCategory = new Map<string, number[]>();
      const keep = (lengths: Map<string, number[]>, key: string, length: number) => {
        const found = lengths.get(key) ?? [];
        if (found.length < usualLengthOf) lengths.set(key, [...found, length]);
      };
      for (const categoryId of new Set(kinds.map(kind => kind.categoryId))) {
        const latest = db
          .select({ id: workouts.id })
          .from(workouts)
          .where(
            and(
              categoryId === null ? isNull(workouts.categoryId) : eq(workouts.categoryId, categoryId),
              finished(),
              eq(workouts.isBackfilled, false),
            ),
          )
          .orderBy(...latestWorkoutFirst)
          .limit(usualLengthLooksBack);
        for (const workout of await withExerciseNames(inArray(workouts.id, latest))) {
          // One with no Exercises, as older apps could leave a finished
          // Workout, says nothing of how long Exercises take.
          if (!workout.finishedAt || workout.exerciseNames.length === 0) continue;
          const length = workout.finishedAt.getTime() - workout.startedAt.getTime();
          keep(ofKind, kindKey(workout), length);
          if (categoryId !== null) keep(inCategory, categoryId, length);
        }
      }
      return kinds.map(kind => {
        const sameKind = median(ofKind.get(kindKey(kind)) ?? []);
        if (sameKind !== null) return { median: sameKind, sameKind: true };
        const category = median(kind.categoryId === null ? [] : (inCategory.get(kind.categoryId) ?? []));
        return category === null ? null : { median: category, sameKind: false };
      });
    },

    // Every finished Workout, the latest first, with its Category and the
    // Exercises still in it. For telling which Workouts are the same kind.
    async finishedWorkoutsLatestFirst(): Promise<
      { id: string; categoryId: string | null; exerciseIds: string[] }[]
    > {
      const rows = await db
        .select({
          id: workouts.id,
          categoryId: workouts.categoryId,
          exerciseId: exerciseEntries.exerciseId,
        })
        .from(workouts)
        .leftJoin(
          exerciseEntries,
          and(eq(exerciseEntries.workoutId, workouts.id), notDeleted(exerciseEntries)),
        )
        .where(finished())
        .orderBy(...latestWorkoutFirst);
      const found = new Map<string, { id: string; categoryId: string | null; exerciseIds: string[] }>();
      for (const { id, categoryId, exerciseId } of rows) {
        const workout = found.get(id) ?? { id, categoryId, exerciseIds: [] };
        if (exerciseId) workout.exerciseIds.push(exerciseId);
        found.set(id, workout);
      }
      return [...found.values()];
    },

    // The Exercises with a working Set in a finished Workout, by ID: the one
    // whose latest such Workout comes last in the order Workouts go in first,
    // then by name. Hidden ones keep their history, so they're here too.
    async exercisesDoneLatestFirst(): Promise<string[]> {
      // Each Exercise once per Workout it was done in, the latest Workouts
      // first, so its first row is its latest.
      const done = await db
        .select({ id: exercises.id })
        .from(exercises)
        .innerJoin(exerciseEntries, eq(exerciseEntries.exerciseId, exercises.id))
        .innerJoin(sets, eq(sets.exerciseEntryId, exerciseEntries.id))
        .innerJoin(workouts, eq(exerciseEntries.workoutId, workouts.id))
        .where(and(workingSetStillLogged(), finished()))
        .groupBy(exercises.id, workouts.id)
        .orderBy(...latestWorkoutFirst, sql`${exercises.name} COLLATE NOCASE`);
      return [...new Set(done.map(({ id }) => id))];
    },

    // The Interval blocks done in finished Workouts before `before`, the
    // latest first, by ID with their Workout's date: those of these formats
    // whose Exercises include one of these. For finding a block's last
    // result among them.
    async blocksDoneBefore(
      exerciseIds: string[],
      formats: IntervalFormat[],
      before: WorkoutPlace,
    ): Promise<{ id: string; localDate: string }[]> {
      const found = await db
        .selectDistinct({
          id: intervalBlocks.id,
          localDate: workouts.localDate,
          isBackfilled: workouts.isBackfilled,
          startedAt: workouts.startedAt,
        })
        .from(exerciseEntries)
        .innerJoin(intervalBlocks, eq(exerciseEntries.intervalBlockId, intervalBlocks.id))
        .innerJoin(workouts, eq(exerciseEntries.workoutId, workouts.id))
        .where(
          and(
            inArray(exerciseEntries.exerciseId, [...new Set(exerciseIds)]),
            inArray(intervalBlocks.format, [...new Set(formats)]),
            notDeleted(exerciseEntries),
            notDeleted(intervalBlocks),
            finished(),
            cameBefore(before),
          ),
        )
        .orderBy(...latestWorkoutFirst);
      return found.map(({ id, localDate }) => ({ id, localDate }));
    },

    // An Exercise's working Sets in finished Workouts, in the order Workouts go
    // in, each with its Workout.
    workingSetsDone(exerciseId: string) {
      return db
        .select({
          workoutId: workouts.id,
          localDate: workouts.localDate,
          weight: sets.weight,
          weightUnit: sets.weightUnit,
          reps: sets.reps,
        })
        .from(sets)
        .innerJoin(exerciseEntries, eq(sets.exerciseEntryId, exerciseEntries.id))
        .innerJoin(workouts, eq(exerciseEntries.workoutId, workouts.id))
        .where(and(eq(exerciseEntries.exerciseId, exerciseId), workingSetStillLogged(), finished()))
        .orderBy(...workoutOrder);
    },
  };
}
