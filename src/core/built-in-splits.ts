// The built-in Splits: the Splits Notch comes with, which the lifter picks
// from to make a Split of their own. Their Categories are names and the
// muscle groups they train, with no Exercises. Migrations write them; the core
// only reads them.

import { and, asc, eq, notExists, sql } from 'drizzle-orm';

import { inLibraryOrder, type Categories } from './categories';
import { notDeleted, stillThere } from './records';
import {
  builtInCategories,
  builtInCategoryMuscleGroups,
  builtInSplitEntries,
  builtInSplits,
  splits,
  type MuscleGroup,
} from './schema';
import type { TrackerDatabase } from './tracker';

// A Split Notch comes with, e.g. Push / Pull / Legs, as New split (S32)
// lists it: its name and its Categories' names, in order.
export type BuiltInSplitToPick = {
  id: string;
  name: string;
  // In the order they come up, by the built-in names.
  categories: { id: string; name: string }[];
};

// A built-in Split as its preview (S42) shows it: with each of its
// Categories as using it makes them.
export type BuiltInSplit = {
  id: string;
  name: string;
  // In the order they come up.
  categories: BuiltInCategory[];
};

// One Category of a built-in Split, as using the Split makes it: the
// lifter's Category of its name, whatever its capitals, kept as it is, with
// its own name and muscle groups; or with none, a new one with the built-in
// Category's. A name is one built-in Category, in whichever Splits it's in.
export type BuiltInCategory = {
  // The built-in Category's.
  id: string;
  name: string;
  // In the library's order.
  muscleGroups: MuscleGroup[];
  // The lifter's Category it is, or null for one using the Split makes.
  theirs: string | null;
};

export type BuiltInSplits = ReturnType<typeof createBuiltInSplits>;

type BuiltInSplitDependencies = {
  db: TrackerDatabase;
  categories: Pick<Categories, 'findCalled'>;
};

export function createBuiltInSplits({ db, categories }: BuiltInSplitDependencies) {
  // The built-in Category's muscle groups, in the library's order.
  // Synchronous, like those below, so they can run inside a transaction.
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

  // What using a Split makes of the built-in Category (see BuiltInCategory):
  // the preview shows it so, and "Use this split" makes it so.
  function asUsed(q: TrackerDatabase, builtIn: { id: string; name: string }): BuiltInCategory {
    const theirs = categories.findCalled(q, builtIn.name);
    return theirs
      ? { id: builtIn.id, name: theirs.name, muscleGroups: theirs.muscleGroups, theirs: theirs.id }
      : { ...builtIn, muscleGroups: muscleGroupsOf(q, builtIn.id), theirs: null };
  }

  // The built-in Split with its Categories in order, as using it makes them.
  // Undefined when there's no such built-in Split.
  function findBuiltInSplit(q: TrackerDatabase, id: string): BuiltInSplit | undefined {
    const split = q
      .select({ id: builtInSplits.id, name: builtInSplits.name })
      .from(builtInSplits)
      .where(stillThere(builtInSplits, id))
      .get();
    if (!split) return undefined;
    const inOrder = q
      .select({ id: builtInCategories.id, name: builtInCategories.name })
      .from(builtInSplitEntries)
      .innerJoin(builtInCategories, eq(builtInSplitEntries.builtInCategoryId, builtInCategories.id))
      .where(and(eq(builtInSplitEntries.builtInSplitId, id), notDeleted(builtInSplitEntries)))
      .orderBy(asc(builtInSplitEntries.position))
      .all();
    return { ...split, categories: inOrder.map(category => asUsed(q, category)) };
  }

  function requireBuiltInSplit(tx: TrackerDatabase, id: string): BuiltInSplit {
    const split = findBuiltInSplit(tx, id);
    if (!split) throw new Error('No such built-in Split');
    return split;
  }

  const commands = {
    // The built-in Splits the lifter has no Split of the name of, whatever its
    // capitals, in the order "New split" lists them: using one they have only
    // switches theirs on.
    async getBuiltInSplitsToPick(): Promise<BuiltInSplitToPick[]> {
      const theirs = db
        .select({ id: splits.id })
        .from(splits)
        .where(and(sql`${splits.name} = ${builtInSplits.name} COLLATE NOCASE`, notDeleted(splits)));
      const toPick = db
        .select({ id: builtInSplits.id, name: builtInSplits.name })
        .from(builtInSplits)
        .where(and(notDeleted(builtInSplits), notExists(theirs)))
        .orderBy(asc(builtInSplits.position))
        .all();
      const entries = db
        .select({
          splitId: builtInSplitEntries.builtInSplitId,
          id: builtInCategories.id,
          name: builtInCategories.name,
        })
        .from(builtInSplitEntries)
        .innerJoin(
          builtInCategories,
          eq(builtInSplitEntries.builtInCategoryId, builtInCategories.id),
        )
        .where(notDeleted(builtInSplitEntries))
        .orderBy(asc(builtInSplitEntries.position))
        .all();
      return toPick.map(split => ({
        ...split,
        categories: entries
          .filter(({ splitId }) => splitId === split.id)
          .map(({ id, name }) => ({ id, name })),
      }));
    },

    // A built-in Split, whether the lifter has one of its name or not, so its
    // preview stays put while "Use this split" leaves it. Undefined when
    // there's no such built-in Split.
    async getBuiltInSplit(id: string): Promise<BuiltInSplit | undefined> {
      return findBuiltInSplit(db, id);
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
