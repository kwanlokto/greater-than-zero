// Categories: the kinds of Workout the lifter names, such as Push. A Workout
// is in one or none, a repeat stays in the one its source was in, and
// Splits put them in order. Each trains muscle groups, which Choose exercise
// starts narrowed to.

import { and, eq, inArray, notInArray, sql, type SQL } from 'drizzle-orm';

import { notDeleted, softDelete, stillThere } from './records';
import {
  categories,
  categoryMuscleGroups,
  exerciseEntries,
  muscleGroups,
  type MuscleGroup,
  workouts,
} from './schema';
import type { TrackerDatabase } from './tracker';
import type { Workout } from './workouts';

export type Category = {
  id: string;
  name: string;
  // At least one, in the library's order.
  muscleGroups: MuscleGroup[];
};

// A new Category: its name and the muscle groups it trains.
export type NewCategory = { name: string; muscleGroups: MuscleGroup[] };

// What Choose exercise is choosing for: a Workout, in progress or finished;
// an Exercise entry, to swap another Exercise in; or a Category, to set the
// Exercises its next Workout starts with.
export type ChoosingFor = { workoutId: string } | { exerciseEntryId: string };

// The Category to put a Workout in: one there already, a new one, or null
// for none. A new one's name can't be one in use, whatever its capitals:
// naming one there already is choosing it (see getCategoryCalled).
export type CategoryChoice = { id: string } | NewCategory | null;

// Whether the lifter can choose the Workout's Category, which names it: one
// in none can always be put in one. One in progress that started in none can
// then be moved, or taken out again, until it's finished. One that started in
// its Category stays in it, as every finished one does. setWorkoutCategory
// enforces it; screens use it to decide whether its title opens the choice.
export function canChangeCategory(
  workout: Pick<Workout, 'categoryId' | 'startedInCategory' | 'finishedAt'>,
): boolean {
  if (workout.categoryId === null) return true;
  return workout.finishedAt === null && !workout.startedInCategory;
}

const categoryColumns = { id: categories.id, name: categories.name };

function requireCategoryName(typed: string): string {
  const name = typed.trim();
  if (!name) throw new Error('A Category needs a name');
  return name;
}

// Muscle groups in the order the library lists them, each once.
export function inLibraryOrder(groups: readonly MuscleGroup[]): MuscleGroup[] {
  return muscleGroups.filter(group => groups.includes(group));
}

function requireMuscleGroups(groups: readonly MuscleGroup[]): MuscleGroup[] {
  const wanted = inLibraryOrder(groups);
  if (wanted.length === 0) throw new Error('A Category needs at least one muscle group');
  return wanted;
}

// The Categories with their muscle groups. Synchronous, so it can run inside
// a transaction.
function withMuscleGroups(
  q: TrackerDatabase,
  found: Omit<Category, 'muscleGroups'>[],
): Category[] {
  if (found.length === 0) return [];
  const rows = q
    .select({
      categoryId: categoryMuscleGroups.categoryId,
      muscleGroup: categoryMuscleGroups.muscleGroup,
    })
    .from(categoryMuscleGroups)
    .where(
      and(
        inArray(
          categoryMuscleGroups.categoryId,
          found.map(({ id }) => id),
        ),
        notDeleted(categoryMuscleGroups),
      ),
    )
    .all();
  return found.map(category => ({
    ...category,
    muscleGroups: inLibraryOrder(
      rows.filter(row => row.categoryId === category.id).map(row => row.muscleGroup),
    ),
  }));
}

// The Category with this name, whatever its capitals: "push" is "Push".
function called(name: string) {
  return and(sql`${categories.name} = ${name} COLLATE NOCASE`, notDeleted(categories));
}

export type Categories = ReturnType<typeof createCategories>;

