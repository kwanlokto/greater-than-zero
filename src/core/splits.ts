// Splits: Categories done in turn, and the one next up.

import { and, asc, eq, sql, type SQL } from 'drizzle-orm';

import { moveInList, notDeleted, positionAfterLast, softDelete, stillThere } from './records';
import type { BuiltInSplits } from './built-in-splits';
import type { Categories, Category } from './categories';
import type { Exercise } from './exercises';
import { splitEntries, splits } from './schema';
import type { SessionHistory } from './session-history';
import type { TrackerDatabase } from './tracker';
import type { WorkoutReads } from './workout-reads';
import type { NewWorkout, Workout } from './workouts';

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

// What starting a Category of a Split brings, as the Split's own screen
// lists it: the Exercises of its latest finished Workout, which starting it
// repeats, in that Workout's order; or, while none in it has been finished,
// its starting Exercises. Null when it starts empty.
export type StartsWith = {
  from: 'latest workout' | 'starting exercises';
  exercises: Exercise[];
} | null;

// A Split as its own screen shows it, each Category with what it starts with.
export type SplitToShow = Omit<Split, 'entries'> & {
  entries: (SplitEntry & { startsWith: StartsWith })[];
};

// The Category to do next from the active Split, with what starting it
// takes, so a screen starts it without working that out.
export type NextUp = Category & {
  // Its latest finished Workout, which starting it repeats. Null when none in
  // it has been finished.
  latest: Workout | null;
  // What starting it brings while none in it has been finished: its starting
  // Exercises, in order. None for a Category without them, and once one in
  // it has been finished, when starting it repeats its latest.
  startingExercises: Exercise[];
  // What to start it with (see startWorkout): a repeat of that Workout, or a
  // Workout in the Category, with its starting Exercises or empty.
  start: NewWorkout;
};

// A Category comes up once in a Split, so next up knows where it's at.
// addCategoryToSplit enforces it; screens use it to decide which Categories
// to offer.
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

function requireSplitName(typed: string): string {
  const name = typed.trim();
  if (!name) throw new Error('A Split needs a name');
  return name;
}

type SplitDependencies = {
  db: TrackerDatabase;
  now: () => Date;
  history: SessionHistory;
  categories: Pick<Categories, 'requireCategory' | 'findOrCreate' | 'findOrCreateFor'>;
  builtInSplits: Pick<
    BuiltInSplits,
    'requireBuiltInSplit' | 'startingExercisesOf' | 'startingExercisesNow'
  >;
  reads: Pick<WorkoutReads, 'findWorkout'>;
};

export type Splits = ReturnType<typeof createSplits>;

