// The built-in Splits: the Splits Notch comes with, which the lifter picks
// from to make a Split of their own. Each of their Categories comes with
// starting Exercises. Migrations write them; the core only reads them.

import { and, asc, eq, inArray } from 'drizzle-orm';

import type { Categories } from './categories';
import { exerciseColumns, exerciseQueryColumns, type Exercise } from './exercises';
import { notDeleted, stillThere } from './records';
import {
  builtInCategories,
  builtInSplitEntries,
  builtInSplits,
  categories,
  exercises,
  startingExercises,
} from './schema';
import type { SessionHistory } from './session-history';
import type { TrackerDatabase } from './tracker';

// A Split Notch comes with, e.g. Push / Pull / Legs.
export type BuiltInSplit = {
  id: string;
  name: string;
  // In the order they come up.
  categories: BuiltInCategory[];
};

// One Category of the built-in Splits, by name. A name is one built-in
// Category, in whichever Splits it's in.
export type BuiltInCategory = {
  id: string;
  name: string;
};

// A built-in Split as its preview shows it, before the lifter uses it.
export type BuiltInSplitToPreview = Omit<BuiltInSplit, 'categories'> & {
  categories: BuiltInCategoryToPreview[];
};

// One of its Categories, with what its first Workout would start with.
export type BuiltInCategoryToPreview = BuiltInCategory & {
  // What its first Workout starts with, in that Workout's order.
  startingExercises: Exercise[];
  // The lifter has finished a Workout in a Category of theirs with this
  // name, so using the Split would repeat their latest instead.
  alreadyDone: boolean;
};

type BuiltInSplitDependencies = {
  db: TrackerDatabase;
  history: Pick<SessionHistory, 'latestFinishedIn'>;
  categories: Pick<Categories, 'findCalled'>;
};

export type BuiltInSplits = ReturnType<typeof createBuiltInSplits>;

export function createBuiltInSplits({
  db,
  history,
  categories: { findCalled },
}: BuiltInSplitDependencies) {
  // The built-in Split with its Categories in order. Synchronous, so it can
  // run inside a transaction.
  function requireBuiltInSplit(tx: TrackerDatabase, id: string): BuiltInSplit {
    const split = tx
      .select({ id: builtInSplits.id, name: builtInSplits.name })
      .from(builtInSplits)
      .where(stillThere(builtInSplits, id))
      .get();
    if (!split) throw new Error('No such built-in Split');
    const inOrder = tx
      .select({ id: builtInCategories.id, name: builtInCategories.name })
      .from(builtInSplitEntries)
      .innerJoin(builtInCategories, eq(builtInSplitEntries.builtInCategoryId, builtInCategories.id))
      .where(and(eq(builtInSplitEntries.builtInSplitId, id), notDeleted(builtInSplitEntries)))
      .orderBy(asc(builtInSplitEntries.position))
      .all();
    return { ...split, categories: inOrder };
  }

  // Whether the lifter has finished a Workout in their Category of this name.
  async function alreadyDone(name: string): Promise<boolean> {
    const category = findCalled(db, name);
    return category !== undefined && (await history.latestFinishedIn(category.id)) !== undefined;
  }

  const commands = {
    // Every built-in Split, in the order "New split" lists them.
    async getBuiltInSplits(): Promise<BuiltInSplit[]> {
      const found = await db.query.builtInSplits.findMany({
        where: notDeleted(builtInSplits),
        orderBy: asc(builtInSplits.position),
        columns: { id: true, name: true },
        with: {
          entries: {
            where: notDeleted(builtInSplitEntries),
            orderBy: asc(builtInSplitEntries.position),
            columns: {},
            with: { builtInCategory: { columns: { id: true, name: true } } },
          },
        },
      });
      return found.map(({ entries, ...split }) => ({
        ...split,
        categories: entries.map(({ builtInCategory }) => builtInCategory),
      }));
    },

    // A built-in Split with each Category's starting Exercises. Undefined
    // when there's no such built-in Split.
    async getBuiltInSplit(id: string): Promise<BuiltInSplitToPreview | undefined> {
      const found = await db.query.builtInSplits.findFirst({
        where: and(eq(builtInSplits.id, id), notDeleted(builtInSplits)),
        columns: { id: true, name: true },
        with: {
          entries: {
            where: notDeleted(builtInSplitEntries),
            orderBy: asc(builtInSplitEntries.position),
            columns: {},
            with: {
              builtInCategory: {
                columns: { id: true, name: true },
                with: {
                  startingExercises: {
                    where: notDeleted(startingExercises),
                    orderBy: asc(startingExercises.position),
                    columns: {},
                    with: { exercise: { columns: exerciseQueryColumns } },
                  },
                },
              },
            },
          },
        },
      });
      if (!found) return undefined;
      const { entries, ...split } = found;
      return {
        ...split,
        categories: await Promise.all(
          entries.map(async ({ builtInCategory }) => {
            const { startingExercises: starting, ...category } = builtInCategory;
            return {
              ...category,
              startingExercises: starting.map(({ exercise }) => exercise),
              alreadyDone: await alreadyDone(category.name),
            };
          }),
        ),
      };
    },
  };

  // The starting Exercises of each of these Categories, in order, by the
  // Category's ID: those of the built-in Category it was found or made for
  // when a built-in Split was last used. One no built-in Split was used with
  // has none, and isn't in the map.
  async function startingExercisesOf(categoryIds: string[]): Promise<Map<string, Exercise[]>> {
    const found = new Map<string, Exercise[]>();
    if (categoryIds.length === 0) return found;
    const rows = await db
      .select({ categoryId: categories.id, ...exerciseColumns })
      .from(categories)
      .innerJoin(
        startingExercises,
        eq(startingExercises.builtInCategoryId, categories.builtInCategoryId),
      )
      .innerJoin(exercises, eq(startingExercises.exerciseId, exercises.id))
      .where(and(inArray(categories.id, [...new Set(categoryIds)]), notDeleted(startingExercises)))
      .orderBy(asc(startingExercises.position));
    for (const { categoryId, ...exercise } of rows) {
      found.set(categoryId, [...(found.get(categoryId) ?? []), exercise]);
    }
    return found;
  }

  // What a Workout started in the Category now begins with: its starting
  // Exercises, in order, while none in it has been finished. None after that,
  // when starting it repeats its latest instead, or for a Category without
  // them. Next up shows this and startWorkout starts with it, so they agree.
  async function startingExercisesNow(categoryId: string): Promise<Exercise[]> {
    if ((await history.latestFinishedIn(categoryId)) !== undefined) return [];
    return (await startingExercisesOf([categoryId])).get(categoryId) ?? [];
  }

  return { commands, requireBuiltInSplit, startingExercisesOf, startingExercisesNow };
}
