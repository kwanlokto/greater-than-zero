import { createTestDatabase } from './test-database';
import {
  clockAt,
  doCategoryWorkout,
  doWorkout,
  findExerciseByName,
  names,
  weightsAndReps,
} from './test-helpers';
import { createTracker, type NewWorkout, type Tracker } from './tracker';

const pushStartingExercises = [
  'Bench Press',
  'Overhead Press',
  'Incline Dumbbell Press',
  'Lateral Raise',
  'Triceps Pushdown',
];

// A tracker with Push / Pull / Legs picked from the built-in Splits.
async function withPushPullLegs(tracker: Tracker = createTracker(createTestDatabase())) {
  const [pushPullLegs] = await tracker.getBuiltInSplitsToPick();
  const split = await tracker.createSplitFromBuiltIn(pushPullLegs.id);
  return { tracker, split };
}

// Starts what's next up, logs a Set of its first Exercise and finishes it.
async function doNextUp(tracker: Tracker) {
  const started = await tracker.startWorkout((await tracker.getNextUp())?.start);
  const workout = await tracker.getWorkout(started.id);
  await tracker.logSet(workout!.entries[0].id, { weight: 60, reps: 8 }, 'kg');
  await tracker.finishWorkout(started.id);
  return started;
}

// The Exercises a Workout started this way begins with, by name.
async function startedIn(tracker: Tracker, start: NewWorkout | undefined) {
  const started = await tracker.startWorkout(start);
  const entries = (await tracker.getWorkout(started.id))?.entries ?? [];
  return names(entries.map(({ exercise }) => exercise));
}

describe('Starting Exercises', () => {
  it("start the Workout next up for a built-in Category that isn't done yet, the first current", async () => {
    const { tracker } = await withPushPullLegs();

    const nextUp = await tracker.getNextUp();
    const started = await tracker.startWorkout(nextUp?.start);

    const workout = await tracker.getWorkout(started.id);
    expect(workout?.categoryName).toBe('Push');
    expect(workout?.entries.map(({ exercise, state }) => [exercise.name, state])).toEqual(
      pushStartingExercises.map((name, index) => [name, index === 0 ? 'current' : 'to do']),
    );
    expect(workout?.entries.every(({ plannedSets }) => plannedSets.length === 0)).toBe(true);
  });

  it("show on Next up for a Category that isn't done yet", async () => {
    const { tracker } = await withPushPullLegs();

    const nextUp = await tracker.getNextUp();

    expect(nextUp).toMatchObject({ name: 'Push', startsWith: { from: 'built-in split' } });
    expect(names(nextUp?.startsWith.exercises ?? [])).toEqual(pushStartingExercises);
  });

  it('come with the Sets last done planned for an Exercise done before, and none for one never done', async () => {
    const tracker = createTracker(createTestDatabase());
    await doWorkout(tracker, 'Bench Press', [
      { weight: 40, reps: 10, isWarmUp: true },
      { weight: 80, reps: 6 },
    ]);
    await withPushPullLegs(tracker);

    const started = await tracker.startWorkout((await tracker.getNextUp())?.start);

    const [bench, overheadPress] = (await tracker.getWorkout(started.id))?.entries ?? [];
    expect(bench.plannedSets.map(({ weight, reps, isWarmUp }) => [weight, reps, isWarmUp])).toEqual(
      [
        [40, 10, true],
        [80, 6, false],
      ],
    );
    expect(overheadPress.plannedSets).toEqual([]);
  });

  it('give way to repeating once the first Workout is finished, with what was changed in it', async () => {
    const { tracker } = await withPushPullLegs();
    const first = await tracker.startWorkout((await tracker.getNextUp())?.start);
    const entries = (await tracker.getWorkout(first.id))?.entries ?? [];
    const shoulderPress = await findExerciseByName(tracker, 'Dumbbell Shoulder Press');
    await tracker.swapExercise(entries[1].id, shoulderPress.id);
    await tracker.removeExerciseFromWorkout(entries[4].id);
    await tracker.logSet(entries[0].id, { weight: 80, reps: 6 }, 'kg');
    await tracker.finishWorkout(first.id);
    await doNextUp(tracker);
    await doNextUp(tracker);

    const nextUp = await tracker.getNextUp();

    expect(nextUp).toMatchObject({
      name: 'Push',
      startsWith: { from: 'latest workout', workout: { id: first.id } },
      start: { repeatOf: first.id },
    });
    const repeat = await tracker.startWorkout(nextUp?.start);
    const [bench, ...others] = (await tracker.getWorkout(repeat.id))?.entries ?? [];
    expect(names([bench, ...others].map(({ exercise }) => exercise))).toEqual([
      'Bench Press',
      'Dumbbell Shoulder Press',
      'Incline Dumbbell Press',
      'Lateral Raise',
    ]);
    expect(weightsAndReps(bench.plannedSets)).toEqual([[80, 6]]);
  });

  it('start the Category again after its only Workout is discarded, or finished then deleted', async () => {
    const { tracker } = await withPushPullLegs();
    const discarded = await tracker.startWorkout((await tracker.getNextUp())?.start);
    await tracker.discardWorkout(discarded.id);
    expect(names((await tracker.getNextUp())?.startsWith.exercises ?? [])).toEqual(
      pushStartingExercises,
    );
    const finished = await doNextUp(tracker);
    await tracker.deleteWorkout(finished.id);

    const nextUp = await tracker.getNextUp();

    expect(nextUp).toMatchObject({ name: 'Push', startsWith: { from: 'built-in split' } });
    expect(await startedIn(tracker, nextUp?.start)).toEqual(pushStartingExercises);
  });

  it("aren't used for a Category done before the Split was picked: it repeats its latest", async () => {
    const tracker = createTracker(createTestDatabase());
    const pull = await tracker.createCategory('Pull');
    const { workout: latestPull } = await doCategoryWorkout(tracker, pull.id);
    const push = await tracker.createCategory('Push');
    await doCategoryWorkout(tracker, push.id);
    await withPushPullLegs(tracker);

    const nextUp = await tracker.getNextUp();

    expect(nextUp).toMatchObject({
      name: 'Pull',
      startsWith: { from: 'latest workout', workout: { id: latestPull.id } },
      start: { repeatOf: latestPull.id },
    });
    expect(await startedIn(tracker, nextUp?.start)).toEqual(['Bench Press']);
  });

  it('stay with a Category when it is renamed', async () => {
    const { tracker } = await withPushPullLegs();
    const push = (await tracker.getCategories()).find(({ name }) => name === 'Push');
    await tracker.renameCategory(push!.id, 'Chest day');

    const nextUp = await tracker.getNextUp();

    expect(nextUp?.name).toBe('Chest day');
    expect(await startedIn(tracker, nextUp?.start)).toEqual(pushStartingExercises);
  });

  it("aren't added by putting a Workout in the Category, nor to one backfilled onto an earlier day", async () => {
    const clock = clockAt('2026-12-07T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    await withPushPullLegs(tracker);
    const push = (await tracker.getCategories()).find(({ name }) => name === 'Push');
    const empty = await tracker.startWorkout();

    await tracker.setWorkoutCategory(empty.id, { id: push!.id });

    expect((await tracker.getWorkout(empty.id))?.entries).toEqual([]);
    await tracker.discardWorkout(empty.id);
    expect(await startedIn(tracker, { localDate: '2026-12-05', categoryId: push!.id })).toEqual(
      [],
    );
  });
});