export function createSplits({
  db,
  now,
  history,
  categories,
  builtInSplits: { requireBuiltInSplit, startingExercisesOf, startingExercisesNow },
  reads: { findWorkout },
}: SplitDependencies) {
  // The Splits matching `where`, by name, each with its Categories in order.
  // Deleted Splits and removed Categories are left out.
  async function findSplits(where: SQL | undefined): Promise<Split[]> {
    return db.query.splits.findMany({
      where: and(where, notDeleted(splits)),
      orderBy: sql`${splits.name} COLLATE NOCASE`,
      columns: { id: true, name: true, isActive: true },
      with: {
        entries: {
          where: notDeleted(splitEntries),
          orderBy: asc(splitEntries.position),
          columns: { id: true },
          with: { category: { columns: { id: true, name: true } } },
        },
      },
    });
  }

  // What starting the Category brings, given the starting Exercises of the
  // Split's Categories (see StartsWith).
  async function startsWith(
    categoryId: string,
    starting: Map<string, Exercise[]>,
  ): Promise<StartsWith> {
    const latestId = await history.latestFinishedIn(categoryId);
    const latest = latestId === undefined ? undefined : await findWorkout(latestId);
    if (latest) {
      return { from: 'latest workout', exercises: latest.entries.map(({ exercise }) => exercise) };
    }
    const exercises = starting.get(categoryId);
    return exercises ? { from: 'starting exercises', exercises } : null;
  }

  // The Category to do next from the active Split: the one after the
  // Category, among those in it, that was done last, wrapping around. It's read
  // from History: every finished Workout in one of its Categories counts,
  // whenever it was done and whichever Split was active then. The first one
  // when none of them has been done. Null with no active Split, or an empty
  // one. Starting it repeats its latest finished Workout, or when there's
  // none starts one in it, with its starting Exercises or empty.
  async function findNextUp(): Promise<NextUp | null> {
    const [active] = await findSplits(activeSplit());
    if (!active || active.entries.length === 0) return null;
    const lastDone = await history.lastDoneAmong(active.entries.map(({ category }) => category.id));
    // -1 when none has been done, so the first one.
    const lastIndex = active.entries.findIndex(({ category }) => category.id === lastDone);
    const { category } = active.entries[(lastIndex + 1) % active.entries.length];
    const latestId = await history.latestFinishedIn(category.id);
    const latest = latestId === undefined ? null : ((await findWorkout(latestId)) ?? null);
    return {
      ...category,
      latest,
      startingExercises: await startingExercisesNow(category.id),
      start: latest ? { repeatOf: latest.id } : { categoryId: category.id },
    };
  }

  const commands = {
    // A Split made while none is active is the active one at once, so next
    // up shows without the lifter finding a switch.
    async createSplit(name: string): Promise<{ id: string }> {
      // Checked and inserted together, so there's never more than one active.
      return db.transaction(tx => {
        const active = tx.select({ id: splits.id }).from(splits).where(activeSplit()).get();
        return tx
          .insert(splits)
          .values({ name: requireSplitName(name), isActive: !active })
          .returning({ id: splits.id })
          .get();
      });
    },

    // A Split of the lifter's own from a built-in one: its name, and its
    // Categories in order, each the lifter's Category of that name, whatever
    // its capitals, or a new one, now with that built-in Category's starting
    // Exercises. Picking it is choosing to follow it, so it's the active one,
    // in place of any other.
    async createSplitFromBuiltIn(builtInSplitId: string): Promise<{ id: string }> {
      // Together, so a failure leaves no Split or Categories behind.
      return db.transaction(tx => {
        const builtIn = requireBuiltInSplit(tx, builtInSplitId);
        switchOffActive(tx);
        const split = tx
          .insert(splits)
          .values({ name: builtIn.name, isActive: true })
          .returning({ id: splits.id })
          .get();
        builtIn.categories.forEach((builtInCategory, position) => {
          const category = categories.findOrCreateFor(tx, builtInCategory);
          tx.insert(splitEntries)
            .values({ splitId: split.id, categoryId: category.id, position })
            .run();
        });
        return split;
      });
    },

    // Appends the Category after the ones already in the Split: one there
    // already, or one by its name, made if there's none called that yet, so a
    // Split can be laid out before any of it is trained. Enforces
    // canAddToSplit's rule against the saved Split.
    async addCategoryToSplit(
      splitId: string,
      choice: { id: string } | { name: string },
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
            : categories.findOrCreate(tx, choice.name);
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

    async renameSplit(id: string, name: string): Promise<void> {
      const renamed = await db
        .update(splits)
        .set({ name: requireSplitName(name) })
        .where(stillThere(splits, id))
        .returning({ id: splits.id });
      if (renamed.length === 0) throw new Error('No such Split');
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

    // The Split, each Category with what starting it brings (see StartsWith).
    // Undefined once it's deleted.
    async getSplit(id: string): Promise<SplitToShow | undefined> {
      const [split] = await findSplits(eq(splits.id, id));
      if (!split) return undefined;
      const starting = await startingExercisesOf(split.entries.map(({ category }) => category.id));
      const entries = [];
      for (const entry of split.entries) {
        entries.push({ ...entry, startsWith: await startsWith(entry.category.id, starting) });
      }
      return { ...split, entries };
    },

    // The Category to do next from the active Split, with what starting it
    // takes (see findNextUp).
    getNextUp(): Promise<NextUp | null> {
      return findNextUp();
    },
  };

  return { commands };
}
