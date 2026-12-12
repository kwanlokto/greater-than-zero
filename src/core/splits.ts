// Splits: Categories done in turn, and the one next up.

import { and, asc, eq, notInArray, sql, type SQL } from 'drizzle-orm';

import { moveInList, notDeleted, positionAfterLast, softDelete, stillThere } from './records';
import type { BuiltInSplits } from './built-in-splits';
import { inLibraryOrder, type Categories, type Category, type NewCategory } from './categories';
import { categoryMuscleGroups, splitEntries, splits } from './schema';
import type { SessionHistory } from './session-history';
import { withStartsWith, type CategoryExercises } from './starting-exercises';
import type { TrackerDatabase } from './tracker';

// Categories done in turn, e.g. Push → Pull → Legs. The active one decides
// which Category is next up.
export type Split = {
  id: string;
  name: string;
  isActive: boolean;
  // In the order they come up.
  entries: SplitEntry[];
};

// A Category at its place in a Split.
export type SplitEntry = {
  id: string;
  category: Category;
};

// The Category to do next from the active Split, with what starting it
// brings (see StartsWith). startCategory starts it so.
export type NextUp = CategoryExercises;

// What Save on a Split's screen writes all at once: its name, whether it's
// the active one, and its Categories in the order they come up, each one the
// lifter has or a new one, made on saving.
export type SplitChanges = {
  name: string;
  isActive: boolean;
  categories: ({ id: string } | NewCategory)[];
};

// A Category comes up once in a Split, so next up knows where it's at.
// addCategoryToSplit and saveSplit enforce it; Add category (S34) offers
// Categories by the Split's draft instead (see canAddToDraft).
export function canAddToSplit(split: Pick<Split, 'entries'>, categoryId: string): boolean {
  return split.entries.every(({ category }) => category.id !== categoryId);
}

// The Split next up comes from.
function activeSplit() {
  return and(eq(splits.isActive, true), notDeleted(splits));
}

// Leaves no Split active, before another is switched on: there's never more
// than one.
function switchOffActive(tx: TrackerDatabase): void {
  tx.update(splits).set({ isActive: false }).where(eq(splits.isActive, true)).run();
}

// The lifter's Split called `name`, whatever its capitals ("arnold" is
// "Arnold"), if there is one: a name is one Split. Synchronous, so it can run
// inside a transaction.
export function findSplitCalled(
  q: TrackerDatabase,
  name: string,
): Omit<Split, 'entries'> | undefined {
  return q
    .select({ id: splits.id, name: splits.name, isActive: splits.isActive })
    .from(splits)
    .where(and(sql`${splits.name} = ${name.trim()} COLLATE NOCASE`, notDeleted(splits)))
    .get();
}

function requireSplitName(typed: string): string {
  const name = typed.trim();
  if (!name) throw new Error('A Split needs a name');
  return name;
}

// Refuses a name another Split has. `renamingId` is the Split being renamed,
// which may change its own name's capitals.
function refuseTaken(tx: TrackerDatabase, name: string, renamingId?: string): void {
  const taken = findSplitCalled(tx, name);
  if (taken && taken.id !== renamingId) {
    throw new Error(`There's already a Split called ${taken.name}`);
  }
}

type SplitDependencies = {
  db: TrackerDatabase;
  now: () => Date;
  history: Pick<SessionHistory, 'lastDoneAmong'>;
  categories: Pick<Categories, 'requireCategory' | 'create'>;
  builtInSplits: Pick<BuiltInSplits, 'requireBuiltInSplit'>;
};

export type Splits = ReturnType<typeof createSplits>;

