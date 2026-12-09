import { createTestDatabase } from './test-database';
import {
  createCategoryCalled,
  doCategoryWorkout,
  findBuiltInSplit,
  names,
  startWorkoutWithEach,
  weightsAndReps,
} from './test-helpers';
import { createTracker, type NewWorkout, type Tracker } from './tracker';

// A tracker with Push / Pull / Legs picked from the built-in Splits.
async function withPushPullLegs(tracker: Tracker = createTracker(createTestDatabase())) {
  const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');
  const split = await tracker.createSplitFromBuiltIn(pushPullLegs.id);
  return { tracker, split };
}

// Starts what's next up, adds these Exercises to it, logs a Set of the first
// and finishes it.
async function doNextUp(tracker: Tracker, exerciseNames = ['Bench Press']) {
  const start = (await tracker.getNextUp())?.start;
  const { workout, entries } = await startWorkoutWithEach(tracker, exerciseNames, start);
  await tracker.logSet(entries[0].id, { weight: 80, reps: 6 }, 'kg');
  await tracker.finishWorkout(workout.id);
  return workout;
}

// The Exercises a Workout started this way begins with, by name.
async function startedIn(tracker: Tracker, start: NewWorkout | undefined) {
  const started = await tracker.startWorkout(start);
  const entries = (await tracker.getWorkout(started.id))?.entries ?? [];
  return names(entries.map(({ exercise }) => exercise));
}

describe('A Category from a built-in Split', () => {
  it('brings no Exercises: Next up for one not done yet starts an empty Workout in it', async () => {
    const { tracker } = await withPushPullLegs();

    const nextUp = await tracker.getNextUp();

    expect(nextUp).toMatchObject({ name: 'Push', startsWith: { from: 'nothing', exercises: [] } });
    const started = await tracker.startWorkout(nextUp?.start);
    const workout = await tracker.getWorkout(started.id);
    expect(workout?.categoryName).toBe('Push');
    expect(workout?.entries).toEqual([]);
  });

  it('repeats its first Workout once that is finished, with the Exercises the lifter added to it', async () => {
    const { tracker } = await withPushPullLegs();
    const first = await doNextUp(tracker, ['Bench Press', 'Dip']);
    await doNextUp(tracker);
    await doNextUp(tracker);

    const nextUp = await tracker.getNextUp();

    expect(nextUp).toMatchObject({
      name: 'Push',
      startsWith: { from: 'latest workout', workout: { id: first.id } },
      start: { repeatOf: first.id },
    });
    const repeat = await tracker.startWorkout(nextUp?.start);
    const [bench, dip] = (await tracker.getWorkout(repeat.id))?.entries ?? [];
    expect(names([bench.exercise, dip.exercise])).toEqual(['Bench Press', 'Dip']);
    expect(weightsAndReps(bench.plannedSets)).toEqual([[80, 6]]);
  });

  it('starts empty again after its only Workout is discarded, or finished then deleted', async () => {
    const { tracker } = await withPushPullLegs();
    const discarded = await tracker.startWorkout((await tracker.getNextUp())?.start);
    await tracker.discardWorkout(discarded.id);
    expect((await tracker.getNextUp())?.startsWith).toEqual({ from: 'nothing', exercises: [] });
    const finished = await doNextUp(tracker);
    await tracker.deleteWorkout(finished.id);

    const nextUp = await tracker.getNextUp();

    expect(nextUp).toMatchObject({ name: 'Push', startsWith: { from: 'nothing', exercises: [] } });
    expect(await startedIn(tracker, nextUp?.start)).toEqual([]);
  });

  it('repeats its latest Workout when the Category was done before the Split was picked', async () => {
    const tracker = createTracker(createTestDatabase());
    const pull = await createCategoryCalled(tracker, 'Pull');
    const { workout: latestPull } = await doCategoryWorkout(tracker, pull.id);
    const push = await createCategoryCalled(tracker, 'Push');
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
});
