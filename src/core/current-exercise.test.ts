import { createTestDatabase } from './test-database';
import {
  clockAt,
  doWorkoutWithEach,
  entriesOf,
  findExerciseByName,
  logEachAndFinish,
} from './test-helpers';
import { createTracker, type Tracker } from './tracker';

// Each Exercise's name and state, in the Workout's order.
async function statesIn(tracker: Tracker, workoutId: string) {
  const workout = await tracker.getWorkout(workoutId);
  return workout?.entries.map(entry => [entry.exercise.name, entry.state]);
}

// Where the Workout stands, by the names of its current and latest
// Exercises, null with none, and whether its end is reached.
async function standingOf(tracker: Tracker, workoutId: string) {
  const workout = await tracker.getWorkout(workoutId);
  const nameOf = (id: string | null | undefined) =>
    workout?.entries.find(entry => entry.id === id)?.exercise.name ?? null;
  return {
    current: nameOf(workout?.currentEntryId),
    latest: nameOf(workout?.latestEntryId),
    endReached: workout?.endReached,
    next: nameOf(workout?.nextEntryId),
  };
}

// A Workout in progress repeating Bench Press, Dip and Cable Fly, a Set of
// each planned.
async function repeatOfPushDay(tracker: Tracker) {
  const done = await doWorkoutWithEach(tracker, ['Bench Press', 'Dip', 'Cable Fly']);
  const repeat = await tracker.startWorkout({ repeatOf: done.id });
  const [bench, dip, fly] = await entriesOf(tracker, repeat.id);
  return { repeat, bench, dip, fly };
}

const warmUp = { weight: 40, reps: 10, isWarmUp: true };

// Logs a Set for the Exercise, then Done on it.
async function doAndMoveOn(tracker: Tracker, entryId: string) {
  await tracker.logSet(entryId, { weight: 20, reps: 10 }, 'kg');
  await tracker.endExercise(entryId);
}

describe('A repeated Workout', () => {
  it('opens on its first Exercise, the latest, the rest to do', async () => {
    const tracker = createTracker(createTestDatabase());

    const { repeat } = await repeatOfPushDay(tracker);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'current'],
      ['Dip', 'to do'],
      ['Cable Fly', 'to do'],
    ]);
    expect(await standingOf(tracker, repeat.id)).toEqual({
      current: 'Bench Press',
      latest: 'Bench Press',
      endReached: false,
      next: 'Dip',
    });
  });
});

describe('Done on the latest Exercise', () => {
  it('moves on to the next one, which is current and the latest', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);

    await doAndMoveOn(tracker, bench.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'done'],
      ['Dip', 'current'],
      ['Cable Fly', 'to do'],
    ]);
    expect(await standingOf(tracker, repeat.id)).toMatchObject({
      current: 'Dip',
      latest: 'Dip',
      next: 'Cable Fly',
    });
  });

  it('is refused with no working Set logged: an Exercise is put off or removed instead', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    const refused = 'Log a working set before moving on';

    await expect(tracker.endExercise(bench.id)).rejects.toThrow(refused);
    // Warming up for it isn't doing it.
    await tracker.logSet(bench.id, warmUp, 'kg');
    await expect(tracker.endExercise(bench.id)).rejects.toThrow(refused);

    expect(await standingOf(tracker, repeat.id)).toMatchObject({
      current: 'Bench Press',
      latest: 'Bench Press',
    });
    await doAndMoveOn(tracker, bench.id);
    expect(await standingOf(tracker, repeat.id)).toMatchObject({ current: 'Dip' });
  });

  it('reaches the end from the last Exercise, with none current and none latest', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip, fly } = await repeatOfPushDay(tracker);
    for (const entry of [bench, dip, fly]) await doAndMoveOn(tracker, entry.id);

    expect(await standingOf(tracker, repeat.id)).toEqual({
      current: null,
      latest: null,
      endReached: true,
      next: null,
    });
    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'done'],
      ['Dip', 'done'],
      ['Cable Fly', 'done'],
    ]);
  });

  it('is refused for any Exercise but the current one, so a double tap ends one', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);

    await expect(tracker.endExercise(bench.id)).rejects.toThrow(
      "That Exercise isn't the current one",
    );
    await expect(tracker.endExercise(dip.id)).rejects.toThrow('Log a working set before moving on');
    expect(await standingOf(tracker, repeat.id)).toMatchObject({ current: 'Dip', latest: 'Dip' });
  });

  it('is refused on an earlier Exercise gone back to, which moves on only by a swipe', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);
    await tracker.goToExercise(bench.id);

    await expect(tracker.endExercise(bench.id)).rejects.toThrow(
      'Only the latest exercise can move on',
    );
    expect(await standingOf(tracker, repeat.id)).toMatchObject({
      current: 'Bench Press',
      latest: 'Dip',
    });
  });
});

