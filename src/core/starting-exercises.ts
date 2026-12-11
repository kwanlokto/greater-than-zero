// What a Category's next Workout starts with, decided once: Next up, the
// Category's own Exercises (S43) and starting a Workout all ask here, so they
// agree. The lifter sets it here too.

import { and, asc, eq, inArray, isNotNull, sql } from 'drizzle-orm';

import type { Categories, Category } from './categories';
import { exerciseColumns, type Exercise } from './exercises';
import { localDateOf } from './local-dates';
import { pagesOf } from './current-exercise';
import { notDeleted, positionAfterLast, softDelete, stillThere } from './records';
import { categories, categoryExercises, exerciseEntries, exercises } from './schema';
import { latestFinishedWorkoutIn } from './session-history';
import type { TrackerDatabase } from './tracker';
import type { Workout } from './workouts';

// What starting a Category brings, and where that comes from: the newer of
// the Exercises the lifter set for it and its latest finished Workout.
// - 'edit': the Exercises the lifter set, when no Workout in it finished
//   since comes after the change;
// - 'latest workout': its latest finished Workout, which starting it repeats,
//   with that Workout's Exercises;
// - 'nothing': neither, so it starts empty. A Category a built-in Split
//   brought starts so too: built-in Categories bring no Exercises (#73).
// Its Exercises are in the order they come, each once, those done together
// in a Superset next to each other, sharing a key.
export type StartsWith =
  | { from: 'edit'; exercises: StartingExercise[] }
  | {
      from: 'latest workout';
      workout: Pick<Workout, 'id' | 'localDate'>;
      exercises: StartingExercise[];
    }
  | { from: 'nothing'; exercises: StartingExercise[] };

// An Exercise a Category's next Workout starts with, and the Superset it's
// done in there: null for none.
export type StartingExercise = Exercise & { supersetId: string | null };

// A Category with what its next Workout starts with, as the lifter edits it
// and Next up shows it. startCategory starts it so.
export type CategoryExercises = Category & { startsWith: StartsWith };

// Each Exercise once, where it first comes. A Superset that leaves with one
// Exercise stops being one.
function eachOnce(found: StartingExercise[]): StartingExercise[] {
  const once = found.filter(
    (exercise, index) => found.findIndex(({ id }) => id === exercise.id) === index,
  );
  return pagesOf(once).flatMap(page =>
    page.length === 1 ? [{ ...page[0], supersetId: null }] : page,
  );
}

// The Exercises still in a Workout, in its order.
function exercisesInWorkout(q: TrackerDatabase, workoutId: string): StartingExercise[] {
  return q
    .select({ ...exerciseColumns, supersetId: exerciseEntries.supersetId })
    .from(exerciseEntries)
    .innerJoin(exercises, eq(exerciseEntries.exerciseId, exercises.id))
    .where(and(eq(exerciseEntries.workoutId, workoutId), notDeleted(exerciseEntries)))
    .orderBy(asc(exerciseEntries.position))
    .all();
}

// The Exercises the lifter set for the Category, in order.
function editedExercises(q: TrackerDatabase, categoryId: string): StartingExercise[] {
  return q
    .select({ ...exerciseColumns, supersetId: categoryExercises.supersetId })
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

// What starting the Category brings (see StartsWith): Next up, S43 and
// startCategory all ask here, so they agree. Synchronous, so it can run inside
// a transaction.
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
  return { from: 'nothing', exercises: [] };
}

// The Category with what its next Workout starts with.
export function withStartsWith(q: TrackerDatabase, category: Category): CategoryExercises {
  return { ...category, startsWith: startsWith(q, category.id) };
}

type StartingExerciseDependencies = {
  db: TrackerDatabase;
  now: () => Date;
  categories: Pick<Categories, 'findCategory' | 'requireCategory'>;
};

// A Superset of the Category's own list left with one Exercise, once another
// is taken out, stops being a Superset.
function endLoneSupersets(tx: TrackerDatabase, categoryId: string) {
  const ofCategory = and(eq(categoryExercises.categoryId, categoryId), notDeleted(categoryExercises));
  const lone = tx
    .select({ supersetId: categoryExercises.supersetId })
    .from(categoryExercises)
    .where(and(ofCategory, isNotNull(categoryExercises.supersetId)))
    .groupBy(categoryExercises.supersetId)
    .having(sql`count(*) = 1`);
  tx.update(categoryExercises)
    .set({ supersetId: null })
    .where(and(ofCategory, inArray(categoryExercises.supersetId, lone)))
    .run();
}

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
              starting.exercises.map(({ id, supersetId }, position) => ({
                categoryId,
                exerciseId: id,
                position,
                supersetId,
              })),
            )
            .run();
        }
      }
      change(tx, category, editedAt);
      endLoneSupersets(tx, categoryId);
      tx.update(categories)
        .set({ exercisesEditedAt: editedAt })
        .where(eq(categories.id, categoryId))
        .run();
    });
  }

  const commands = {
    // The Category with what its next Workout starts with now, to edit.
    // Undefined once it's deleted.
    async getCategoryExercises(categoryId: string): Promise<CategoryExercises | undefined> {
      const category = findCategory(db, categoryId);
      return category && withStartsWith(db, category);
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
    // starts with, counting from 0 among the others, and shifts the ones in
    // between along. An Exercise in a Superset moves with the whole of it,
    // which starts at `toIndex`; nothing moves into the middle of one.
    async moveExerciseInCategory(
      categoryId: string,
      exerciseId: string,
      toIndex: number,
    ): Promise<void> {
      edit(categoryId, (tx, category) => {
        const list = tx
          .select({
            id: categoryExercises.id,
            exerciseId: categoryExercises.exerciseId,
            supersetId: categoryExercises.supersetId,
          })
          .from(categoryExercises)
          .where(and(eq(categoryExercises.categoryId, categoryId), notDeleted(categoryExercises)))
          .orderBy(asc(categoryExercises.position))
          .all();
        const page = pagesOf(list).find(each => each.some(row => row.exerciseId === exerciseId));
        if (!page) throw new Error(`No such Exercise in ${category.name}`);
        const others = list.filter(row => !page.includes(row));
        const splits =
          toIndex > 0 &&
          toIndex < others.length &&
          others[toIndex].supersetId !== null &&
          others[toIndex].supersetId === others[toIndex - 1].supersetId;
        if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex > others.length || splits) {
          throw new Error(`No such place in ${category.name}`);
        }
        [...others.slice(0, toIndex), ...page, ...others.slice(toIndex)].forEach((row, position) => {
          tx.update(categoryExercises)
            .set({ position })
            .where(eq(categoryExercises.id, row.id))
            .run();
        });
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
