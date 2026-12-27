import { eq } from 'drizzle-orm';
import { categories, splitEntries, splits, workouts } from './schema';
import type {
  FoodItemValues,
  NewWorkout,
  SetValues,
  Tracker,
  TrackerDatabase,
  WeightUnit,
} from './tracker';

export function names(items: { name: string }[]) {
  return items.map(item => item.name);
}

// The Categories of the built-in Splits, which every phone has (#89).
export const builtInSplitCategoryNames = [
  'Arms',
  'Back',
  'Chest',
  'Chest & Back',
  'Full Body',
  'Legs',
  'Lower',
  'Pull',
  'Push',
  'Shoulders',
  'Shoulders & Arms',
  'Upper',
];

// The Categories the lifter made, leaving out those every phone has.
export function withoutBuiltIn<T extends { name: string }>(categories: T[]) {
  return categories.filter(({ name }) => !builtInSplitCategoryNames.includes(name));
}

// What starting the Category brings, as Next up's Start does: the new
// Workout's Exercises by name, in order, the Workout then discarded.
export async function namesStartingWith(tracker: Tracker, categoryId: string) {
  const { id } = await tracker.startCategory(categoryId);
  const started = (await tracker.getWorkout(id))?.entries.map(({ exercise }) => exercise.name);
  await tracker.discardWorkout(id);
  return started ?? [];
}

export async function findExerciseByName(tracker: Tracker, name: string) {
  const found = await tracker.searchExercises({ query: name });
  const exercise = found.find(candidate => candidate.name === name);
  if (!exercise) throw new Error(`No Exercise named ${name}`);
  return exercise;
}

// Starts a Workout with these Exercises, in order, nothing logged and the
// first current. They're added last first: an Exercise added while the
// current one has no working Set goes before it.
export async function startWorkoutWithEach(
  tracker: Tracker,
  exerciseNames: string[],
  start?: TestStart,
) {
  const workout = await startTestWorkout(tracker, start);
  return { workout, entries: await addEach(tracker, workout.id, exerciseNames) };
}

// Adds these Exercises to a Workout with none current, in order, the first
// current. They're added last first: an Exercise added while the current one
// has no working Set goes before it.
export async function addEach(tracker: Tracker, workoutId: string, exerciseNames: string[]) {
  const entries = [];
  for (const name of [...exerciseNames].reverse()) {
    const exercise = await findExerciseByName(tracker, name);
    entries.unshift(await tracker.addExerciseToWorkout(workoutId, exercise.id));
  }
  return entries;
}

// Starts a Workout with one Exercise in it.
export async function startWorkoutWith(tracker: Tracker, exerciseName: string, start?: TestStart) {
  const { workout, entries } = await startWorkoutWithEach(tracker, [exerciseName], start);
  return { workout, entry: entries[0] };
}

// Logs a drop set of the entry's last Set, as pressing Drop set and then
// logging the Next set do.
export async function logDrop(tracker: Tracker, entryId: string, set: SetValues) {
  await tracker.startDropSet(entryId);
  await tracker.logSet(entryId, set, 'kg');
}

// A Workout's Exercises, in order.
export async function entriesOf(tracker: Tracker, workoutId: string) {
  return (await tracker.getWorkout(workoutId))?.entries ?? [];
}

// An Exercise in a Workout as its reads hand it back, with Last time and the
// "ready to go heavier" hint.
export async function entryToLog(tracker: Tracker, workoutId: string, entryId: string) {
  const entry = (await entriesOf(tracker, workoutId)).find(({ id }) => id === entryId);
  if (!entry) throw new Error('No such Exercise in the Workout');
  return entry;
}

// The Sets of a Workout's first Exercise.
export async function setsOf(tracker: Tracker, workoutId: string) {
  const [entry] = await entriesOf(tracker, workoutId);
  return entry.sets;
}

// A clock the test moves by hand.
export function clockAt(time: string) {
  let current = new Date(time);
  return {
    now: () => current,
    setTime(next: string) {
      current = new Date(next);
    },
  };
}

// Starts, logs and finishes a Workout with one Exercise, its Sets in
// `weightUnit`.
export async function doWorkout(
  tracker: Tracker,
  exerciseName: string,
  loggedSets: SetValues[],
  weightUnit: WeightUnit = 'kg',
) {
  const { workout, entry } = await startWorkoutWith(tracker, exerciseName);
  for (const set of loggedSets) await tracker.logSet(entry.id, set, weightUnit);
  await tracker.finishWorkout(workout.id);
  return workout;
}

// A finished Workout in which its one Exercise was only warmed up, by this
// Set. Finishing doesn't make one, as it leaves out an Exercise with no working
// Set, but an older app's did, and correcting one in History still does.
export async function doWarmUpOnly(
  tracker: Tracker,
  exerciseName: string,
  set: Omit<SetValues, 'isWarmUp'>,
) {
  const workout = await doWorkout(tracker, exerciseName, [set]);
  const [logged] = await setsOf(tracker, workout.id);
  await tracker.editSet(logged.id, { ...set, isWarmUp: true });
  return workout;
}

