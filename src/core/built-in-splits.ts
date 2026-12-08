// The built-in Splits: the Splits Notch comes with, which the lifter picks
// from to make a Split of their own. Each of their Categories comes with
// starting Exercises. Migrations write them; the core only reads them.

import { and, asc, eq } from 'drizzle-orm';

import type { Categories } from './categories';
import { exerciseQueryColumns, type Exercise } from './exercises';
import { notDeleted, stillThere } from './records';
import { builtInCategories, builtInSplitEntries, builtInSplits, startingExercises } from './schema';
import { startsWith, type StartsWith } from './starting-exercises';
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
  // What the lifter's Category with this name starts with instead, which
  // using the Split keeps: a repeat of their latest Workout in it, or the
  // Exercises they set for it. Null when they have no Category of that name,
  // or it would start with these.
  keepsYours: Extract<StartsWith, { from: 'latest workout' | 'edit' }> | null;
};

type BuiltInSplitDependencies = {
  db: TrackerDatabase;
  categories: Pick<Categories, 'findCalled'>;
};

export type BuiltInSplits = ReturnType<typeof createBuiltInSplits>;

export function createBuiltInSplits({
  db,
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

  // What the lifter's Category of this name starts with instead (see
  // BuiltInCategoryToPreview).
  function keepsYours(name: string): BuiltInCategoryToPreview['keepsYours'] {
    const category = findCalled(db, name);
    if (!category) return null;
    const theirs = startsWith(db, category.id);
    return theirs.from === 'latest workout' || theirs.from === 'edit' ? theirs : null;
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
        categories: entries.map(({ builtInCategory }) => {
          const { startingExercises: starting, ...category } = builtInCategory;
          return {
            ...category,
            startingExercises: starting.map(({ exercise }) => exercise),
            keepsYours: keepsYours(category.name),
          };
        }),
      };
    },
  };

  return { commands, requireBuiltInSplit };
}
