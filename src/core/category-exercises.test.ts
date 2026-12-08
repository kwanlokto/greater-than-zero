import { createTestDatabase } from './test-database';
import {
  clockAt,
  createSplitWith,
  doCategoryWorkout,
  findExerciseByName,
  names,
  weightsAndReps,
} from './test-helpers';
import { createTracker, type NewWorkout, type Tracker } from './tracker';

// What the lifter set Push to start with, before each test.
const pushExercises = [
  'Bench Press',
  'Overhead Press',
  'Incline Dumbbell Press',
  'Lateral Raise',
  'Triceps Pushdown',
];

// A tracker on a clock, with Push / Pull / Legs picked from the built-in
// Splits and its Categories' IDs by name. Built-in Categories bring no
// Exercises, so an hour before the clock's time the lifter set them: Push's
// above, Pull's and Legs' a few, so each starts with something.
async function withPushPullLegs() {
  const clock = clockAt('2026-12-07T17:00:00-05:00');
  const tracker = createTracker(createTestDatabase(), clock);
  const [pushPullLegs] = await tracker.getBuiltInSplitsToPick();
  const split = await tracker.createSplitFromBuiltIn(pushPullLegs.id);
  const ids = new Map((await tracker.getCategories()).map(({ id, name }) => [name, id]));
  const set: [string, string[]][] = [
    ['Push', pushExercises],
    ['Pull', ['Deadlift', 'Pull-up']],
    ['Legs', ['Squat']],
  ];
  for (const [category, exerciseNames] of set) {
    for (const name of exerciseNames) {
      await tracker.addExerciseToCategory(ids.get(category)!, await idOf(tracker, name));
    }
  }
  clock.setTime('2026-12-07T18:00:00-05:00');
  return {
    tracker,
    clock,
    split,
    push: ids.get('Push')!,
    pull: ids.get('Pull')!,
    legs: ids.get('Legs')!,
  };
}

// Moves the clock on an hour, so what's done next comes after what came
// before.
function anHourLater(clock: ReturnType<typeof clockAt>) {
  clock.setTime(new Date(clock.now().getTime() + 60 * 60 * 1000).toISOString());
}

// Logs a Set of the Workout's first Exercise and finishes it.
async function logAndFinish(tracker: Tracker, workoutId: string) {
  const workout = await tracker.getWorkout(workoutId);
  await tracker.logSet(workout!.entries[0].id, { weight: 60, reps: 8 }, 'kg');
  await tracker.finishWorkout(workoutId);
}

// Starts what's next up, logs a Set of its first Exercise and finishes it.
async function doNextUp(tracker: Tracker, set = { weight: 60, reps: 8 }) {
  const started = await tracker.startWorkout((await tracker.getNextUp())?.start);
  const workout = await tracker.getWorkout(started.id);
  await tracker.logSet(workout!.entries[0].id, set, 'kg');
  await tracker.finishWorkout(started.id);
  return started;
}

// What the Category starts with, as its own Exercises (S43) show it.
async function startsWithOf(tracker: Tracker, categoryId: string) {
  const startsWith = (await tracker.getCategoryExercises(categoryId))?.startsWith;
  return startsWith && { from: startsWith.from, names: names(startsWith.exercises) };
}

// The Exercises a Workout started this way begins with, by name.
async function startedIn(tracker: Tracker, start: NewWorkout | undefined) {
  const started = await tracker.startWorkout(start);
  const entries = (await tracker.getWorkout(started.id))?.entries ?? [];
  return names(entries.map(({ exercise }) => exercise));
}

async function idOf(tracker: Tracker, exerciseName: string) {
  return (await findExerciseByName(tracker, exerciseName)).id;
}