// Starts a Workout, then adds each Exercise in turn and logs a Set of it, as
// a lifter doing a new kind of Workout does, and finishes it. Its Exercises
// end up in this order.
export async function doWorkoutWithEach(
  tracker: Tracker,
  exerciseNames: string[],
  set: SetValues = { weight: 20, reps: 10 },
) {
  const workout = await tracker.startWorkout();
  for (const name of exerciseNames) {
    const exercise = await findExerciseByName(tracker, name);
    const entry = await tracker.addExerciseToWorkout(workout.id, exercise.id);
    await tracker.logSet(entry.id, set, 'kg');
  }
  await tracker.finishWorkout(workout.id);
  return workout;
}

// Logs a Set of each Exercise in the Workout, in turn, and finishes it, so
// finishing keeps them all.
export async function logEachAndFinish(
  tracker: Tracker,
  workoutId: string,
  set: SetValues = { weight: 60, reps: 8 },
) {
  const workout = await tracker.getWorkout(workoutId);
  const entries = workout?.entries ?? [];
  for (const [index, entry] of entries.entries()) {
    await tracker.logSet(entry.id, set, 'kg');
    if (index < entries.length - 1) await tracker.endExercise(entry.id);
  }
  await tracker.finishWorkout(workoutId);
}

export function weightsAndReps(loggedSets: { weight: number | null; reps: number }[]) {
  return loggedSets.map(set => [set.weight, set.reps]);
}

// The lifter's Category of this name, for a test its muscle groups don't
// matter to: made, unless it's one of the built-in Splits' Categories every
// phone has (#89).
export async function createCategoryCalled(tracker: Tracker, name: string) {
  const had = (await tracker.getCategories()).find(category => category.name === name);
  return had ?? tracker.createCategory(name, ['chest']);
}

// The built-in Split of this name, as New split lists it.
export async function findBuiltInSplit(tracker: Tracker, name: string) {
  const found = (await tracker.getBuiltInSplitsToPick()).find(split => split.name === name);
  if (!found) throw new Error(`No built-in Split called ${name}`);
  return found;
}

// A Split of new Categories with these names, in order.
export async function createSplitWith(tracker: Tracker, name: string, categoryNames: string[]) {
  const split = await tracker.createSplit(name);
  const categories = [];
  const entries = [];
  for (const categoryName of categoryNames) {
    const category = await createCategoryCalled(tracker, categoryName);
    categories.push(category);
    entries.push(await tracker.addCategoryToSplit(split.id, { id: category.id }));
  }
  return { split, categories, entries };
}

// Starts what's next up, as Today's Start does.
export async function startNextUp(tracker: Tracker) {
  const nextUp = await tracker.getNextUp();
  if (!nextUp) throw new Error('Nothing is next up');
  return tracker.startCategory(nextUp.id);
}

// How a test starts a Workout: as startWorkout does, then in the Category
// given, if any, as picking its Category on the Workout screen puts it there.
// startCategory starts a Category's Workout as the app does.
export type TestStart = NewWorkout & { categoryId?: string };

export async function startTestWorkout(tracker: Tracker, { categoryId, ...start }: TestStart = {}) {
  const workout = await tracker.startWorkout(start);
  if (categoryId !== undefined) await tracker.setWorkoutCategory(workout.id, { id: categoryId });
  return workout;
}

// Starts an empty Workout in the Category, logs a Set of Bench Press and
// finishes it.
export async function doCategoryWorkout(tracker: Tracker, categoryId: string, start?: NewWorkout) {
  const workout = await startTestWorkout(tracker, { ...start, categoryId });
  const bench = await findExerciseByName(tracker, 'Bench Press');
  const entry = await tracker.addExerciseToWorkout(workout.id, bench.id);
  await tracker.logSet(entry.id, { weight: 60, reps: 10 }, 'kg');
  await tracker.finishWorkout(workout.id);
  return { workout };
}

// A Food item whose 101 kcal are worked out from its macros (4/4/9).
export const yogurt: FoodItemValues = {
  name: 'Greek yogurt',
  quantity: 170,
  unit: 'g',
  calories: null,
  protein: 17,
  carbs: 6,
  fat: 1,
};

// A Food item with calories typed from its label: 600, though 4/4/9 comes to
// 565.
export const granola: FoodItemValues = {
  name: 'Granola',
  quantity: 1,
  unit: 'cup',
  calories: 600,
  protein: 12,
  carbs: 64,
  fat: 29,
};

// Categories can't be deleted any more, but a phone or Backup file from an
// older app may hold one that was: marked deleted along with its places in
// Splits, its Workouts left in no Category.
// A Split of the lifter's own with a built-in Split's name, as "Use this
// split" made before built-in Splits were switched on as they are (#89): no
// command makes one now. Not active.
export function createSplitAsOlderAppsDid(db: TrackerDatabase, name: string) {
  return db.insert(splits).values({ name }).returning({ id: splits.id }).get();
}

export function deleteCategoryAsOlderAppsDid(db: TrackerDatabase, id: string) {
  const deletedAt = new Date();
  db.transaction(tx => {
    tx.update(categories).set({ deletedAt }).where(eq(categories.id, id)).run();
    tx.update(splitEntries).set({ deletedAt }).where(eq(splitEntries.categoryId, id)).run();
    tx.update(workouts).set({ categoryId: null }).where(eq(workouts.categoryId, id)).run();
  });
}