describe('Going to an Exercise already reached', () => {
  it('makes an earlier one current again, to log more Sets or correct them', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);
    await tracker.logSet(dip.id, { weight: null, reps: 12 }, 'kg');

    await tracker.goToExercise(bench.id);
    await tracker.logSet(bench.id, { weight: 60, reps: 8 }, 'kg');

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'current'],
      ['Dip', 'done'],
      ['Cable Fly', 'to do'],
    ]);
    expect((await entriesOf(tracker, repeat.id)).map(entry => entry.sets.length)).toEqual([
      2, 1, 0,
    ]);
    expect(await standingOf(tracker, repeat.id)).toMatchObject({ latest: 'Dip', next: 'Cable Fly' });
  });

  it('goes forward again as far as the latest', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);
    await tracker.goToExercise(bench.id);

    await tracker.goToExercise(dip.id);

    expect(await standingOf(tracker, repeat.id)).toMatchObject({ current: 'Dip', latest: 'Dip' });
  });

  it('is refused for one past the latest', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, dip, fly } = await repeatOfPushDay(tracker);

    await expect(tracker.goToExercise(dip.id)).rejects.toThrow(
      "That Exercise hasn't been reached yet",
    );
    await expect(tracker.goToExercise(fly.id)).rejects.toThrow(
      "That Exercise hasn't been reached yet",
    );
    expect(await standingOf(tracker, repeat.id)).toMatchObject({ current: 'Bench Press' });
  });

  it('goes back from the end to the last Exercise, and to the end again', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip, fly } = await repeatOfPushDay(tracker);
    for (const entry of [bench, dip, fly]) await doAndMoveOn(tracker, entry.id);

    await tracker.goToExercise(fly.id);
    expect(await standingOf(tracker, repeat.id)).toMatchObject({
      current: 'Cable Fly',
      endReached: true,
    });

    await tracker.goToWorkoutEnd(repeat.id);
    expect(await standingOf(tracker, repeat.id)).toMatchObject({ current: null, endReached: true });
  });

  it("won't go to the end before it's reached", async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat } = await repeatOfPushDay(tracker);

    await expect(tracker.goToWorkoutEnd(repeat.id)).rejects.toThrow(
      "The end of the workout hasn't been reached yet",
    );
  });

  it('is refused for an Exercise in no Workout in progress', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.finishWorkout(repeat.id);

    await expect(tracker.goToExercise(bench.id)).rejects.toThrow(
      'No such Exercise in a Workout in progress',
    );
  });
});

describe('Logging a Set in a Workout in progress', () => {
  const refused = 'A Set can only be logged for the current Exercise';

  it('is refused for an Exercise still to do, however it is logged', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, dip } = await repeatOfPushDay(tracker);

    await expect(tracker.logSet(dip.id, { weight: null, reps: 12 }, 'kg')).rejects.toThrow(
      refused,
    );
    await expect(
      tracker.confirmPlannedSet(dip.plannedSets[0].id, { weight: null, reps: 12 }),
    ).rejects.toThrow(refused);
    await expect(tracker.logSameAsLastSet(dip.id)).rejects.toThrow(refused);

    const [, dipNow] = await entriesOf(tracker, repeat.id);
    expect(dipNow.sets).toEqual([]);
    expect(dipNow.plannedSets).toHaveLength(1);
  });

  it('is refused for a done one until the lifter goes back to it', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);

    await expect(tracker.logSet(bench.id, { weight: 60, reps: 8 }, 'kg')).rejects.toThrow(
      refused,
    );
    await expect(tracker.logSameAsLastSet(bench.id)).rejects.toThrow(refused);

    expect((await entriesOf(tracker, repeat.id)).map(entry => entry.sets.length)).toEqual([
      1, 0, 0,
    ]);
  });
});