describe("A Category's Exercises, as the lifter sets them", () => {
  it('start its next Workout with an Exercise added, after the ones it would have started with', async () => {
    const { tracker, push } = await withPushPullLegs();

    await tracker.addExerciseToCategory(push, await idOf(tracker, 'Dip'));

    const nextUp = await tracker.getNextUp();
    expect(nextUp?.startsWith.from).toBe('edit');
    expect(names(nextUp?.startsWith.exercises ?? [])).toEqual([...pushExercises, 'Dip']);
    expect(await startedIn(tracker, nextUp?.start)).toEqual([...pushExercises, 'Dip']);
  });

  it("start without an Exercise removed, keeping the others from the Category's latest Workout, each with its Sets from last time", async () => {
    const { tracker, clock, push } = await withPushPullLegs();
    await doNextUp(tracker, { weight: 80, reps: 6 });
    clock.setTime('2026-12-08T09:00:00-05:00');

    await tracker.removeExerciseFromCategory(push, await idOf(tracker, 'Lateral Raise'));

    expect(await startsWithOf(tracker, push)).toEqual({
      from: 'edit',
      names: ['Bench Press', 'Overhead Press', 'Incline Dumbbell Press', 'Triceps Pushdown'],
    });
    const started = await tracker.startWorkout({ categoryId: push });
    const [bench, ...others] = (await tracker.getWorkout(started.id))?.entries ?? [];
    expect(weightsAndReps(bench.plannedSets)).toEqual([[80, 6]]);
    expect(others.every(({ plannedSets }) => plannedSets.length === 0)).toBe(true);
  });

  it('go in the order the lifter moves them to', async () => {
    const { tracker, push } = await withPushPullLegs();

    await tracker.moveExerciseInCategory(push, await idOf(tracker, 'Triceps Pushdown'), 1);

    expect(await startsWithOf(tracker, push)).toEqual({
      from: 'edit',
      names: [
        'Bench Press',
        'Triceps Pushdown',
        'Overhead Press',
        'Incline Dumbbell Press',
        'Lateral Raise',
      ],
    });
  });

  it('refuse a move to a place past the end, changing nothing', async () => {
    const { tracker, push } = await withPushPullLegs();

    await expect(
      tracker.moveExerciseInCategory(push, await idOf(tracker, 'Bench Press'), 5),
    ).rejects.toThrow('No such place in Push');

    expect(await startsWithOf(tracker, push)).toEqual({
      from: 'edit',
      names: pushExercises,
    });
  });

  it('take an Exercise swapped in at the place of the one it replaces', async () => {
    const { tracker, push } = await withPushPullLegs();

    await tracker.swapExerciseInCategory(
      push,
      await idOf(tracker, 'Overhead Press'),
      await idOf(tracker, 'Dumbbell Shoulder Press'),
    );

    expect(await startsWithOf(tracker, push)).toEqual({
      from: 'edit',
      names: [
        'Bench Press',
        'Dumbbell Shoulder Press',
        'Incline Dumbbell Press',
        'Lateral Raise',
        'Triceps Pushdown',
      ],
    });
  });

  it('hold each Exercise once: adding or swapping in one already there is refused, changing nothing', async () => {
    const { tracker, push } = await withPushPullLegs();
    const bench = await idOf(tracker, 'Bench Press');

    await expect(tracker.addExerciseToCategory(push, bench)).rejects.toThrow(
      'Bench Press is already in Push',
    );
    await expect(
      tracker.swapExerciseInCategory(push, await idOf(tracker, 'Lateral Raise'), bench),
    ).rejects.toThrow('Bench Press is already in Push');

    expect(await startsWithOf(tracker, push)).toEqual({
      from: 'edit',
      names: pushExercises,
    });
  });

  it("give way to the Category's next Workout once it's finished, so repeating takes over again", async () => {
    const { tracker, clock, push } = await withPushPullLegs();
    await tracker.addExerciseToCategory(push, await idOf(tracker, 'Dip'));
    anHourLater(clock);
    const withDip = await doNextUp(tracker);
    anHourLater(clock);
    await doNextUp(tracker);
    anHourLater(clock);
    await doNextUp(tracker);

    const nextUp = await tracker.getNextUp();

    expect(nextUp).toMatchObject({
      name: 'Push',
      startsWith: { from: 'latest workout', workout: { id: withDip.id } },
      start: { repeatOf: withDip.id },
    });
    expect(await startedIn(tracker, nextUp?.start)).toEqual([...pushExercises, 'Dip']);
  });

  it('are left out of a Workout repeated from History, which takes over from them once finished', async () => {
    const { tracker, clock, push } = await withPushPullLegs();
    const first = await doNextUp(tracker);
    anHourLater(clock);
    await tracker.addExerciseToCategory(push, await idOf(tracker, 'Dip'));
    anHourLater(clock);

    const repeat = await tracker.startWorkout({ repeatOf: first.id });

    const entries = (await tracker.getWorkout(repeat.id))?.entries ?? [];
    expect(names(entries.map(({ exercise }) => exercise))).toEqual(pushExercises);
    expect((await startsWithOf(tracker, push))?.from).toBe('edit');
    await logAndFinish(tracker, repeat.id);
    expect(await startsWithOf(tracker, push)).toEqual({
      from: 'latest workout',
      names: pushExercises,
    });
  });

  it("stay newest when a Workout started before they were set is finished after, or one's backfilled onto an earlier day", async () => {
    const { tracker, clock, push } = await withPushPullLegs();
    const started = await tracker.startWorkout((await tracker.getNextUp())?.start);
    anHourLater(clock);
    await tracker.addExerciseToCategory(push, await idOf(tracker, 'Dip'));
    anHourLater(clock);

    await logAndFinish(tracker, started.id);
    await doCategoryWorkout(tracker, push, { localDate: '2026-12-05' });

    expect(await startsWithOf(tracker, push)).toEqual({
      from: 'edit',
      names: [...pushExercises, 'Dip'],
    });
  });

  it('stay when a Workout started from them is discarded, and come back when one finished since is deleted', async () => {
    const { tracker, clock, push } = await withPushPullLegs();
    await tracker.addExerciseToCategory(push, await idOf(tracker, 'Dip'));
    anHourLater(clock);
    const discarded = await tracker.startWorkout((await tracker.getNextUp())?.start);
    await tracker.discardWorkout(discarded.id);
    expect((await startsWithOf(tracker, push))?.from).toBe('edit');
    anHourLater(clock);
    const finished = await doNextUp(tracker);
    expect((await startsWithOf(tracker, push))?.from).toBe('latest workout');

    await tracker.deleteWorkout(finished.id);

    expect(await startsWithOf(tracker, push)).toEqual({
      from: 'edit',
      names: [...pushExercises, 'Dip'],
    });
  });

  it('can all be removed, so the next Workout starts empty instead of repeating the latest', async () => {
    const { tracker, clock, push } = await withPushPullLegs();
    await doNextUp(tracker);
    anHourLater(clock);
    for (const name of pushExercises) {
      await tracker.removeExerciseFromCategory(push, await idOf(tracker, name));
    }
    anHourLater(clock);
    await doNextUp(tracker);
    anHourLater(clock);
    await doNextUp(tracker);

    const nextUp = await tracker.getNextUp();

    expect(nextUp).toMatchObject({
      name: 'Push',
      startsWith: { from: 'edit', exercises: [] },
      start: { categoryId: push },
    });
    expect(await startedIn(tracker, nextUp?.start)).toEqual([]);
  });

  it('are the same whichever Split the Category is in is active', async () => {
    const { tracker, split, push } = await withPushPullLegs();
    const pushPullLegsUpperLower = (await tracker.getBuiltInSplitsToPick()).find(
      ({ name }) => name === 'Push / Pull / Legs + Upper / Lower',
    )!;
    const other = await tracker.createSplitFromBuiltIn(pushPullLegsUpperLower.id);

    await tracker.addExerciseToCategory(push, await idOf(tracker, 'Dip'));

    for (const { id } of [other, split]) {
      await tracker.setActiveSplit(id);
      const nextUp = await tracker.getNextUp();
      expect(nextUp).toMatchObject({ name: 'Push', startsWith: { from: 'edit' } });
      expect(names(nextUp?.startsWith.exercises ?? [])).toEqual([...pushExercises, 'Dip']);
    }
  });

  it('can be set for a Category the lifter named, which starts empty until then', async () => {
    const tracker = createTracker(createTestDatabase(), clockAt('2026-12-07T18:00:00-05:00'));
    const {
      categories: [abs],
    } = await createSplitWith(tracker, 'Core', ['Abs']);
    expect((await tracker.getNextUp())?.startsWith).toEqual({ from: 'nothing', exercises: [] });

    await tracker.addExerciseToCategory(abs.id, await idOf(tracker, 'Hanging Leg Raise'));

    const nextUp = await tracker.getNextUp();
    expect(nextUp?.startsWith.from).toBe('edit');
    expect(await startedIn(tracker, nextUp?.start)).toEqual(['Hanging Leg Raise']);
  });

  it("aren't added to a Workout backfilled onto an earlier day", async () => {
    const { tracker, push } = await withPushPullLegs();
    await tracker.addExerciseToCategory(push, await idOf(tracker, 'Dip'));

    expect(await startedIn(tracker, { localDate: '2026-12-05', categoryId: push })).toEqual([]);
  });

  it('open to edit on what the next Workout in the Category would start with, and where from', async () => {
    const { tracker, clock, push } = await withPushPullLegs();
    expect(await tracker.getCategoryExercises(push)).toMatchObject({
      id: push,
      name: 'Push',
      startsWith: { from: 'edit' },
    });
    const done = await doNextUp(tracker);
    anHourLater(clock);
    expect(await tracker.getCategoryExercises(push)).toMatchObject({
      startsWith: { from: 'latest workout', workout: { id: done.id, localDate: '2026-12-07' } },
    });

    await tracker.addExerciseToCategory(push, await idOf(tracker, 'Dip'));

    const toEdit = await tracker.getCategoryExercises(push);
    expect(toEdit?.startsWith.from).toBe('edit');
    expect(names(toEdit?.startsWith.exercises ?? [])).toEqual([...pushExercises, 'Dip']);
  });

  it("aren't there to edit once the Category is deleted, and changing them is refused", async () => {
    const { tracker, push } = await withPushPullLegs();
    await tracker.deleteCategory(push);

    expect(await tracker.getCategoryExercises(push)).toBeUndefined();
    await expect(
      tracker.addExerciseToCategory(push, await idOf(tracker, 'Dip')),
    ).rejects.toThrow('No such Category');
  });

  it('refuse removing, moving or swapping an Exercise that isn\'t there, changing nothing', async () => {
    const { tracker, push } = await withPushPullLegs();
    const squat = await idOf(tracker, 'Squat');

    await expect(tracker.removeExerciseFromCategory(push, squat)).rejects.toThrow(
      'No such Exercise in Push',
    );
    await expect(tracker.moveExerciseInCategory(push, squat, 0)).rejects.toThrow(
      'No such Exercise in Push',
    );
    await expect(
      tracker.swapExerciseInCategory(push, squat, await idOf(tracker, 'Dip')),
    ).rejects.toThrow('No such Exercise in Push');

    expect(await startsWithOf(tracker, push)).toEqual({
      from: 'edit',
      names: pushExercises,
    });
  });
});

