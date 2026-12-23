import { createTestDatabase } from './test-database';
import {
  createCategoryCalled,
  doCategoryWorkout,
  findBuiltInSplit,
  addEach,
  logEachAndFinish,
  names,
  startNextUp,
  weightsAndReps,
} from './test-helpers';
import { createTracker, type Tracker } from './tracker';

// A tracker with the built-in Push / Pull / Legs switched on.
async function withPushPullLegs(tracker: Tracker = createTracker(createTestDatabase())) {
  const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');
  await tracker.switchOnBuiltInSplit(pushPullLegs.id);
  return { tracker };
}

// Starts what's next up, adds these Exercises to it, logs a Set of the first
// and finishes it.
async function doNextUp(tracker: Tracker, exerciseNames = ['Bench Press']) {
  const workout = await startNextUp(tracker);
  await addEach(tracker, workout.id, exerciseNames);
  await logEachAndFinish(tracker, workout.id, { weight: 80, reps: 6 });
  return workout;
}

// The Exercises the Category's next Workout begins with, by name.
async function startedIn(tracker: Tracker, categoryId: string) {
  const started = await tracker.startCategory(categoryId);
  const entries = (await tracker.getWorkout(started.id))?.entries ?? [];
  return names(entries.map(({ exercise }) => exercise));
}

describe('A Category from a built-in Split', () => {
  it('brings no Exercises: Next up for one not done yet starts an empty Workout in it', async () => {
    const { tracker } = await withPushPullLegs();

    const nextUp = await tracker.getNextUp();

    expect(nextUp).toMatchObject({ name: 'Push', startsWith: { from: 'nothing', exercises: [] } });
    const started = await startNextUp(tracker);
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
    });
    const repeat = await startNextUp(tracker);
    const [bench, dip] = (await tracker.getWorkout(repeat.id))?.entries ?? [];
    expect(names([bench.exercise, dip.exercise])).toEqual(['Bench Press', 'Dip']);
    expect(weightsAndReps(bench.plannedSets)).toEqual([[80, 6]]);
  });

  it('starts empty again after its only Workout is discarded, or finished then deleted', async () => {
    const { tracker } = await withPushPullLegs();
    const discarded = await startNextUp(tracker);
    await tracker.discardWorkout(discarded.id);
    expect((await tracker.getNextUp())?.startsWith).toEqual({ from: 'nothing', exercises: [] });
    const finished = await doNextUp(tracker);
    await tracker.deleteWorkout(finished.id);

    const nextUp = await tracker.getNextUp();

    expect(nextUp).toMatchObject({ name: 'Push', startsWith: { from: 'nothing', exercises: [] } });
    expect(await startedIn(tracker, nextUp!.id)).toEqual([]);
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
    });
    expect(await startedIn(tracker, nextUp!.id)).toEqual(['Bench Press']);
  });
});

describe('Start new workout, on a Category\'s list', () => {
  it('starts an empty Workout in the Category, even one done before, which Next up then follows', async () => {
    const { tracker } = await withPushPullLegs();
    await doNextUp(tracker);
    const push = await createCategoryCalled(tracker, 'Push');
    expect((await tracker.getNextUp())?.name).toBe('Pull');

    const started = await tracker.startWorkout({ categoryId: push.id });

    const workout = await tracker.getWorkout(started.id);
    expect(workout?.categoryName).toBe('Push');
    expect(workout?.entries).toEqual([]);
    await addEach(tracker, started.id, ['Dip']);
    await logEachAndFinish(tracker, started.id, { weight: 20, reps: 8 });
    expect((await tracker.getNextUp())?.name).toBe('Pull');
    expect(await startedIn(tracker, push.id)).toEqual(['Dip']);
  });

  it('is refused for a Category that is gone, or with a Workout to repeat', async () => {
    const { tracker } = await withPushPullLegs();
    const done = await doNextUp(tracker);
    const push = (await tracker.getWorkout(done.id))?.categoryId ?? '';

    await expect(tracker.startWorkout({ categoryId: 'no-such' })).rejects.toThrow();
    await expect(tracker.startWorkout({ categoryId: push, repeatOf: done.id })).rejects.toThrow(
      'A Workout is repeated onto today, on its own',
    );
    expect(await tracker.getWorkoutInProgress()).toBeNull();
  });
});