describe('Adding an Exercise to a Workout in progress', () => {
  it('makes it current and the latest in an empty Workout', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await tracker.startWorkout();
    const squat = await findExerciseByName(tracker, 'Squat');

    await tracker.addExerciseToWorkout(workout.id, squat.id);

    expect(await statesIn(tracker, workout.id)).toEqual([['Squat', 'current']]);
    expect(await standingOf(tracker, workout.id)).toMatchObject({
      current: 'Squat',
      latest: 'Squat',
      endReached: false,
    });
  });

  it('puts it just after a latest Exercise with a working Set, which is then done', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    const incline = await findExerciseByName(tracker, 'Incline Bench Press');

    await tracker.addExerciseToWorkout(repeat.id, incline.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'done'],
      ['Incline Bench Press', 'current'],
      ['Dip', 'to do'],
      ['Cable Fly', 'to do'],
    ]);
    expect(await standingOf(tracker, repeat.id)).toMatchObject({ latest: 'Incline Bench Press' });
  });

  it('puts it just before a latest Exercise only warmed up, which comes next', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, warmUp, 'kg');
    const pushUp = await findExerciseByName(tracker, 'Push-up');

    await tracker.addExerciseToWorkout(repeat.id, pushUp.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Push-up', 'current'],
      ['Bench Press', 'to do'],
      ['Dip', 'to do'],
      ['Cable Fly', 'to do'],
    ]);
    expect(await standingOf(tracker, repeat.id)).toMatchObject({ next: 'Bench Press' });
  });

  it('puts it at the place reached even while an earlier Exercise is on screen', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);
    await tracker.goToExercise(bench.id);
    const pushUp = await findExerciseByName(tracker, 'Push-up');

    await tracker.addExerciseToWorkout(repeat.id, pushUp.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'done'],
      ['Push-up', 'current'],
      ['Dip', 'to do'],
      ['Cable Fly', 'to do'],
    ]);
  });

  it('puts it at the end once the end is reached', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip, fly } = await repeatOfPushDay(tracker);
    for (const entry of [bench, dip, fly]) await doAndMoveOn(tracker, entry.id);
    const pushUp = await findExerciseByName(tracker, 'Push-up');

    await tracker.addExerciseToWorkout(repeat.id, pushUp.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'done'],
      ['Dip', 'done'],
      ['Cable Fly', 'done'],
      ['Push-up', 'current'],
    ]);
    expect(await standingOf(tracker, repeat.id)).toMatchObject({
      latest: 'Push-up',
      endReached: false,
    });
  });
});

describe('Doing another Exercise first', () => {
  it('brings it to the place reached, the one put off coming next', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, fly } = await repeatOfPushDay(tracker);

    await tracker.doExerciseNow(fly.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Cable Fly', 'current'],
      ['Bench Press', 'to do'],
      ['Dip', 'to do'],
    ]);
    expect(await standingOf(tracker, repeat.id)).toMatchObject({
      latest: 'Cable Fly',
      next: 'Bench Press',
    });

    await doAndMoveOn(tracker, fly.id);
    expect(await standingOf(tracker, repeat.id)).toMatchObject({ current: 'Bench Press' });
  });

  it('puts off one only warmed up too, which comes next with its warm-ups', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, fly } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, warmUp, 'kg');

    await tracker.doExerciseNow(fly.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Cable Fly', 'current'],
      ['Bench Press', 'to do'],
      ['Dip', 'to do'],
    ]);
    await doAndMoveOn(tracker, fly.id);
    expect(await standingOf(tracker, repeat.id)).toMatchObject({
      current: 'Bench Press',
      next: 'Dip',
    });
    expect((await entriesOf(tracker, repeat.id))[1].sets).toMatchObject([warmUp]);
  });

  it('brings back one put off after warming up, as it is still to do', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, fly } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, warmUp, 'kg');
    await tracker.doExerciseNow(fly.id);

    await tracker.doExerciseNow(bench.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'current'],
      ['Cable Fly', 'to do'],
      ['Dip', 'to do'],
    ]);
  });

  it('brings it after the latest once that has a working Set, as choosing what comes next', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, fly } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');

    await tracker.doExerciseNow(fly.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'done'],
      ['Cable Fly', 'current'],
      ['Dip', 'to do'],
    ]);
  });

  it('has a repeat follow the order the Exercises were done in', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, fly } = await repeatOfPushDay(tracker);
    await tracker.doExerciseNow(fly.id);
    await logEachAndFinish(tracker, repeat.id);

    const again = await tracker.startWorkout({ repeatOf: repeat.id });

    expect((await entriesOf(tracker, again.id)).map(entry => entry.exercise.name)).toEqual([
      'Cable Fly',
      'Bench Press',
      'Dip',
    ]);
  });

  it('is refused for a done Exercise, which is added again to do more', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);

    await expect(tracker.doExerciseNow(bench.id)).rejects.toThrow(
      'That Exercise is done: add it again to do more',
    );

    expect((await tracker.getWorkout(repeat.id))?.currentEntryId).toBe(dip.id);
  });
});