describe("Starting a Category from its Exercises, as S43's Start does", () => {
  // The start S43 has for the Category.
  async function startOf(tracker: Tracker, categoryId: string) {
    return (await tracker.getCategoryExercises(categoryId))?.start;
  }

  it('is the start Next up has for the Category, before and after the lifter sets its Exercises', async () => {
    const { tracker, push } = await withPushPullLegs();
    expect(await startOf(tracker, push)).toEqual((await tracker.getNextUp())?.start);

    await tracker.removeExerciseFromCategory(push, await idOf(tracker, 'Lateral Raise'));

    expect(await startOf(tracker, push)).toEqual((await tracker.getNextUp())?.start);
  });

  it('repeats its latest Workout while that is what it starts with', async () => {
    const { tracker, push } = await withPushPullLegs();
    const latest = await doNextUp(tracker);

    expect(await startOf(tracker, push)).toEqual({ repeatOf: latest.id });
  });

  it('starts a Workout in it with the Exercises set for it, each planned from its last Sets, while they are newer', async () => {
    const { tracker, clock, push } = await withPushPullLegs();
    await doNextUp(tracker, { weight: 70, reps: 6 });
    anHourLater(clock);
    await tracker.addExerciseToCategory(push, await idOf(tracker, 'Dip'));

    const started = await tracker.startWorkout(await startOf(tracker, push));

    const workout = await tracker.getWorkout(started.id);
    expect(workout?.categoryName).toBe('Push');
    expect(names(workout!.entries.map(({ exercise }) => exercise))).toEqual([
      ...pushExercises,
      'Dip',
    ]);
    // Only the first was logged before, and Dip never was.
    expect(workout!.entries.map(({ plannedSets }) => weightsAndReps(plannedSets))).toEqual([
      [[70, 6]],
      [],
      [],
      [],
      [],
      [],
    ]);
  });

  it('starts an empty Workout in it once every Exercise is taken out', async () => {
    const { tracker, clock, push } = await withPushPullLegs();
    await doNextUp(tracker);
    anHourLater(clock);
    for (const { id } of (await tracker.getCategoryExercises(push))!.startsWith.exercises) {
      await tracker.removeExerciseFromCategory(push, id);
    }

    const started = await tracker.startWorkout(await startOf(tracker, push));

    const workout = await tracker.getWorkout(started.id);
    expect(workout?.categoryName).toBe('Push');
    expect(workout?.entries).toEqual([]);
  });
});