export function createCategories({ db, now }: { db: TrackerDatabase; now: () => Date }) {
  // Synchronous, like those below, so they can run inside a transaction.
  // Undefined once it's deleted.
  function findCategory(tx: TrackerDatabase, id: string): Category | undefined {
    return findWhere(tx, stillThere(categories, id));
  }

  function findWhere(tx: TrackerDatabase, where: SQL | undefined): Category | undefined {
    const found = tx.select(categoryColumns).from(categories).where(where).get();
    return found && withMuscleGroups(tx, [found])[0];
  }

  function requireCategory(tx: TrackerDatabase, id: string): Category {
    const category = findCategory(tx, id);
    if (!category) throw new Error('No such Category');
    return category;
  }

  function addMuscleGroups(tx: TrackerDatabase, categoryId: string, groups: MuscleGroup[]) {
    if (groups.length === 0) return;
    tx.insert(categoryMuscleGroups)
      .values(groups.map(muscleGroup => ({ categoryId, muscleGroup })))
      .run();
  }

  // A new Category, with at least one muscle group. Names are unique, so one
  // in use is refused.
  function create(
    tx: TrackerDatabase,
    { name: typed, muscleGroups: groups }: NewCategory,
  ): Category {
    const name = requireCategoryName(typed);
    const wanted = requireMuscleGroups(groups);
    const taken = findCalled(tx, name);
    if (taken) throw new Error(`There's already a Category called ${taken.name}`);
    const made = tx.insert(categories).values({ name }).returning(categoryColumns).get();
    addMuscleGroups(tx, made.id, wanted);
    return { ...made, muscleGroups: wanted };
  }

  // The Category called `name`, whatever its capitals, if there is one.
  function findCalled(tx: TrackerDatabase, name: string): Category | undefined {
    return findWhere(tx, called(name.trim()));
  }

  const commands = {
    // Every Category, by name.
    async getCategories(): Promise<Category[]> {
      const found = await db
        .select(categoryColumns)
        .from(categories)
        .where(notDeleted(categories))
        .orderBy(sql`${categories.name} COLLATE NOCASE`);
      return withMuscleGroups(db, found);
    },

    // The Category with its muscle groups; undefined when it isn't there.
    async getCategory(id: string): Promise<Category | undefined> {
      return findCategory(db, id);
    },

    // The Category with the name typed, whatever its capitals, if there is
    // one: naming it takes it rather than making another.
    async getCategoryCalled(name: string): Promise<Category | undefined> {
      return findCalled(db, name);
    },

    // The Category whose muscle groups Choose exercise starts narrowed to:
    // the one it's choosing for, or the one its Workout is in. Null for a
    // Workout in no Category, or for one that isn't there.
    async getNarrowingCategory(choosingFor: ChoosingFor): Promise<Category | null> {
      let categoryId: string | null | undefined;
      if ('workoutId' in choosingFor) {
        categoryId = db
          .select({ categoryId: workouts.categoryId })
          .from(workouts)
          .where(stillThere(workouts, choosingFor.workoutId))
          .get()?.categoryId;
      } else {
        categoryId = db
          .select({ categoryId: workouts.categoryId })
          .from(exerciseEntries)
          .innerJoin(workouts, eq(workouts.id, exerciseEntries.workoutId))
          .where(stillThere(exerciseEntries, choosingFor.exerciseEntryId))
          .get()?.categoryId;
      }
      return categoryId ? (findCategory(db, categoryId) ?? null) : null;
    },

    // A Category with no Workouts in it yet.
    async createCategory(name: string, groups: MuscleGroup[]): Promise<Category> {
      return db.transaction(tx => create(tx, { name, muscleGroups: groups }));
    },

    // Changes the muscle groups the Category trains: those left out are taken
    // off, and new ones added. It keeps at least one.
    async setCategoryMuscleGroups(id: string, groups: MuscleGroup[]): Promise<void> {
      const wanted = requireMuscleGroups(groups);
      db.transaction(tx => {
        const category = requireCategory(tx, id);
        softDelete(
          tx,
          categoryMuscleGroups,
          and(
            eq(categoryMuscleGroups.categoryId, id),
            notInArray(categoryMuscleGroups.muscleGroup, wanted),
          ),
          now(),
        );
        addMuscleGroups(
          tx,
          id,
          wanted.filter(group => !category.muscleGroups.includes(group)),
        );
      });
    },

    // Puts a Workout in a Category, or in none, while its Category can change
    // (see canChangeCategory).
    async setWorkoutCategory(workoutId: string, choice: CategoryChoice): Promise<void> {
      // Found or made together with the change, so a failure leaves no
      // Category behind.
      db.transaction(tx => {
        const workout = tx
          .select({
            categoryId: workouts.categoryId,
            startedInCategory: workouts.startedInCategory,
            finishedAt: workouts.finishedAt,
          })
          .from(workouts)
          .where(stillThere(workouts, workoutId))
          .get();
        if (!workout) throw new Error('No such Workout');
        if (!canChangeCategory(workout)) {
          throw new Error(
            workout.finishedAt === null
              ? 'This Workout started in its Category, so it stays in it'
              : 'A finished Workout keeps its Category',
          );
        }
        let categoryId: string | null = null;
        if (choice !== null) {
          const category = 'id' in choice ? requireCategory(tx, choice.id) : create(tx, choice);
          categoryId = category.id;
        }
        tx.update(workouts).set({ categoryId }).where(eq(workouts.id, workoutId)).run();
      });
    },
  };

  return { commands, findCategory, requireCategory, findCalled, create };
}
