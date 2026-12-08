// What a Category's next Workout starts with, decided once: Next up, a
// Split's own screen and starting a Workout all ask here, so they agree. The
// lifter sets it here too.

import { and, asc, eq } from 'drizzle-orm';

import type { Categories, Category } from './categories';
import { exerciseColumns, type Exercise } from './exercises';
import { localDateOf } from './local-dates';
import { moveInList, notDeleted, positionAfterLast, softDelete, stillThere } from './records';
import {
  categories,
  categoryExercises,
  exerciseEntries,
  exercises,
  startingExercises,
} from './schema';
import { latestFinishedWorkoutIn } from './session-history';
import type { TrackerDatabase } from './tracker';
import type { NewWorkout, Workout } from './workouts';

// What starting a Category brings, and where that comes from: the newer of
// the Exercises the lifter set for it and its latest finished Workout.
// - 'edit': the Exercises the lifter set, when no Workout in it finished
//   since comes after the change;
// - 'latest workout': its latest finished Workout, which starting it repeats,
//   with that Workout's Exercises;
// - 'built-in split': with neither, the starting Exercises of the built-in
//   Category it came from;
// - 'nothing': none of those, so it starts empty.
// Its Exercises are in the order they come, each once.
export type StartsWith =
  | { from: 'edit'; exercises: Exercise[] }
  | {
      from: 'latest workout';
      workout: Pick<Workout, 'id' | 'localDate'>;
      exercises: Exercise[];
    }
  | { from: 'built-in split'; exercises: Exercise[] }
  | { from: 'nothing'; exercises: Exercise[] };

// A Category with what its next Workout starts with, as the lifter edits it
// and Next up shows it, and what to start it with (see readyToStart).
export type CategoryExercises = Category & { startsWith: StartsWith; start: NewWorkout };

// Each Exercise once, where it first comes.
function eachOnce(found: Exercise[]): Exercise[] {
  return found.filter((exercise, index) => found.findIndex(({ id }) => id === exercise.id) === index);
}

// The Exercises still in a Workout, in its order.
function exercisesInWorkout(q: TrackerDatabase, workoutId: string): Exercise[] {
  return q
    .select(exerciseColumns)
    .from(exerciseEntries)
    .innerJoin(exercises, eq(exerciseEntries.exerciseId, exercises.id))
    .where(and(eq(exerciseEntries.workoutId, workoutId), notDeleted(exerciseEntries)))
    .orderBy(asc(exerciseEntries.position))
    .all();
}

// The starting Exercises of the built-in Category the Category was found or
// made for when a built-in Split was last used, in order. None for one no
// built-in Split was used with.
function builtInStartingExercises(q: TrackerDatabase, categoryId: string): Exercise[] {
  return q
    .select(exerciseColumns)
    .from(categories)
    .innerJoin(
      startingExercises,
      eq(startingExercises.builtInCategoryId, categories.builtInCategoryId),
    )
    .innerJoin(exercises, eq(startingExercises.exerciseId, exercises.id))
    .where(and(eq(categories.id, categoryId), notDeleted(startingExercises)))
    .orderBy(asc(startingExercises.position))
    .all();
}

// The Exercises the lifter set for the Category, in order.
function editedExercises(q: TrackerDatabase, categoryId: string): Exercise[] {
  return q
    .select(exerciseColumns)
    .from(categoryExercises)
    .innerJoin(exercises, eq(categoryExercises.exerciseId, exercises.id))
    .where(and(eq(categoryExercises.categoryId, categoryId), notDeleted(categoryExercises)))
    .orderBy(asc(categoryExercises.position))
    .all();
}

// Whether the Exercises the lifter set for the Category are newer than any
// Workout finished in it: none comes after the moment they were set in the
// order Workouts go in.
function editIsNewest(q: TrackerDatabase, categoryId: string): boolean {
  const category = q
    .select({ editedAt: categories.exercisesEditedAt })
    .from(categories)
    .where(eq(categories.id, categoryId))
    .get();
  const editedAt = category?.editedAt;
  if (!editedAt) return false;
  const editPlace = { localDate: localDateOf(editedAt), startedAt: editedAt, isBackfilled: false };
  return latestFinishedWorkoutIn(q, categoryId, editPlace) === undefined;
}

// What starting the Category brings (see StartsWith). Synchronous, so it can
// run inside a transaction.
export function startsWith(q: TrackerDatabase, categoryId: string): StartsWith {
  if (editIsNewest(q, categoryId)) {
    return { from: 'edit', exercises: eachOnce(editedExercises(q, categoryId)) };
  }
  const latest = latestFinishedWorkoutIn(q, categoryId);
  if (latest) {
    return {
      from: 'latest workout',
      workout: latest,
      exercises: eachOnce(exercisesInWorkout(q, latest.id)),
    };
  }
  const builtIn = builtInStartingExercises(q, categoryId);
  if (builtIn.length > 0) return { from: 'built-in split', exercises: eachOnce(builtIn) };
  return { from: 'nothing', exercises: [] };
}

// The Category with what its next Workout starts with, and what to start it
// with (see startWorkout): a repeat of its latest finished Workout, or a
// Workout in it with the Exercises it starts with, if any. Next up and S43's
// Start both start it this way, so they can't disagree.
export function readyToStart(q: TrackerDatabase, category: Category): CategoryExercises {
  const starting = startsWith(q, category.id);
  return {
    ...category,
    startsWith: starting,
    start:
      starting.from === 'latest workout'
        ? { repeatOf: starting.workout.id }
        : { categoryId: category.id },
  };
}

