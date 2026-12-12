import { createTestDatabase } from './test-database';
import {
  clockAt,
  createCategoryCalled,
  entriesOf,
  findExerciseByName,
  startWorkoutWithEach,
  startsWithOf,
} from './test-helpers';
import { createTracker, type SetValues, type Tracker } from './tracker';

// Each Exercise's name in the Workout's order, with the Exercises of one
// Superset bracketed together.
async function shapeOf(tracker: Tracker, workoutId: string) {
  return shapeOfList(await entriesOf(tracker, workoutId), entry => entry.exercise.name);
}

function shapeOfList<T extends { supersetId: string | null }>(
  list: T[],
  nameOf: (item: T) => string,
) {
  const shape: (string | string[])[] = [];
  let last: string | null = null;
  for (const item of list) {
    const group = shape[shape.length - 1];
    if (item.supersetId !== null && item.supersetId === last && Array.isArray(group)) {
      group.push(nameOf(item));
    } else {
      shape.push(item.supersetId === null ? nameOf(item) : [nameOf(item)]);
    }
    last = item.supersetId;
  }
  return shape;
}

async function idOf(tracker: Tracker, name: string) {
  return (await findExerciseByName(tracker, name)).id;
}

// The Workout's current and latest Exercises, by name.
async function standingOf(tracker: Tracker, workoutId: string) {
  const workout = await tracker.getWorkout(workoutId);
  const nameOf = (id: string | null | undefined) =>
    workout?.entries.find(entry => entry.id === id)?.exercise.name ?? null;
  return { current: nameOf(workout?.currentEntryId), latest: nameOf(workout?.latestEntryId) };
}

// The entry of the Exercise of this name in the Workout.
async function entryNamed(tracker: Tracker, workoutId: string, name: string) {
  const entry = (await entriesOf(tracker, workoutId)).find(each => each.exercise.name === name);
  if (!entry) throw new Error(`No ${name} in the Workout`);
  return entry;
}

const set: SetValues = { weight: 60, reps: 8 };

// Logs a Set for the current Exercise of the Workout.
async function logCurrent(tracker: Tracker, workoutId: string, values = set) {
  const workout = await tracker.getWorkout(workoutId);
  if (!workout?.currentEntryId) throw new Error('No current Exercise');
  await tracker.logSet(workout.currentEntryId, values, 'kg');
}

// A Workout in progress whose first page is a Superset of these Exercises,
// with `after` on their own after it, nothing logged.
async function startSuperset(tracker: Tracker, names: string[], after: string[] = []) {
  const { workout, entries } = await startWorkoutWithEach(tracker, [names[0], ...after]);
  for (const name of names.slice(1)) {
    await tracker.supersetWith(entries[0].id, { exerciseId: await idOf(tracker, name) });
  }
  return workout;
}

// Logs Sets of a Superset of these Exercises in turn, `rounds` times, then
// finishes the Workout. Gives back the finished Workout.
async function doSuperset(tracker: Tracker, names: string[], rounds: number) {
  const workout = await startSuperset(tracker, names);
  for (let round = 0; round < rounds * names.length; round++) {
    await logCurrent(tracker, workout.id);
  }
  await tracker.finishWorkout(workout.id);
  return workout;
}

