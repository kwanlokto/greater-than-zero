// Reading Workouts: each with its Category, its entries, their Exercises, and
// the Sets logged and still planned, as every area that shows or works from a
// Workout sees it. Workouts and History's day both read here.

import { and, asc, eq, type SQL } from 'drizzle-orm';

import {
  dueOnEachPage,
  isDropUnderWay,
  isWarmUpUnderWay,
  standingToShow,
  turnFactsOf,
} from './current-exercise';
import { exerciseQueryColumns } from './exercises';
import { blockOf, blockPartOf, type IntervalBlock } from './interval-blocks';
import { notDeleted } from './records';
import {
  exerciseEntries,
  intervalBlockPeriods,
  plannedSets,
  sets,
  workouts,
  type WeightUnit,
} from './schema';
import { workoutOrder } from './session-history';
import type { TrackerDatabase } from './tracker';
import { withDisplayWeight } from './weights';
import type { Workout } from './workouts';

export type WorkoutReads = ReturnType<typeof createWorkoutReads>;

export function createWorkoutReads(
  db: TrackerDatabase,
  { getDisplayUnit }: { getDisplayUnit: () => Promise<WeightUnit> },
) {
  // The Workouts matching `where`, in the order Workouts go in. Deleted ones,
  // and their removed entries and deleted Sets, are left out.
  async function findWorkouts(where: SQL | undefined): Promise<Workout[]> {
    const found = await db.query.workouts.findMany({
      where: and(where, notDeleted(workouts)),
      orderBy: workoutOrder,
      columns: {
        id: true,
        localDate: true,
        startedAt: true,
        finishedAt: true,
        isBackfilled: true,
        restEndsAt: true,
        categoryId: true,
        startedInCategory: true,
        currentEntryId: true,
        latestEntryId: true,
        dropFromSetId: true,
        warmUpUnderWay: true,
      },
      with: {
        category: { columns: { name: true } },
        entries: {
          where: notDeleted(exerciseEntries),
          orderBy: asc(exerciseEntries.position),
          columns: {
            id: true,
            supersetId: true,
            intervalBlockId: true,
            blockWeight: true,
            blockWeightUnit: true,
            targetReps: true,
            blockReps: true,
          },
          with: {
            exercise: { columns: exerciseQueryColumns },
            intervalBlock: {
              with: {
                periods: {
                  where: notDeleted(intervalBlockPeriods),
                  columns: { period: true, reps: true },
                },
              },
            },
            sets: {
              where: notDeleted(sets),
              orderBy: asc(sets.position),
              columns: {
                id: true,
                weight: true,
                weightUnit: true,
                reps: true,
                isWarmUp: true,
                isDrop: true,
                loggedAt: true,
                plannedSetId: true,
              },
            },
            plannedSets: {
              where: notDeleted(plannedSets),
              orderBy: asc(plannedSets.position),
              columns: {
                id: true,
                weight: true,
                weightUnit: true,
                reps: true,
                isWarmUp: true,
                isDrop: true,
              },
            },
          },
        },
      },
    });
    const displayUnit = await getDisplayUnit();
    return found.map(row => {
      const { category, currentEntryId, latestEntryId, dropFromSetId, warmUpUnderWay, ...workout } =
        row;
      const isInProgress = workout.finishedAt === null;
      const facts = workout.entries.map(entry =>
        turnFactsOf({ ...entry, blockStarted: Boolean(entry.intervalBlock?.startedAt) }),
      );
      // Each block once, shared by its Exercises.
      const blocks = new Map<string, IntervalBlock>();
      const blockOfEntry = ({ intervalBlock }: (typeof workout.entries)[number]) => {
        if (!intervalBlock) return null;
        const { periods, ...blockRow } = intervalBlock;
        const count = workout.entries.filter(each => each.intervalBlockId === blockRow.id).length;
        const block = blocks.get(blockRow.id) ?? blockOf(blockRow, periods, count);
        blocks.set(blockRow.id, block);
        return block;
      };
      const { states, ...standing } = standingToShow(
        { currentEntryId, latestEntryId, isFinished: !isInProgress },
        facts,
      );
      const due = new Set(isInProgress ? dueOnEachPage(standing, facts) : []);
      return {
        ...workout,
        categoryName: category?.name ?? null,
        entries: workout.entries.map((read, index) => {
          const { intervalBlock, blockWeight, blockWeightUnit, targetReps, blockReps, ...entry } =
            read;
          const block = blockOfEntry(read);
          const part = { blockWeight, blockWeightUnit, targetReps, blockReps };
          return {
            ...entry,
            inBlock: block && { ...blockPartOf(part, displayUnit), block },
            sets: entry.sets.map(({ plannedSetId, ...set }) => ({
              ...withDisplayWeight(set, displayUnit),
              fromPlan: plannedSetId !== null,
            })),
            state: states[index],
            isDue: due.has(entry.id),
            dropUnderWay: isDropUnderWay(
              { currentEntryId: standing.currentEntryId, dropFromSetId },
              entry.id,
              entry.sets[entry.sets.length - 1],
            ),
            warmUpUnderWay: isWarmUpUnderWay(
              { currentEntryId: standing.currentEntryId, warmUpUnderWay },
              entry.id,
            ),
          };
        }),
        ...standing,
      };
    });
  }

  // Undefined once it's deleted.
  async function findWorkout(id: string): Promise<Workout | undefined> {
    const [workout] = await findWorkouts(eq(workouts.id, id));
    return workout;
  }

  return { findWorkouts, findWorkout };
}
