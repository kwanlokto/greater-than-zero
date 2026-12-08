// The built-in Splits: the Splits Notch comes with, which the lifter picks
// from to make a Split of their own. Their Categories are names and the
// muscle groups they train, with no Exercises. Migrations write them; the core
// only reads them.

import { and, asc, eq, sql, type SQL } from 'drizzle-orm';

import { inLibraryOrder, type Categories } from './categories';
import { notDeleted, stillThere } from './records';
import {
  builtInCategories,
  builtInCategoryMuscleGroups,
  builtInSplitEntries,
  builtInSplits,
  type MuscleGroup,
} from './schema';
import { findSplitCalled } from './splits';
import type { TrackerDatabase } from './tracker';

// A Split Notch comes with, e.g. Push / Pull / Legs.
export type BuiltInSplit = {
  id: string;
  name: string;
  // In the order they come up.
  categories: BuiltInCategory[];
};

// One Category of the built-in Splits, by name, with the muscle groups a
// Category made from it trains. A name is one built-in Category, in whichever
// Splits it's in.
export type BuiltInCategory = {
  id: string;
  name: string;
  // In the library's order.
  muscleGroups: MuscleGroup[];
};

export type BuiltInSplits = ReturnType<typeof createBuiltInSplits>;

type BuiltInSplitDependencies = {
  db: TrackerDatabase;
  categories: Pick<Categories, 'findCalled'>;
};

export function createBuiltInSplits({ db, categories }: BuiltInSplitDependencies) {
  // The built-in Category's muscle groups, in the library's order.
  // Synchronous, so it can run inside a transaction.
  function muscleGroupsOf(q: TrackerDatabase, builtInCategoryId: string): MuscleGroup[] {
    const rows = q
      .select({ muscleGroup: builtInCategoryMuscleGroups.muscleGroup })
      .from(builtInCategoryMuscleGroups)
      .where(
        and(
          eq(builtInCategoryMuscleGroups.builtInCategoryId, builtInCategoryId),
          notDeleted(builtInCategoryMuscleGroups),
        ),
      )
      .all();
    return inLibraryOrder(rows.map(({ muscleGroup }) => muscleGroup));
  }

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
    return {
      ...split,
      categories: inOrder.map(category => ({
        ...category,
        muscleGroups: muscleGroupsOf(tx, category.id),
      })),
    };
  }

  // The built-in Splits matching `where`, in the order "New split" lists them,
  // each with its Categories in order. A Category the lifter has by its name,
  // whatever its capitals, shows their muscle groups, as using the Split keeps
  // it as it is.
  async function findBuiltInSplits(where: SQL | undefined): Promise<BuiltInSplit[]> {
    const found = await db.query.builtInSplits.findMany({
      where: and(where, notDeleted(builtInSplits)),
      orderBy: asc(builtInSplits.position),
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
                muscleGroups: {
                  where: notDeleted(builtInCategoryMuscleGroups),
                  columns: { muscleGroup: true },
                },
              },
            },
          },
        },
      },
    });
    return found.map(({ entries, ...split }) => ({
      ...split,
      categories: entries.map(({ builtInCategory: { muscleGroups, ...category } }) => ({
        ...category,
        muscleGroups:
          categories.findCalled(db, category.name)?.muscleGroups ??
          inLibraryOrder(muscleGroups.map(({ muscleGroup }) => muscleGroup)),
      })),
    }));
  }

  const commands = {
    // The built-in Splits the lifter has no Split of the name of, whatever its
    // capitals, in the order "New split" lists them: using one they have only
    // switches theirs on.
    async getBuiltInSplitsToPick(): Promise<BuiltInSplit[]> {
      const all = await findBuiltInSplits(undefined);
      return all.filter(({ name }) => findSplitCalled(db, name) === undefined);
    },

    // A built-in Split, whether the lifter has one of its name or not, so its
    // preview stays put while "Use this split" leaves it. Undefined when
    // there's no such built-in Split.
    async getBuiltInSplit(id: string): Promise<BuiltInSplit | undefined> {
      const [split] = await findBuiltInSplits(eq(builtInSplits.id, id));
      return split;
    },

    // The muscle groups of the built-in Category with the name typed,
    // whatever its capitals, for a new Category of that name to start with.
    // None for a name no built-in Category has.
    async getBuiltInMuscleGroups(name: string): Promise<MuscleGroup[]> {
      const builtIn = db
        .select({ id: builtInCategories.id })
        .from(builtInCategories)
        .where(
          and(
            sql`${builtInCategories.name} = ${name.trim()} COLLATE NOCASE`,
            notDeleted(builtInCategories),
          ),
        )
        .get();
      return builtIn ? muscleGroupsOf(db, builtIn.id) : [];
    },
  };

  return { commands, requireBuiltInSplit };
}