// What a Workout started today in the Category begins with when it isn't a
// repeat: the Exercises set for it, or its built-in starting Exercises, in
// order. None when it starts from its latest finished Workout, which
// starting it repeats instead, or starts empty.
export function exercisesToStartWith(q: TrackerDatabase, categoryId: string): Exercise[] {
  const starting = startsWith(q, categoryId);
  return starting.from === 'latest workout' ? [] : starting.exercises;
}

type StartingExerciseDependencies = {
  db: TrackerDatabase;
  now: () => Date;
  categories: Pick<Categories, 'findCategory' | 'requireCategory'>;
};

export function createStartingExercises({
  db,
  now,
  categories: { findCategory, requireCategory },
}: StartingExerciseDependencies) {
  // An Exercise still in the library.
  function requireInLibrary(tx: TrackerDatabase, exerciseId: string): Exercise {
    const exercise = tx
      .select(exerciseColumns)
      .from(exercises)
      .where(stillThere(exercises, exerciseId))
      .get();
    if (!exercise) throw new Error('No such Exercise in the library');
    return exercise;
  }

  // The Exercise's place among those the lifter set for the Category.
  function placeOf(tx: TrackerDatabase, categoryId: string, exerciseId: string) {
    return tx
      .select({ id: categoryExercises.id })
      .from(categoryExercises)
      .where(
        and(
          eq(categoryExercises.categoryId, categoryId),
          eq(categoryExercises.exerciseId, exerciseId),
          notDeleted(categoryExercises),
        ),
      )
      .get();
  }

  // Changes what the Category's next Workout starts with, as the lifter sets
  // it: what it starts with now becomes the lifter's own list, if it isn't
  // already, and `change` works on that list. Together, so a refused change
  // leaves everything as it was.
  function edit(
    categoryId: string,
    change: (tx: TrackerDatabase, category: { id: string; name: string }, editedAt: Date) => void,
  ): void {
    db.transaction(tx => {
      const category = requireCategory(tx, categoryId);
      const editedAt = now();
      const starting = startsWith(tx, categoryId);
      if (starting.from !== 'edit') {
        // Those set before were overtaken by a Workout since.
        softDelete(tx, categoryExercises, eq(categoryExercises.categoryId, categoryId), editedAt);
        if (starting.exercises.length > 0) {
          tx.insert(categoryExercises)
            .values(
              starting.exercises.map(({ id }, position) => ({
                categoryId,
                exerciseId: id,
                position,
              })),
            )
            .run();
        }
      }
      change(tx, category, editedAt);
      tx.update(categories)
        .set({ exercisesEditedAt: editedAt })
        .where(eq(categories.id, categoryId))
        .run();
    });
  }

  const commands = {
    // The Category with what its next Workout starts with now, to edit, and
    // what to start it with. Undefined once it's deleted.
    async getCategoryExercises(categoryId: string): Promise<CategoryExercises | undefined> {
      const category = findCategory(db, categoryId);
      return category && readyToStart(db, category);
    },

    // Adds the Exercise after the others the Category's next Workout starts
    // with. Each is there once, so one there already is refused.
    async addExerciseToCategory(categoryId: string, exerciseId: string): Promise<void> {
      edit(categoryId, (tx, category) => {
        const exercise = requireInLibrary(tx, exerciseId);
        if (placeOf(tx, categoryId, exerciseId)) {
          throw new Error(`${exercise.name} is already in ${category.name}`);
        }
        const position = positionAfterLast(
          tx,
          categoryExercises,
          categoryExercises.position,
          eq(categoryExercises.categoryId, categoryId),
        );
        tx.insert(categoryExercises).values({ categoryId, exerciseId, position }).run();
      });
    },

    // Takes the Exercise out of those the Category's next Workout starts
    // with. Taking out the last leaves it starting empty.
    async removeExerciseFromCategory(categoryId: string, exerciseId: string): Promise<void> {
      edit(categoryId, (tx, category, editedAt) => {
        const removed = softDelete(
          tx,
          categoryExercises,
          and(eq(categoryExercises.categoryId, categoryId), eq(categoryExercises.exerciseId, exerciseId)),
          editedAt,
        );
        if (removed.length === 0) throw new Error(`No such Exercise in ${category.name}`);
      });
    },

    // Puts the Exercise at `toIndex` among those the Category's next Workout
    // starts with, counting from 0, and shifts the ones in between along by
    // one.
    async moveExerciseInCategory(
      categoryId: string,
      exerciseId: string,
      toIndex: number,
    ): Promise<void> {
      edit(categoryId, (tx, category) => {
        const place = placeOf(tx, categoryId, exerciseId);
        if (!place) throw new Error(`No such Exercise in ${category.name}`);
        const result = moveInList(
          tx,
          categoryExercises,
          categoryExercises.categoryId,
          place.id,
          toIndex,
        );
        if (result === 'no such place') throw new Error(`No such place in ${category.name}`);
      });
    },

    // Puts another Exercise in the Exercise's place among those the
    // Category's next Workout starts with. Each is there once, so one there
    // already is refused.
    async swapExerciseInCategory(
      categoryId: string,
      exerciseId: string,
      newExerciseId: string,
    ): Promise<void> {
      edit(categoryId, (tx, category) => {
        const place = placeOf(tx, categoryId, exerciseId);
        if (!place) throw new Error(`No such Exercise in ${category.name}`);
        const swapIn = requireInLibrary(tx, newExerciseId);
        if (placeOf(tx, categoryId, newExerciseId)) {
          throw new Error(`${swapIn.name} is already in ${category.name}`);
        }
        tx.update(categoryExercises)
          .set({ exerciseId: newExerciseId })
          .where(eq(categoryExercises.id, place.id))
          .run();
      });
    },
  };

  return { commands };
}