describe('Making a Superset', () => {
  it('puts the current Exercise in one with one from the library, which joins right after it', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Bench Press', 'Squat']);

    await tracker.supersetWith(entries[0].id, { exerciseId: await idOf(tracker, 'Barbell Row') });

    expect(await shapeOf(tracker, workout.id)).toEqual([['Bench Press', 'Barbell Row'], 'Squat']);
    expect(await standingOf(tracker, workout.id)).toEqual({
      current: 'Bench Press',
      latest: 'Bench Press',
    });
  });

  it("brings one of the Workout's Exercises still to do beside it", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, [
      'Bench Press',
      'Squat',
      'Barbell Row',
    ]);

    await tracker.supersetWith(entries[0].id, { entryId: entries[2].id });

    expect(await shapeOf(tracker, workout.id)).toEqual([['Bench Press', 'Barbell Row'], 'Squat']);
  });

  it('adds one more after the Superset, for three or more', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await startSuperset(tracker, ['Bench Press', 'Barbell Row'], ['Squat']);
    const row = await entryNamed(tracker, workout.id, 'Barbell Row');

    await tracker.supersetWith(row.id, { exerciseId: await idOf(tracker, 'Barbell Curl') });

    expect(await shapeOf(tracker, workout.id)).toEqual([
      ['Bench Press', 'Barbell Row', 'Barbell Curl'],
      'Squat',
    ]);
  });

  it('refuses an Exercise that already has Sets', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Squat', 'Bench Press']);
    const [squat, bench] = entries;
    await tracker.logSet(squat.id, set, 'kg');
    await tracker.endExercise(squat.id);

    await expect(tracker.supersetWith(bench.id, { entryId: squat.id })).rejects.toThrow(
      "An exercise with sets can't join a superset",
    );
    expect(await shapeOf(tracker, workout.id)).toEqual(['Squat', 'Bench Press']);
  });

  it('is only for the latest Exercise', async () => {
    const tracker = createTracker(createTestDatabase());
    const { entries } = await startWorkoutWithEach(tracker, ['Bench Press', 'Squat']);
    const [bench] = entries;
    await tracker.logSet(bench.id, set, 'kg');
    await tracker.endExercise(bench.id);
    await tracker.goToExercise(bench.id);

    await expect(
      tracker.supersetWith(bench.id, { exerciseId: await idOf(tracker, 'Barbell Row') }),
    ).rejects.toThrow('Only the latest exercise can be put in a superset');
  });
});

