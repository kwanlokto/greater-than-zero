// The built-in Splits: the Splits Notch comes with, which the lifter picks
// from to make a Split of their own. Each of their Categories comes with
// starting Exercises. Migrations write them; the core only reads them.

import { and, asc, eq } from 'drizzle-orm';

import type { Categories } from './categories';
import { exerciseQueryColumns, type Exercise } from './exercises';
import { notDeleted } from './records';
import { builtInSplitEntries, builtInSplits, startingExercises } from './schema';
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
  categories: (BuiltInCategory & {
    // What its first Workout starts with, in that Workout's order.
    startingExercises: Exercise[];
    // The lifter has finished a Workout in a Category of theirs with this
    // name, so using the Split would repeat their latest instead.
    alreadyDone: boolean;
  })[];
};

type BuiltInSplitDependencies = {
  db: TrackerDatabase;
  history: Pick<SessionHistory, 'latestFinishedIn'>;
  categories: Pick<Categories, 'findCalled'>;
};

export function createBuiltInSplits({ db, history, categories }: BuiltInSplitDependencies) {
  // Whether the lifter has finished a Workout in their Category of this name.
  async function doneAlready(name: string): Promise<boolean> {
    const category = categories.findCalled(db, name);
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
              alreadyDone: await doneAlready(category.name),
            };
          }),
        ),
      };
    },
  };

  return { commands };
}
