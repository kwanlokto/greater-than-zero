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
  };

  return { commands, requireBuiltInSplit };
}