describe('Doing a Superset', () => {
  it('passes the turn to the next Exercise in its order with each Set, coming back round', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await startSuperset(tracker, ['Bench Press', 'Barbell Row', 'Barbell Curl']);
    const turns = [];

    for (let round = 0; round < 4; round++) {
      await logCurrent(tracker, workout.id);
      turns.push((await standingOf(tracker, workout.id)).current);
    }

    expect(turns).toEqual(['Barbell Row', 'Barbell Curl', 'Bench Press', 'Barbell Row']);
  });

  it('keeps the turn on an Exercise after a warm-up', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await startSuperset(tracker, ['Bench Press', 'Barbell Row']);

    await logCurrent(tracker, workout.id, { ...set, isWarmUp: true });

    expect((await standingOf(tracker, workout.id)).current).toBe('Bench Press');
  });

  it('makes another of its Exercises current out of turn, as its chips do', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await startSuperset(tracker, ['Bench Press', 'Barbell Row']);

    await tracker.goToExercise((await entryNamed(tracker, workout.id, 'Barbell Row')).id);

    expect((await standingOf(tracker, workout.id)).current).toBe('Barbell Row');
  });

  it('leaves an Exercise whose plan is done out of the turn', async () => {
    const tracker = createTracker(createTestDatabase());
    // Bench Press twice and Barbell Row three times, planned in a repeat.
    const done = await startSuperset(tracker, ['Bench Press', 'Barbell Row']);
    for (let each = 0; each < 4; each++) await logCurrent(tracker, done.id);
    await tracker.goToExercise((await entryNamed(tracker, done.id, 'Barbell Row')).id);
    await logCurrent(tracker, done.id);
    await tracker.finishWorkout(done.id);
    const repeat = await tracker.startWorkout({ repeatOf: done.id });
    const planned = async () => {
      const workout = await tracker.getWorkout(repeat.id);
      const current = workout?.entries.find(entry => entry.id === workout.currentEntryId);
      return current?.plannedSets[0];
    };

    const turns = [];
    for (let each = 0; each < 5; each++) {
      const next = await planned();
      if (!next) throw new Error('Nothing planned');
      await tracker.confirmPlannedSet(next.id, next);
      turns.push((await standingOf(tracker, repeat.id)).current);
    }

    expect(turns).toEqual([
      'Barbell Row',
      'Bench Press',
      'Barbell Row',
      // Bench Press's plan is done, so Barbell Row goes again.
      'Barbell Row',
      // Every plan is done: a Set more goes in turn.
      'Bench Press',
    ]);
  });

  it('rests only after the last Set of a round, as long as its longest rest', async () => {
    const clock = clockAt('2026-12-10T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), { now: clock.now });
    await tracker.setExerciseDefaultRest(await idOf(tracker, 'Barbell Row'), 180);
    const workout = await startSuperset(tracker, ['Bench Press', 'Barbell Row']);
    const restEnd = async () => (await tracker.getWorkout(workout.id))?.restEndsAt;

    await logCurrent(tracker, workout.id);
    expect(await restEnd()).toBeNull();

    await logCurrent(tracker, workout.id);
    expect(await restEnd()).toEqual(new Date('2026-12-10T18:03:00-05:00'));

    // The next round starts: the rest from the last one stops.
    await logCurrent(tracker, workout.id);
    expect(await restEnd()).toBeNull();
  });

  it('moves on with Done only once each of its Exercises has a Set', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await startSuperset(tracker, ['Bench Press', 'Barbell Row'], ['Squat']);
    await logCurrent(tracker, workout.id);
    const current = async () => (await tracker.getWorkout(workout.id))?.currentEntryId ?? '';

    await expect(tracker.endExercise(await current())).rejects.toThrow(
      'Log a set of each exercise before moving on',
    );

    await logCurrent(tracker, workout.id);
    await tracker.endExercise(await current());
    expect(await standingOf(tracker, workout.id)).toEqual({ current: 'Squat', latest: 'Squat' });
  });

  it('comes back to a Superset on the Exercise due: the one with the fewest working Sets', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await startSuperset(tracker, ['Bench Press', 'Barbell Row'], ['Squat']);
    for (let each = 0; each < 3; each++) await logCurrent(tracker, workout.id);
    await tracker.endExercise((await tracker.getWorkout(workout.id))?.currentEntryId ?? '');

    await tracker.goToExercise((await entryNamed(tracker, workout.id, 'Bench Press')).id);

    expect((await standingOf(tracker, workout.id)).current).toBe('Barbell Row');
  });

  it('is read with the Exercise due on each page: the current one on screen, elsewhere the one coming to it brings', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await startSuperset(tracker, ['Bench Press', 'Barbell Row'], ['Squat']);
    const due = async () =>
      (await entriesOf(tracker, workout.id))
        .filter(entry => entry.isDue)
        .map(entry => entry.exercise.name);

    expect(await due()).toEqual(['Bench Press', 'Squat']);
    for (let each = 0; each < 3; each++) await logCurrent(tracker, workout.id);
    expect(await due()).toEqual(['Barbell Row', 'Squat']);
    await tracker.goToExercise((await entryNamed(tracker, workout.id, 'Bench Press')).id);
    expect(await due()).toEqual(['Bench Press', 'Squat']);
    await tracker.endExercise((await entryNamed(tracker, workout.id, 'Bench Press')).id);

    expect(await due()).toEqual(['Barbell Row', 'Squat']);
  });

  it('done now from later in the Workout, comes to the place reached with its Superset', async () => {
    const tracker = createTracker(createTestDatabase());
    const source = await tracker.startWorkout();
    const squat = await tracker.addExerciseToWorkout(source.id, await idOf(tracker, 'Squat'));
    await tracker.logSet(squat.id, set, 'kg');
    const bench = await tracker.addExerciseToWorkout(source.id, await idOf(tracker, 'Bench Press'));
    await tracker.supersetWith(bench.id, { exerciseId: await idOf(tracker, 'Barbell Row') });
    await logCurrent(tracker, source.id);
    await logCurrent(tracker, source.id);
    await tracker.finishWorkout(source.id);
    const repeat = await tracker.startWorkout({ repeatOf: source.id });
    expect(await shapeOf(tracker, repeat.id)).toEqual(['Squat', ['Bench Press', 'Barbell Row']]);

    await tracker.doExerciseNow((await entryNamed(tracker, repeat.id, 'Barbell Row')).id);

    expect(await shapeOf(tracker, repeat.id)).toEqual([['Bench Press', 'Barbell Row'], 'Squat']);
    expect(await standingOf(tracker, repeat.id)).toEqual({
      current: 'Barbell Row',
      latest: 'Barbell Row',
    });
  });
});