describe('Removing an Exercise from a Workout in progress', () => {
  it('moves on to the next one when it was the latest', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);

    await tracker.removeExerciseFromWorkout(bench.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Dip', 'current'],
      ['Cable Fly', 'to do'],
    ]);
    expect(await standingOf(tracker, repeat.id)).toMatchObject({ latest: 'Dip' });
  });

  it('shows the one after it when an earlier one is removed, the latest staying', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);
    await doAndMoveOn(tracker, dip.id);
    await tracker.goToExercise(bench.id);

    await tracker.removeExerciseFromWorkout(bench.id);

    expect(await standingOf(tracker, repeat.id)).toMatchObject({
      current: 'Dip',
      latest: 'Cable Fly',
    });
  });

  it('reaches the end when the last one was the latest', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip, fly } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);
    await doAndMoveOn(tracker, dip.id);

    await tracker.removeExerciseFromWorkout(fly.id);

    expect(await standingOf(tracker, repeat.id)).toEqual({
      current: null,
      latest: null,
      endReached: true,
      next: null,
    });
  });

  it('leaves the Workout empty when it was the only one', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await tracker.startWorkout();
    const squat = await findExerciseByName(tracker, 'Squat');
    const entry = await tracker.addExerciseToWorkout(workout.id, squat.id);

    await tracker.removeExerciseFromWorkout(entry.id);

    expect(await standingOf(tracker, workout.id)).toEqual({
      current: null,
      latest: null,
      endReached: false,
      next: null,
    });
  });
});

describe('A done Exercise in a Workout in progress', () => {
  it('can have its Sets corrected and deleted, and is to do again with none left', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);
    await tracker.logSet(dip.id, { weight: null, reps: 12 }, 'kg');
    const [{ sets: benchSets }] = await entriesOf(tracker, repeat.id);

    await tracker.editSet(benchSets[0].id, { weight: 62.5, reps: 10 });
    expect((await entriesOf(tracker, repeat.id))[0].sets[0].weight).toBe(62.5);

    await tracker.deleteSet(benchSets[0].id);
    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'to do'],
      ['Dip', 'current'],
      ['Cable Fly', 'to do'],
    ]);
  });

  it('is to do again once its only working Set is corrected to a warm-up', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);
    const [{ sets: benchSets }] = await entriesOf(tracker, repeat.id);

    await tracker.editSet(benchSets[0].id, warmUp);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'to do'],
      ['Dip', 'current'],
      ['Cable Fly', 'to do'],
    ]);
  });

  it('stays where it is with its Sets all deleted, and can be gone past', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);
    await tracker.goToExercise(bench.id);
    const [{ sets: benchSets }] = await entriesOf(tracker, repeat.id);
    await tracker.deleteSet(benchSets[0].id);

    await tracker.goToExercise(dip.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'to do'],
      ['Dip', 'current'],
      ['Cable Fly', 'to do'],
    ]);
  });

  it('is done again by adding the same Exercise, which joins as a second one', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);
    await tracker.logSet(dip.id, { weight: null, reps: 12 }, 'kg');
    const benchPress = await findExerciseByName(tracker, 'Bench Press');

    const again = await tracker.addExerciseToWorkout(repeat.id, benchPress.id);
    await tracker.logSet(again.id, { weight: 50, reps: 12 }, 'kg');

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'done'],
      ['Dip', 'done'],
      ['Bench Press', 'current'],
      ['Cable Fly', 'to do'],
    ]);
  });
});

