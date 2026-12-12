// The order of a list of Exercises as its rows keep it, the same for a
// Workout's Exercises and a Category's Starting Exercises: each row's
// position, and the Superset it's in. Both fall into groups the same way, an
// Exercise on its own or a Superset's Exercises together (see
// current-exercise's groupsOf), and keep them so here. Synchronous, for use
// in a transaction.

import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';

import { notDeleted } from './records';
import { categoryExercises, exerciseEntries } from './schema';
import type { TrackerDatabase } from './tracker';

// Which list: a Workout's Exercises, or a Category's Starting Exercises.
export type ExerciseList = { workoutId: string } | { categoryId: string };

// The list's table, and which of its rows are the list's, still there.
function rowsOf(list: ExerciseList) {
  return 'workoutId' in list
    ? {
        table: exerciseEntries,
        inList: and(eq(exerciseEntries.workoutId, list.workoutId), notDeleted(exerciseEntries)),
      }
    : {
        table: categoryExercises,
        inList: and(
          eq(categoryExercises.categoryId, list.categoryId),
          notDeleted(categoryExercises),
        ),
      };
}

// Saves the list's order, as a move gave it: every row of it by ID, first to
// last.
export function saveOrder(tx: TrackerDatabase, list: ExerciseList, order: string[]) {
  const { table, inList } = rowsOf(list);
  order.forEach((id, position) => {
    tx.update(table).set({ position }).where(and(inList, eq(table.id, id))).run();
  });
}

// A Superset left with one Exercise, after one is taken out, removed or left
// out, stops being a Superset.
export function endLoneSupersets(tx: TrackerDatabase, list: ExerciseList) {
  const { table, inList } = rowsOf(list);
  const lone = tx
    .select({ supersetId: table.supersetId })
    .from(table)
    .where(and(inList, isNotNull(table.supersetId)))
    .groupBy(table.supersetId)
    .having(sql`count(*) = 1`);
  tx.update(table)
    .set({ supersetId: null })
    .where(and(inList, inArray(table.supersetId, lone)))
    .run();
}