describe('Undoing a Superset', () => {
  it('takes out an Exercise still to do, which comes next after it', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await startSuperset(tracker, ['Bench Press', 'Barbell Row', 'Barbell Curl']);

    await tracker.takeOutOfSuperset((await entryNamed(tracker, workout.id, 'Barbell Row')).id);

    expect(await shapeOf(tracker, workout.id)).toEqual([
      ['Bench Press', 'Barbell Curl'],
      'Barbell Row',
    ]);
  });

  it('takes out a done Exercise to just before it, and a Superset left with one stops', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await startSuperset(tracker, ['Bench Press', 'Barbell Row']);
    await logCurrent(tracker, workout.id);

    await tracker.takeOutOfSuperset((await entryNamed(tracker, workout.id, 'Bench Press')).id);

    expect(await shapeOf(tracker, workout.id)).toEqual(['Bench Press', 'Barbell Row']);
    expect(await standingOf(tracker, workout.id)).toEqual({
      current: 'Barbell Row',
      latest: 'Barbell Row',
    });
  });

  it('passes the turn on when the Exercise due is removed', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await startSuperset(tracker, ['Bench Press', 'Barbell Row', 'Barbell Curl']);

    await tracker.removeExerciseFromWorkout(
      (await entryNamed(tracker, workout.id, 'Bench Press')).id,
    );

    expect(await shapeOf(tracker, workout.id)).toEqual([['Barbell Row', 'Barbell Curl']]);
    expect((await standingOf(tracker, workout.id)).current).toBe('Barbell Row');
  });

  it('leaves an Exercise with no Set out at Finish, and the Superset with it', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await startSuperset(tracker, ['Bench Press', 'Barbell Row'], ['Squat']);
    await logCurrent(tracker, workout.id);
    await tracker.goToExercise((await entryNamed(tracker, workout.id, 'Bench Press')).id);
    await logCurrent(tracker, workout.id);

    await tracker.finishWorkout(workout.id);

    expect(await shapeOf(tracker, workout.id)).toEqual(['Bench Press']);
  });
});

describe('Repeating a Superset', () => {
  it('brings it back as it was, under a new key, each Exercise planned', async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await doSuperset(tracker, ['Bench Press', 'Barbell Row'], 2);

    const repeat = await tracker.startWorkout({ repeatOf: done.id });

    expect(await shapeOf(tracker, repeat.id)).toEqual([['Bench Press', 'Barbell Row']]);
    const [before] = await entriesOf(tracker, done.id);
    const [bench, row] = await entriesOf(tracker, repeat.id);
    expect(bench.supersetId).not.toBe(before.supersetId);
    expect([bench.plannedSets.length, row.plannedSets.length]).toEqual([2, 2]);
    expect(await standingOf(tracker, repeat.id)).toEqual({
      current: 'Bench Press',
      latest: 'Bench Press',
    });
  });

  it("keeps it in a Category's own list through moves, swaps and removals, and starts with it", async () => {
    const tracker = createTracker(createTestDatabase());
    const push = await createCategoryCalled(tracker, 'Push');
    const done = await startSuperset(tracker, ['Bench Press', 'Barbell Row'], ['Squat']);
    for (let each = 0; each < 2; each++) await logCurrent(tracker, done.id);
    await tracker.endExercise((await tracker.getWorkout(done.id))?.currentEntryId ?? '');
    await logCurrent(tracker, done.id);
    await tracker.setWorkoutCategory(done.id, { id: push.id });
    await tracker.finishWorkout(done.id);
    const listed = async () =>
      shapeOfList(
        (await tracker.getCategoryExercises(push.id))?.startsWith.exercises ?? [],
        exercise => exercise.name,
      );
    expect(await listed()).toEqual([['Bench Press', 'Barbell Row'], 'Squat']);

    // Moving one of its Exercises moves the whole Superset.
    await tracker.moveExerciseInCategory(push.id, await idOf(tracker, 'Barbell Row'), 1);
    expect(await listed()).toEqual(['Squat', ['Bench Press', 'Barbell Row']]);
    await tracker.addExerciseToCategory(push.id, await idOf(tracker, 'Dip'));
    await expect(
      tracker.moveExerciseInCategory(push.id, await idOf(tracker, 'Dip'), 2),
    ).rejects.toThrow('No such place in Push');

    const started = await tracker.startCategory(push.id);
    expect(await shapeOf(tracker, started.id)).toEqual([
      'Squat',
      ['Bench Press', 'Barbell Row'],
      'Dip',
    ]);
    await tracker.discardWorkout(started.id);

    // Swapping one keeps its place in the Superset.
    await tracker.swapExerciseInCategory(
      push.id,
      await idOf(tracker, 'Barbell Row'),
      await idOf(tracker, 'Cable Fly'),
    );
    expect(await listed()).toEqual(['Squat', ['Bench Press', 'Cable Fly'], 'Dip']);

    // Taking one out of the list leaves the other on its own.
    await tracker.removeExerciseFromCategory(push.id, await idOf(tracker, 'Bench Press'));
    expect(await listed()).toEqual(['Squat', 'Cable Fly', 'Dip']);
    expect((await startsWithOf(tracker, push.id))?.from).toBe('edit');
  });
});