describe('Finishing a Workout with Exercises not reached', () => {
  it('ends with nothing current or latest, leaving out the Exercises with no Set', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');

    await tracker.finishWorkout(repeat.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'done'],
    ]);
    expect(await standingOf(tracker, repeat.id)).toEqual({
      current: null,
      latest: null,
      endReached: false,
      next: null,
    });
  });

  it('keeps an Exercise added from History afterwards, which can take a Set', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.finishWorkout(repeat.id);
    const dip = await findExerciseByName(tracker, 'Dip');

    const added = await tracker.addExerciseToWorkout(repeat.id, dip.id);
    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'done'],
      ['Dip', 'skipped'],
    ]);
    await tracker.logSet(added.id, { weight: null, reps: 12 }, 'kg');
    await tracker.logSet(bench.id, { weight: 60, reps: 8 }, 'kg');

    expect((await entriesOf(tracker, repeat.id)).map(entry => entry.sets.length)).toEqual([2, 1]);
  });
});

describe('A Workout started empty, or on a past day', () => {
  it('has no Exercise current until one is added', async () => {
    const tracker = createTracker(createTestDatabase());

    const workout = await tracker.startWorkout();

    expect(await tracker.getWorkoutInProgress()).toMatchObject({
      id: workout.id,
      entries: [],
      currentEntryId: null,
      latestEntryId: null,
      endReached: false,
      nextEntryId: null,
    });
  });

  it('goes one Exercise at a time when added to a past day', async () => {
    const tracker = createTracker(createTestDatabase(), clockAt('2026-11-20T18:00:00-05:00'));
    const workout = await tracker.startWorkout({ localDate: '2026-11-18' });
    const squat = await findExerciseByName(tracker, 'Squat');
    const lunge = await findExerciseByName(tracker, 'Lunge');
    const first = await tracker.addExerciseToWorkout(workout.id, squat.id);
    await tracker.logSet(first.id, { weight: 100, reps: 5 }, 'kg');
    const second = await tracker.addExerciseToWorkout(workout.id, lunge.id);
    await tracker.logSet(second.id, { weight: 20, reps: 10 }, 'kg');

    await expect(tracker.logSet(first.id, { weight: 100, reps: 5 }, 'kg')).rejects.toThrow(
      'A Set can only be logged for the current Exercise',
    );
    expect(await statesIn(tracker, workout.id)).toEqual([
      ['Squat', 'done'],
      ['Lunge', 'current'],
    ]);
  });
});

describe('A skipped Exercise', () => {
  it('is left out of the next repeat, and Last time and the go-heavier hint look past that day', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    // Dip's rep range is 8 to 12, and every working Set reached 12.
    const first = await doWorkoutWithEach(tracker, ['Pull-up', 'Dip'], { weight: null, reps: 12 });
    clock.setTime('2026-11-09T18:00:00-05:00');
    const second = await tracker.startWorkout({ repeatOf: first.id });
    const [pullUp] = await entriesOf(tracker, second.id);
    await tracker.logSet(pullUp.id, { weight: null, reps: 10 }, 'kg');
    await tracker.finishWorkout(second.id);
    clock.setTime('2026-11-16T18:00:00-05:00');

    const third = await tracker.startWorkout({ repeatOf: second.id });
    expect(await statesIn(tracker, third.id)).toEqual([['Pull-up', 'current']]);
    await tracker.addExerciseToWorkout(third.id, (await findExerciseByName(tracker, 'Dip')).id);

    const dipNow = (await entriesOf(tracker, third.id)).find(
      entry => entry.exercise.name === 'Dip',
    );
    expect(dipNow?.lastTime?.localDate).toBe('2026-11-02');
    expect(dipNow?.readyToGoHeavier).toBe(true);
  });
});
