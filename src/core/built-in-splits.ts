// The built-in Splits: the Splits Notch comes with, which the lifter switches
// on and off as they are, never copied or changed. Their Categories are names
// and the muscle groups they train, with no Exercises, and every phone has a
// Category of each of those names, which is the one a built-in Split runs.
// Migrations write them; the core only reads them, but for which one is
// active, kept on the settings row (see splits.ts).

import { and, asc, eq, notExists, sql } from 'drizzle-orm';

import { inLibraryOrder, type Categories } from './categories';
import { notDeleted, stillThere } from './records';
import {
  builtInCategories,
  builtInCategoryMuscleGroups,
  builtInSplitEntries,
  builtInSplits,
  settings,
  splits,
  type MuscleGroup,
} from './schema';
import type { TrackerDatabase } from './tracker';

// A Split Notch comes with, e.g. Push / Pull / Legs, as the Library lists
// it: its name and its Categories' names, in order.
export type BuiltInSplitToPick = {
  id: string;
  name: string;
  // Whether it's the active Split, the one next up comes from.
  isActive: boolean;
  // In the order they come up, by the built-in names.
  categories: { id: string; name: string }[];
};

// A built-in Split as its screen (S42) shows it: with each of its Categories
// as it runs them.
export type BuiltInSplit = {
  id: string;
  name: string;
  // Whether it's the active Split. For one the lifter has a Split of the name
  // of, which hides it from the Library, whether theirs is (a name is one
  // Split).
  isActive: boolean;
  // In the order they come up.
  categories: BuiltInCategory[];
};

// One Category of a built-in Split, as the Split runs it: the lifter's
// Category of its name, whatever its capitals, as it is, with its own name
// and muscle groups. A name is one built-in Category, in whichever Splits
// it's in.
export type BuiltInCategory = {
  // The built-in Category's.
  id: string;
  name: string;
  // In the library's order.
  muscleGroups: MuscleGroup[];
  // The lifter's Category it is. Every phone has one of each name a built-in
  // Split has (migration 0044), so null only for a built-in Category of no
  // built-in Split, shown with its own muscle groups.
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

  // The built-in Category as a built-in Split runs it (see BuiltInCategory).
  function asRun(q: TrackerDatabase, builtIn: { id: string; name: string }): BuiltInCategory {
    const theirs = categories.findCalled(q, builtIn.name);
    return theirs
      ? { id: builtIn.id, name: theirs.name, muscleGroups: theirs.muscleGroups, theirs: theirs.id }
      : { ...builtIn, muscleGroups: muscleGroupsOf(q, builtIn.id), theirs: null };
  }

  // The built-in Split that's active, if one is, and is still offered.
  function findActiveBuiltInSplitId(q: TrackerDatabase): string | null {
    const active = q
      .select({ id: builtInSplits.id })
      .from(settings)
      .innerJoin(builtInSplits, eq(settings.activeBuiltInSplitId, builtInSplits.id))
      .where(notDeleted(builtInSplits))
      .get();
    return active?.id ?? null;
  }

  // The built-in Split called `name`, whatever its capitals, if one is still
  // offered: a name is one Split, built-in ones included.
  function findBuiltInSplitCalled(
    q: TrackerDatabase,
    name: string,
  ): { id: string; name: string } | undefined {
    return q
      .select({ id: builtInSplits.id, name: builtInSplits.name })
      .from(builtInSplits)
      .where(
        and(
          sql`${builtInSplits.name} = ${name.trim()} COLLATE NOCASE`,
          notDeleted(builtInSplits),
        ),
      )
      .get();
  }

  // The built-in Split with its Categories in order, as it runs them.
  // Undefined when there's no such built-in Split.
  function findBuiltInSplit(q: TrackerDatabase, id: string): BuiltInSplit | undefined {
    const split = q
      .select({ id: builtInSplits.id, name: builtInSplits.name })
      .from(builtInSplits)
      .where(stillThere(builtInSplits, id))
      .get();
    if (!split) return undefined;
    const theirs = q
      .select({ isActive: splits.isActive })
      .from(splits)
      .where(and(sql`${splits.name} = ${split.name} COLLATE NOCASE`, notDeleted(splits)))
      .get();
    const isActive = theirs ? theirs.isActive : findActiveBuiltInSplitId(q) === id;
    const inOrder = q
      .select({ id: builtInCategories.id, name: builtInCategories.name })
      .from(builtInSplitEntries)
      .innerJoin(builtInCategories, eq(builtInSplitEntries.builtInCategoryId, builtInCategories.id))
      .where(and(eq(builtInSplitEntries.builtInSplitId, id), notDeleted(builtInSplitEntries)))
      .orderBy(asc(builtInSplitEntries.position))
      .all();
    return { ...split, isActive, categories: inOrder.map(category => asRun(q, category)) };
  }

  function requireBuiltInSplit(tx: TrackerDatabase, id: string): BuiltInSplit {
    const split = findBuiltInSplit(tx, id);
    if (!split) throw new Error('No such built-in Split');
    return split;
  }

  const commands = {
    // The built-in Splits the lifter has no Split of the name of, whatever its
    // capitals, as the Library lists them: a lifter's Split made from one
    // before (#89) takes its place, as a name is one Split.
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
      const activeId = findActiveBuiltInSplitId(db);
      return toPick.map(split => ({
        ...split,
        isActive: split.id === activeId,
        categories: entries
          .filter(({ splitId }) => splitId === split.id)
          .map(({ id, name }) => ({ id, name })),
      }));
    },

    // A built-in Split, whether the lifter has one of its name or not.
    // Undefined when there's no such built-in Split.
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

  return {
    commands,
    requireBuiltInSplit,
    findActiveBuiltInSplitId,
    findBuiltInSplitCalled,
  };
}
