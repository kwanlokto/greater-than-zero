// The order of a Workout's Exercises as their rows keep it: each row's
// position, and the Superset it's in. They fall into groups, an Exercise on
// its own or a Superset's Exercises together (see current-exercise's
// groupsOf), and keep them so here. Synchronous, for use in a transaction.

import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';

import { notDeleted } from './records';
import { exerciseEntries } from './schema';
import type { TrackerDatabase } from './tracker';

// Which Workout's Exercises.
export type ExerciseList = { workoutId: string };

// The Workout's Exercise entries still there.
function rowsOf({ workoutId }: ExerciseList) {
  return {
    table: exerciseEntries,
    inList: and(eq(exerciseEntries.workoutId, workoutId), notDeleted(exerciseEntries)),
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
