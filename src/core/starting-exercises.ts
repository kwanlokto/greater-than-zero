// What a Category's next Workout starts with, decided once: Next up, the
// Category's own Exercises (S43) and starting a Workout all ask here, so they
// agree. The lifter sets it here too.

import { and, asc, eq, isNull, type SQL } from 'drizzle-orm';

import type { Categories, Category } from './categories';
import { exerciseColumns, type Exercise } from './exercises';
import { localDateOf } from './local-dates';
import { groupKeyOf, groupsOf, orderWith } from './current-exercise';
import { endLoneSupersets, saveOrder } from './exercise-order';
import { insertBlock, settingsOf } from './interval-blocks';
import { notDeleted, positionAfterLast, softDelete, stillThere } from './records';
import {
  categories,
  categoryExercises,
  exerciseEntries,
  exercises,
  intervalBlocks,
  type WeightUnit,
} from './schema';
import { latestFinishedWorkoutIn, type SessionHistory, type UsualLength } from './session-history';
import type { TrackerDatabase } from './tracker';
import type { PlannedBlock, Workout } from './workouts';

// What starting a Category brings, and where that comes from: the newer of
// the Exercises the lifter set for it and its latest finished Workout.
// - 'edit': the Exercises the lifter set, when no Workout in it finished
//   since comes after the change;
// - 'latest workout': its latest finished Workout, which starting it repeats,
//   with that Workout's Exercises;
// - 'nothing': neither, so it starts empty. A Category a built-in Split
//   brought starts so too: built-in Categories bring no Exercises (#73).
// Its Exercises are in the order they come, each once, those done together
// in a Superset next to each other, sharing a key. Those of an Interval block
// stand together too, with its numbers, and aren't counted among the others:
// an Exercise can be in a block and on its own as well.
export type StartsWith =
  | { from: 'edit'; exercises: StartingExercise[] }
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

// The columns read for a Starting Exercise, from a Workout's entries or a
// Category's own list, with its block joined.
function startingRow(row: {
  intervalBlockId: string | null;
  blockWeight: number | null;
  blockWeightUnit: WeightUnit | null;
  targetReps: number | null;
  block: typeof intervalBlocks.$inferSelect | null;
}) {
  const { intervalBlockId, blockWeight, blockWeightUnit, targetReps, block } = row;
  return {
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
  };
}

// A Category with what its next Workout starts with, as the lifter edits it
// and Next up shows it. startCategory starts it so.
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

// The Exercises still in a Workout, in its order.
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
      ...startingRow({ intervalBlockId, blockWeight, blockWeightUnit, targetReps, block }),
    }));
}

