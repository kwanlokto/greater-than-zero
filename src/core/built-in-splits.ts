// The built-in Splits: the Splits Notch comes with, which the lifter picks
// from to make a Split of their own. Each of their Categories comes with
// starting Exercises. Migrations write them; the core only reads them.

import { and, asc, eq, type SQL } from 'drizzle-orm';

import { notDeleted, stillThere } from './records';
import { builtInCategories, builtInSplitEntries, builtInSplits } from './schema';
import { findSplitCalled } from './splits';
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
export type BuiltInSplitToPreview = BuiltInSplit & {
  // Whether the lifter has a Split of its name, whatever its capitals, which
  // using it switches on as it is.
  lifterHasOne: boolean;
};

export type BuiltInSplits = ReturnType<typeof createBuiltInSplits>;

export function createBuiltInSplits({ db }: { db: TrackerDatabase }) {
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

  // The built-in Splits matching `where`, in the order "New split" lists them,
  // each with its Categories in order.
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
          with: { builtInCategory: { columns: { id: true, name: true } } },
        },
      },
    });
    return found.map(({ entries, ...split }) => ({
      ...split,
      categories: entries.map(({ builtInCategory }) => builtInCategory),
    }));
  }

  const commands = {
    // Every built-in Split, in the order "New split" lists them.
    getBuiltInSplits(): Promise<BuiltInSplit[]> {
      return findBuiltInSplits(undefined);
    },

    // A built-in Split, and whether the lifter has a Split of its name.
    // Undefined when there's no such built-in Split.
    async getBuiltInSplit(id: string): Promise<BuiltInSplitToPreview | undefined> {
      const [split] = await findBuiltInSplits(eq(builtInSplits.id, id));
      return split && { ...split, lifterHasOne: findSplitCalled(db, split.name) !== undefined };
    },
  };

  return { commands, requireBuiltInSplit };
}
