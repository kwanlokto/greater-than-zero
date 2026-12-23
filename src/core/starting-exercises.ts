// What a Category's next Workout starts with, decided once: Next up and
// starting a Workout both ask here, so they agree.

import { and, asc, eq } from 'drizzle-orm';

import type { Categories, Category } from './categories';
import { exerciseColumns, type Exercise } from './exercises';
import { groupsOf } from './current-exercise';
import { settingsOf } from './interval-blocks';
import { notDeleted } from './records';
import { exerciseEntries, exercises, intervalBlocks } from './schema';
import { latestFinishedWorkoutIn, type SessionHistory, type UsualLength } from './session-history';
import type { TrackerDatabase } from './tracker';
import type { PlannedBlock, Workout } from './workouts';

// What starting a Category brings, and where that comes from:
// - 'latest workout': its latest finished Workout, which starting it repeats,
//   with that Workout's Exercises;
// - 'nothing': no finished Workout in it, so it starts empty. A Category a
//   built-in Split brought starts so too: built-in Categories bring no
//   Exercises (#73).
// Its Exercises are in the order they come, each once, those done together
// in a Superset next to each other, sharing a key. Those of an Interval block
// stand together too, with its numbers, and aren't counted among the others:
// an Exercise can be in a block and on its own as well. The lifter could set
// a Category's Exercises on S43 until #93 retired it.
export type StartsWith =
  | {
      from: 'latest workout';
      workout: Pick<Workout, 'id' | 'localDate'>;
      exercises: StartingExercise[];
    }
  | { from: 'nothing'; exercises: StartingExercise[] };

// An Exercise a Category's next Workout starts with, and the Superset or the
// Interval block it's done in there: null for none. In a block, its part
// there and the block's numbers, the block's ID its key.
export type StartingExercise = Exercise & {
  supersetId: string | null;
  intervalBlockId: string | null;
  inBlock: PlannedBlock | null;
};

// A Category with what its next Workout starts with, as Next up shows it.
// startCategory starts it so.
export type CategoryExercises = Category & { startsWith: StartsWith };

// Each Exercise once, where it first comes, those of a block apart. A
// Superset that leaves with one Exercise stops being one.
function eachOnce(found: StartingExercise[]): StartingExercise[] {
  const once = found.filter(
    (exercise, index) =>
      exercise.inBlock !== null ||
      found.findIndex(({ id, inBlock }) => id === exercise.id && inBlock === null) === index,
  );
  return groupsOf(once).flatMap(group =>
    group.length === 1 ? [{ ...group[0], supersetId: null }] : group,
  );
}

// The Exercises still in a Workout, in its order, with their blocks.
function exercisesInWorkout(q: TrackerDatabase, workoutId: string): StartingExercise[] {
  return q
    .select({
      ...exerciseColumns,
      supersetId: exerciseEntries.supersetId,
      intervalBlockId: exerciseEntries.intervalBlockId,
      blockWeight: exerciseEntries.blockWeight,
      blockWeightUnit: exerciseEntries.blockWeightUnit,
      targetReps: exerciseEntries.targetReps,
      block: intervalBlocks,
    })
    .from(exerciseEntries)
    .innerJoin(exercises, eq(exerciseEntries.exerciseId, exercises.id))
    .leftJoin(intervalBlocks, eq(exerciseEntries.intervalBlockId, intervalBlocks.id))
    .where(and(eq(exerciseEntries.workoutId, workoutId), notDeleted(exerciseEntries)))
    .orderBy(asc(exerciseEntries.position))
    .all()
    .map(({ intervalBlockId, blockWeight, blockWeightUnit, targetReps, block, ...exercise }) => ({
      ...exercise,
      intervalBlockId,
      inBlock:
        intervalBlockId && block
          ? {
              key: intervalBlockId,
              settings: settingsOf(block),
              weight: blockWeight,
              weightUnit: blockWeightUnit,
              targetReps,
            }
          : null,
    }));
}

// What starting the Category brings (see StartsWith): Next up and
// startCategory both ask here, so they agree. Synchronous, so it can run
// inside a transaction.
export function startsWith(q: TrackerDatabase, categoryId: string): StartsWith {
  const latest = latestFinishedWorkoutIn(q, categoryId);
  if (latest) {
    return {
      from: 'latest workout',
      workout: latest,
      exercises: eachOnce(exercisesInWorkout(q, latest.id)),
    };
  }
  return { from: 'nothing', exercises: [] };
}

// The Category with what its next Workout starts with.
export function withStartsWith(q: TrackerDatabase, category: Category): CategoryExercises {
  return { ...category, startsWith: startsWith(q, category.id) };
}

// About how long a Workout in the Category takes, started with these
// Exercises: none for an empty one, which goes by the Category's latest
// Workouts whatever their Exercises (see usualLengths). Null with nothing to
// go by.
async function usualLengthIn(
  history: Pick<SessionHistory, 'usualLengths'>,
  categoryId: string,
  exercises: Pick<Exercise, 'name'>[],
): Promise<UsualLength | null> {
  const [usualLength] = await history.usualLengths([
    { categoryId, exerciseNames: exercises.map(({ name }) => name) },
  ]);
  return usualLength;
}

// About how long the Category's next Workout takes, started with what it
// starts with now: Next up's.
export function usualLengthOfStart(
  history: Pick<SessionHistory, 'usualLengths'>,
  { id, startsWith: { exercises } }: CategoryExercises,
): Promise<UsualLength | null> {
  return usualLengthIn(history, id, exercises);
}

type StartingExerciseDependencies = {
  db: TrackerDatabase;
  history: Pick<SessionHistory, 'usualLengths'>;
  categories: Pick<Categories, 'findCategory'>;
};

export function createStartingExercises({
  db,
  history,
  categories: { findCategory },
}: StartingExerciseDependencies) {
  const commands = {
    // About how long an empty Workout started in the Category takes, as
    // "Start new workout" on its list says: its latest Workouts', whatever
    // their Exercises. Null with nothing to go by, or once the Category is
    // deleted.
    async getNewWorkoutUsualLength(categoryId: string): Promise<UsualLength | null> {
      return findCategory(db, categoryId) ? usualLengthIn(history, categoryId, []) : null;
    },
  };
  return { commands };
}