export function createSplits({
  db,
  now,
  history,
  categories,
  builtInSplits: { requireBuiltInSplit },
}: SplitDependencies) {
  // The Splits matching `where`, by name, each with its Categories in order.
  // Deleted Splits and removed Categories are left out.
  async function findSplits(where: SQL | undefined): Promise<Split[]> {
    const found = await db.query.splits.findMany({
      where: and(where, notDeleted(splits)),
      orderBy: sql`${splits.name} COLLATE NOCASE`,
      columns: { id: true, name: true, isActive: true },
      with: {
        entries: {
          where: notDeleted(splitEntries),
          orderBy: asc(splitEntries.position),
          columns: { id: true },
          with: {
            category: {
              columns: { id: true, name: true },
              with: {
                muscleGroups: {
                  where: notDeleted(categoryMuscleGroups),
                  columns: { muscleGroup: true },
                },
              },
            },
          },
        },
      },
    });
    return found.map(split => ({
      ...split,
      entries: split.entries.map(({ id, category: { muscleGroups, ...category } }) => ({
        id,
        category: {
          ...category,
          muscleGroups: inLibraryOrder(muscleGroups.map(({ muscleGroup }) => muscleGroup)),
        },
      })),
    }));
  }

  // The Category to do next from the active Split: the one after the
  // Category, among those in it, that was done last, wrapping around. It's read
  // from History: every finished Workout in one of its Categories counts,
  // whenever it was done and whichever Split was active then. The first one
  // when none of them has been done. Null with no active Split, or an empty
  // one. Starting it repeats its latest finished Workout, or starts one in it
  // with the Exercises set for it, if they're newer, or empty (see
  // StartsWith and startCategory).
  async function findNextUp(): Promise<NextUp | null> {
    const [active] = await findSplits(activeSplit());
    if (!active || active.entries.length === 0) return null;
    const lastDone = await history.lastDoneAmong(active.entries.map(({ category }) => category.id));
    // -1 when none has been done, so the first one.
    const lastIndex = active.entries.findIndex(({ category }) => category.id === lastDone);
    return withStartsWith(db, active.entries[(lastIndex + 1) % active.entries.length].category);
  }

  const commands = {
    // A Split made while none is active is the active one at once, so next
    // up shows without the lifter finding a switch. A name another Split has,
    // whatever its capitals, is refused.
    async createSplit(name: string): Promise<{ id: string }> {
      const wanted = requireSplitName(name);
      // Checked and inserted together, so there's never more than one active,
      // or two of one name.
      return db.transaction(tx => {
        refuseTaken(tx, wanted);
        const active = tx.select({ id: splits.id }).from(splits).where(activeSplit()).get();
        return tx
          .insert(splits)
          .values({ name: wanted, isActive: !active })
          .returning({ id: splits.id })
          .get();
      });
    },

    // The lifter's Split of a built-in one's name, whatever its capitals, as
    // they left it: a name is one Split. With none, a new one: its name, and
    // its Categories in order, each the lifter's Category of that name,
    // whatever its capitals, or a new one with the built-in Category's muscle
    // groups. Built-in Categories bring no Exercises, so each starts as the
    // lifter's Category of that name would: from its latest Workout, the
    // Exercises the lifter set, or empty (see StartsWith). Picking it is
    // choosing to follow it, so it's the active one, in place of any other.
    async createSplitFromBuiltIn(builtInSplitId: string): Promise<{ id: string }> {
      // Together, so a failure leaves no Split or Categories behind, and a
      // double tap finds the Split the first one made.
      return db.transaction(tx => {
        const builtIn = requireBuiltInSplit(tx, builtInSplitId);
        const theirs = findSplitCalled(tx, builtIn.name);
        // Already the active one, it's left as it is.
        if (theirs?.isActive) return { id: theirs.id };
        switchOffActive(tx);
        if (theirs) {
          tx.update(splits).set({ isActive: true }).where(eq(splits.id, theirs.id)).run();
          return { id: theirs.id };
        }
        const split = tx
          .insert(splits)
          .values({ name: builtIn.name, isActive: true })
          .returning({ id: splits.id })
          .get();
        // Each as the preview showed it (see BuiltInCategory).
        builtIn.categories.forEach((category, position) => {
          const categoryId = category.theirs ?? categories.create(tx, category).id;
          tx.insert(splitEntries).values({ splitId: split.id, categoryId, position }).run();
        });
        return split;
      });
    },

    // Appends the Category after the ones already in the Split: one there
    // already, or a new one, so a Split can be laid out before any of it is
    // trained. A new one's name can't be one in use. Enforces canAddToSplit's
    // rule against the saved Split.
    async addCategoryToSplit(
      splitId: string,
      choice: { id: string } | NewCategory,
    ): Promise<{ id: string }> {
      // Checked and inserted together, so a double tap adds it once.
      return db.transaction(tx => {
        const split = tx
          .select({ id: splits.id })
          .from(splits)
          .where(stillThere(splits, splitId))
          .get();
        if (!split) throw new Error('No such Split');
        const category =
          'id' in choice
            ? categories.requireCategory(tx, choice.id)
            : categories.create(tx, choice);
        const categoryId = category.id;
        const already = tx
          .select({ id: splitEntries.id })
          .from(splitEntries)
          .where(
            and(
              eq(splitEntries.splitId, splitId),
              eq(splitEntries.categoryId, categoryId),
              notDeleted(splitEntries),
            ),
          )
          .get();
        if (already) throw new Error(`${category.name} is already in that Split`);
        const position = positionAfterLast(
          tx,
          splitEntries,
          splitEntries.position,
          eq(splitEntries.splitId, splitId),
        );
        return tx
          .insert(splitEntries)
          .values({ splitId, categoryId, position })
          .returning({ id: splitEntries.id })
          .get();
      });
    },

    // Refused, like a new Split's name, when another Split has the name.
    async renameSplit(id: string, name: string): Promise<void> {
      const wanted = requireSplitName(name);
      // Checked and renamed together, so there's never two of one name.
      db.transaction(tx => {
        refuseTaken(tx, wanted, id);
        const renamed = tx
          .update(splits)
          .set({ name: wanted })
          .where(stillThere(splits, id))
          .returning({ id: splits.id })
          .all();
        if (renamed.length === 0) throw new Error('No such Split');
      });
    },

    // Soft delete: the others keep their positions, so their order holds.
    async removeCategoryFromSplit(splitEntryId: string): Promise<void> {
      const removed = softDelete(
        db,
        splitEntries,
        eq(splitEntries.id, splitEntryId),
        now(),
      );
      if (removed.length === 0) throw new Error('No such Category in a Split');
    },

    // Puts the Category at `toIndex` among the Split's Categories, counting
    // from 0, and shifts the ones in between along by one.
    async moveCategoryInSplit(splitEntryId: string, toIndex: number): Promise<void> {
      db.transaction(tx => {
        const result = moveInList(
          tx,
          splitEntries,
          splitEntries.splitId,
          splitEntryId,
          toIndex,
        );
        if (result === 'no such row') throw new Error('No such Category in a Split');
        if (result === 'no such place') throw new Error('No such place in the Split');
      });
    },

    // Writes the Split as it was edited (see SplitChanges): all of it, or,
    // refused, none of it. The rules are those of the commands that change
    // one part: a name no other Split has, each Category once, and only one
    // Split active. A Category kept keeps its entry; one left out is removed.
    async saveSplit(id: string, changes: SplitChanges): Promise<void> {
      const name = requireSplitName(changes.name);
      db.transaction(tx => {
        const split = tx
          .select({ isActive: splits.isActive })
          .from(splits)
          .where(stillThere(splits, id))
          .get();
        if (!split) throw new Error('No such Split');
        refuseTaken(tx, name, id);
        const { requireCategory, create } = categories;
        const wanted = changes.categories.map(choice =>
          'id' in choice ? requireCategory(tx, choice.id) : create(tx, choice),
        );
        const ids = wanted.map(category => category.id);
        const twice = wanted.find((category, index) => ids.indexOf(category.id) !== index);
        if (twice) throw new Error(`${twice.name} is in the Split twice`);

        const inSplit = and(eq(splitEntries.splitId, id), notDeleted(splitEntries));
        softDelete(tx, splitEntries, and(inSplit, notInArray(splitEntries.categoryId, ids)), now());
        const kept = new Map(
          tx
            .select({
              id: splitEntries.id,
              categoryId: splitEntries.categoryId,
              position: splitEntries.position,
            })
            .from(splitEntries)
            .where(inSplit)
            .all()
            .map(entry => [entry.categoryId, entry]),
        );
        ids.forEach((categoryId, position) => {
          const entry = kept.get(categoryId);
          if (!entry) {
            tx.insert(splitEntries).values({ splitId: id, categoryId, position }).run();
          } else if (entry.position !== position) {
            tx.update(splitEntries).set({ position }).where(eq(splitEntries.id, entry.id)).run();
          }
        });

        // Only one is active, so switching this one on switches any other off.
        if (changes.isActive && !split.isActive) switchOffActive(tx);
        tx.update(splits)
          .set({ name, isActive: changes.isActive })
          .where(eq(splits.id, id))
          .run();
      });
    },

    // Soft-deletes the Split with its entries, together.
    async deleteSplit(id: string): Promise<void> {
      db.transaction(tx => {
        const deleted = softDelete(tx, splits, eq(splits.id, id), now(), { isActive: false });
        if (deleted.length === 0) throw new Error('No such Split');
      });
    },

    // Makes the Split the active one, the one next up comes from, in place
    // of any other. Null leaves none active.
    async setActiveSplit(id: string | null): Promise<void> {
      // Together, so there's never more than one, or none after a failure.
      db.transaction(tx => {
        switchOffActive(tx);
        if (id === null) return;
        const activated = tx
          .update(splits)
          .set({ isActive: true })
          .where(stillThere(splits, id))
          .returning({ id: splits.id })
          .all();
        if (activated.length === 0) throw new Error('No such Split');
      });
    },

    // Every Split, by name.
    getSplits(): Promise<Split[]> {
      return findSplits(undefined);
    },

    // The Split, its Categories in order. Undefined once it's deleted.
    async getSplit(id: string): Promise<Split | undefined> {
      const [split] = await findSplits(eq(splits.id, id));
      return split;
    },

    // The Split next up comes from, its Categories in order. Null with none
    // switched on. Unlike getNextUp, it's there when the Split is empty.
    async getActiveSplit(): Promise<Split | null> {
      const [active] = await findSplits(activeSplit());
      return active ?? null;
    },

    // The Category to do next from the active Split, with what starting it
    // takes (see findNextUp).
    getNextUp(): Promise<NextUp | null> {
      return findNextUp();
    },
  };

  return { commands };
}