// The Exercises the lifter set for the Category, in order.
function editedExercises(q: TrackerDatabase, categoryId: string): StartingExercise[] {
  return q
    .select({
      ...exerciseColumns,
      supersetId: categoryExercises.supersetId,
      intervalBlockId: categoryExercises.intervalBlockId,
      blockWeight: categoryExercises.blockWeight,
      blockWeightUnit: categoryExercises.blockWeightUnit,
      targetReps: categoryExercises.targetReps,
      block: intervalBlocks,
    })
    .from(categoryExercises)
    .innerJoin(exercises, eq(categoryExercises.exerciseId, exercises.id))
    .leftJoin(intervalBlocks, eq(categoryExercises.intervalBlockId, intervalBlocks.id))
    .where(and(eq(categoryExercises.categoryId, categoryId), notDeleted(categoryExercises)))
    .orderBy(asc(categoryExercises.position))
    .all()
    .map(({ intervalBlockId, blockWeight, blockWeightUnit, targetReps, block, ...exercise }) => ({
      ...exercise,
      ...startingRow({ intervalBlockId, blockWeight, blockWeightUnit, targetReps, block }),
    }));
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

// About how long the Category's next Workout takes, started with what it
// starts with now: Next up's and S43's. Null with nothing to go by.
export async function usualLengthOfStart(
  history: Pick<SessionHistory, 'usualLengths'>,
  { id, startsWith: { exercises } }: CategoryExercises,
): Promise<UsualLength | null> {
  const [usualLength] = await history.usualLengths([
    { categoryId: id, exerciseNames: exercises.map(({ name }) => name) },
  ]);
  return usualLength;
}

type StartingExerciseDependencies = {
  db: TrackerDatabase;
  now: () => Date;
  history: Pick<SessionHistory, 'usualLengths'>;
  categories: Pick<Categories, 'findCategory' | 'requireCategory'>;
};

export function createStartingExercises({
  db,
  now,
  history,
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
      .where(and(onItsOwn(categoryId, exerciseId), notDeleted(categoryExercises)))
      .get();
  }

  // The Category's row for the Exercise, outside any Interval block.
  function onItsOwn(categoryId: string, exerciseId: string): SQL {
    return and(
      eq(categoryExercises.categoryId, categoryId),
      eq(categoryExercises.exerciseId, exerciseId),
      isNull(categoryExercises.intervalBlockId),
    ) as SQL;
  }

  // Changes what the Category's next Workout starts with, as the lifter sets
  // it: what it starts with now becomes the lifter's own list, if it isn't
  // already, and `change` works on that list. Together, so a refused change
  // leaves everything as it was.
  // A block of the list being edited, by the ID it was shown with: its own,
  // or the Workout's it was copied from.
  type Edit = {
    category: { id: string; name: string };
    editedAt: Date;
    blockIdOf: (shownId: string) => string;
  };

  function edit(categoryId: string, change: (tx: TrackerDatabase, edit: Edit) => void): void {
    db.transaction(tx => {
      const category = requireCategory(tx, categoryId);
      const editedAt = now();
      const starting = startsWith(tx, categoryId);
      // The Category's own copy of each block of the latest Workout's.
      const copies = new Map<string, string>();
      if (starting.from !== 'edit') {
        // Those set before were overtaken by a Workout since.
        softDelete(tx, categoryExercises, eq(categoryExercises.categoryId, categoryId), editedAt);
        starting.exercises.forEach(({ id, supersetId, inBlock }, position) => {
          if (inBlock && !copies.has(inBlock.key)) {
            copies.set(inBlock.key, insertBlock(tx, inBlock.settings));
          }
          tx.insert(categoryExercises)
            .values({
              categoryId,
              exerciseId: id,
              position,
              supersetId,
              ...(inBlock && {
                intervalBlockId: copies.get(inBlock.key),
                blockWeight: inBlock.weight,
                blockWeightUnit: inBlock.weightUnit,
                targetReps: inBlock.targetReps,
              }),
            })
            .run();
        });
      }
      change(tx, { category, editedAt, blockIdOf: shownId => copies.get(shownId) ?? shownId });
      endLoneSupersets(tx, { categoryId });
      tx.update(categories)
        .set({ exercisesEditedAt: editedAt })
        .where(eq(categories.id, categoryId))
        .run();
    });
  }

  // Moves the group holding the row `holds` picks to `toIndex`, counting
  // from 0 among the others, shifting the ones in between along. Nothing
  // moves into the middle of a Superset or a block. `missing` says there's
  // no such row.
  function moveGroup(
    tx: TrackerDatabase,
    category: { id: string; name: string },
    holds: (row: { exerciseId: string; intervalBlockId: string | null }) => boolean,
    toIndex: number,
    missing: string,
  ) {
    const list = tx
      .select({
        id: categoryExercises.id,
        exerciseId: categoryExercises.exerciseId,
        supersetId: categoryExercises.supersetId,
        intervalBlockId: categoryExercises.intervalBlockId,
      })
      .from(categoryExercises)
      .where(and(eq(categoryExercises.categoryId, category.id), notDeleted(categoryExercises)))
      .orderBy(asc(categoryExercises.position))
      .all();
    const group = groupsOf(list).find(each => each.some(holds));
    if (!group) throw new Error(missing);
    const others = list.filter(row => !group.includes(row));
    const splits =
      toIndex > 0 &&
      toIndex < others.length &&
      groupKeyOf(others[toIndex]) !== null &&
      groupKeyOf(others[toIndex]) === groupKeyOf(others[toIndex - 1]);
    if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex > others.length || splits) {
      throw new Error(`No such place in ${category.name}`);
    }
    const moving = group.map(row => row.id);
    saveOrder(tx, { categoryId: category.id }, orderWith(list, moving, toIndex));
  }

  const commands = {
    // The Category with what its next Workout starts with now, to edit.
    // Undefined once it's deleted.
    async getCategoryExercises(categoryId: string): Promise<CategoryExercises | undefined> {
      const category = findCategory(db, categoryId);
      return category && withStartsWith(db, category);
    },

    // About how long the Category's next Workout takes, started with what
    // it starts with now (see usualLengthOfStart). Null with nothing to go
    // by, or once the Category is deleted.
    async getStartingUsualLength(categoryId: string): Promise<UsualLength | null> {
      const category = findCategory(db, categoryId);
      return category ? usualLengthOfStart(history, withStartsWith(db, category)) : null;
    },

    // Adds the Exercise after the others the Category's next Workout starts
    // with. Each is there once, so one there already is refused.
    async addExerciseToCategory(categoryId: string, exerciseId: string): Promise<void> {
      edit(categoryId, (tx, { category }) => {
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
      edit(categoryId, (tx, { category, editedAt }) => {
        const removed = softDelete(
          tx,
          categoryExercises,
          onItsOwn(categoryId, exerciseId),
          editedAt,
        );
        if (removed.length === 0) throw new Error(`No such Exercise in ${category.name}`);
      });
    },

    // Takes an Interval block, all its Exercises, out of those the
    // Category's next Workout starts with.
    async removeIntervalBlockFromCategory(categoryId: string, blockId: string): Promise<void> {
      edit(categoryId, (tx, { category, editedAt, blockIdOf }) => {
        const removed = softDelete(
          tx,
          categoryExercises,
          and(
            eq(categoryExercises.categoryId, categoryId),
            eq(categoryExercises.intervalBlockId, blockIdOf(blockId)),
          ),
          editedAt,
        );
        if (removed.length === 0) throw new Error(`No such interval block in ${category.name}`);
        softDelete(tx, intervalBlocks, eq(intervalBlocks.id, blockIdOf(blockId)), editedAt);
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
      edit(categoryId, (tx, { category }) => {
        moveGroup(
          tx,
          category,
          row => row.exerciseId === exerciseId && row.intervalBlockId === null,
          toIndex,
          `No such Exercise in ${category.name}`,
        );
      });
    },

    // Puts an Interval block at `toIndex` among those the Category's next
    // Workout starts with, as moveExerciseInCategory moves a Superset.
    async moveIntervalBlockInCategory(
      categoryId: string,
      blockId: string,
      toIndex: number,
    ): Promise<void> {
      edit(categoryId, (tx, { category, blockIdOf }) => {
        moveGroup(
          tx,
          category,
          row => row.intervalBlockId === blockIdOf(blockId),
          toIndex,
          `No such interval block in ${category.name}`,
        );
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
      edit(categoryId, (tx, { category }) => {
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
