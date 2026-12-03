import { createTestDatabase } from './test-database';
import { clockAt, doWorkoutWithEach, entriesOf, findExerciseByName } from './test-helpers';
import { createTracker, type Tracker } from './tracker';

// Each Exercise's name and state, in the Workout's order.
async function statesIn(tracker: Tracker, workoutId: string) {
  const workout = await tracker.getWorkout(workoutId);
  return workout?.entries.map(entry => [entry.exercise.name, entry.state]);
}

// A Workout in progress repeating Bench Press, Dip and Cable Fly, a Set of
// each planned.
async function repeatOfPushDay(tracker: Tracker) {
  const done = await doWorkoutWithEach(tracker, ['Bench Press', 'Dip', 'Cable Fly']);
  const repeat = await tracker.startWorkout({ repeatOf: done.id });
  const [bench, dip, fly] = await entriesOf(tracker, repeat.id);
  return { repeat, bench, dip, fly };
}

describe('A repeated Workout', () => {
  it('opens on its first Exercise, the rest to do', async () => {
    const tracker = createTracker(createTestDatabase());

    const { repeat } = await repeatOfPushDay(tracker);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'current'],
      ['Dip', 'to do'],
      ['Cable Fly', 'to do'],
    ]);
  });
});

describe('Ending the current Exercise for today', () => {
  it('skips it when it has no Set, and the next one becomes current', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);

    await tracker.endExercise(bench.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'skipped'],
      ['Dip', 'current'],
      ['Cable Fly', 'to do'],
    ]);
  });

  it('leaves it done when it has Sets', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');

    await tracker.endExercise(bench.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'done'],
      ['Dip', 'current'],
      ['Cable Fly', 'to do'],
    ]);
  });

  it('leaves none current once none is left to do', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip, fly } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.endExercise(bench.id);
    await tracker.endExercise(dip.id);

    await tracker.endExercise(fly.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'done'],
      ['Dip', 'skipped'],
      ['Cable Fly', 'skipped'],
    ]);
    expect(await tracker.getWorkout(repeat.id)).toMatchObject({
      currentEntryId: null,
      nextEntryId: null,
    });
  });

  it('is refused for any Exercise but the current one, so a double tap ends one', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);

    await tracker.endExercise(bench.id);
    await expect(tracker.endExercise(bench.id)).rejects.toThrow(
      "That Exercise isn't the current one",
    );
    await expect(tracker.endExercise(dip.id)).resolves.toBeUndefined();

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'skipped'],
      ['Dip', 'skipped'],
      ['Cable Fly', 'current'],
    ]);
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

  it('is refused for one done or skipped, once a Set is logged for the current one', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip, fly } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.endExercise(bench.id);
    await tracker.endExercise(dip.id);
    await tracker.logSet(fly.id, { weight: 15, reps: 12 }, 'kg');

    await expect(tracker.logSet(bench.id, { weight: 60, reps: 8 }, 'kg')).rejects.toThrow(
      refused,
    );
    await expect(tracker.logSameAsLastSet(bench.id)).rejects.toThrow(refused);
    await expect(
      tracker.confirmPlannedSet(bench.plannedSets[0].id, { weight: 60, reps: 10 }),
    ).rejects.toThrow(refused);
    await expect(tracker.logSet(dip.id, { weight: null, reps: 12 }, 'kg')).rejects.toThrow(
      refused,
    );
    await expect(tracker.logSameAsLastSet(dip.id)).rejects.toThrow(refused);
    await expect(
      tracker.confirmPlannedSet(dip.plannedSets[0].id, { weight: null, reps: 12 }),
    ).rejects.toThrow(refused);

    expect((await entriesOf(tracker, repeat.id)).map(entry => entry.sets.length)).toEqual([
      1, 0, 1,
    ]);
  });
});

describe('Adding an Exercise to a Workout in progress', () => {
  it('makes it current, at the end when none is', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await tracker.startWorkout();
    const squat = await findExerciseByName(tracker, 'Squat');

    await tracker.addExerciseToWorkout(workout.id, squat.id);

    expect(await statesIn(tracker, workout.id)).toEqual([['Squat', 'current']]);
  });

  it('puts it just after a current Exercise with Sets, which is then done', async () => {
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
  });

  it('puts it just before a current Exercise with none, which stays to do', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat } = await repeatOfPushDay(tracker);
    const pushUp = await findExerciseByName(tracker, 'Push-up');

    await tracker.addExerciseToWorkout(repeat.id, pushUp.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Push-up', 'current'],
      ['Bench Press', 'to do'],
      ['Dip', 'to do'],
      ['Cable Fly', 'to do'],
    ]);
  });

  it('puts it at the end once none is left to do', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip, fly } = await repeatOfPushDay(tracker);
    for (const entry of [bench, dip, fly]) await tracker.endExercise(entry.id);
    const pushUp = await findExerciseByName(tracker, 'Push-up');

    await tracker.addExerciseToWorkout(repeat.id, pushUp.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'skipped'],
      ['Dip', 'skipped'],
      ['Cable Fly', 'skipped'],
      ['Push-up', 'current'],
    ]);
  });
});

describe('Doing another Exercise first', () => {
  it('leaves the one put off to do, and ending the other goes back to it', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, dip } = await repeatOfPushDay(tracker);

    await tracker.doExerciseNow(dip.id);
    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'to do'],
      ['Dip', 'current'],
      ['Cable Fly', 'to do'],
    ]);

    await tracker.logSet(dip.id, { weight: null, reps: 12 }, 'kg');
    await tracker.endExercise(dip.id);
    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'current'],
      ['Dip', 'done'],
      ['Cable Fly', 'to do'],
    ]);
  });

  it('brings a skipped Exercise back, to do it now', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    await tracker.endExercise(bench.id);

    await tracker.doExerciseNow(bench.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'current'],
      ['Dip', 'to do'],
      ['Cable Fly', 'to do'],
    ]);
  });

  it('is refused for a done Exercise, which is added again to do more', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.endExercise(bench.id);

    await expect(tracker.doExerciseNow(bench.id)).rejects.toThrow(
      "That Exercise is done: add it again to do more",
    );

    expect((await tracker.getWorkout(repeat.id))?.currentEntryId).toBe(dip.id);
  });
});

describe('Going back to the Exercise just left', () => {
  const closed = 'That Exercise is closed: a Set has been logged since';

  it('reopens it with its planned Sets, until a Set is logged for the current one', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.endExercise(bench.id);
    expect((await tracker.getWorkout(repeat.id))?.backToEntryId).toBe(bench.id);

    await tracker.goBackToExercise(bench.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'current'],
      ['Dip', 'to do'],
      ['Cable Fly', 'to do'],
    ]);
    const [benchNow] = await entriesOf(tracker, repeat.id);
    expect(benchNow.plannedSets).toHaveLength(1);

    await tracker.endExercise(bench.id);
    await tracker.logSet(dip.id, { weight: null, reps: 12 }, 'kg');
    expect((await tracker.getWorkout(repeat.id))?.backToEntryId).toBeNull();
    await expect(tracker.goBackToExercise(bench.id)).rejects.toThrow(closed);
  });

  it('takes back skipping it', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);
    await tracker.endExercise(bench.id);

    await tracker.goBackToExercise(bench.id);
    await tracker.doExerciseNow(dip.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'to do'],
      ['Dip', 'current'],
      ['Cable Fly', 'to do'],
    ]);
  });

  it('reopens the last Exercise after ending it, with none left to do', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip, fly } = await repeatOfPushDay(tracker);
    await tracker.endExercise(bench.id);
    await tracker.endExercise(dip.id);
    await tracker.logSet(fly.id, { weight: 15, reps: 12 }, 'kg');
    await tracker.endExercise(fly.id);

    await tracker.goBackToExercise(fly.id);

    expect((await tracker.getWorkout(repeat.id))?.currentEntryId).toBe(fly.id);
  });

  it('keeps a done Exercise open through any left since with no Set', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip, fly } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.endExercise(bench.id);
    await tracker.doExerciseNow(fly.id);

    await tracker.goBackToExercise(bench.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'current'],
      ['Dip', 'to do'],
      ['Cable Fly', 'to do'],
    ]);
    await expect(tracker.goBackToExercise(dip.id)).rejects.toThrow(closed);
  });
});

describe('Removing an Exercise from a Workout in progress', () => {
  it('moves on to the next one when it was current', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);

    await tracker.removeExerciseFromWorkout(bench.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Dip', 'current'],
      ['Cable Fly', 'to do'],
    ]);
  });

  it('leaves nothing to go back to when it was the one left', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.endExercise(bench.id);

    await tracker.removeExerciseFromWorkout(bench.id);

    expect(await tracker.getWorkout(repeat.id)).toMatchObject({ backToEntryId: null });
    await expect(tracker.goBackToExercise(bench.id)).rejects.toThrow('That Exercise is closed');
  });
});

describe('A done Exercise in a Workout in progress', () => {
  it('can have its Sets corrected and deleted, and is to do again with none left', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.endExercise(bench.id);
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

  it('is done again by adding the same Exercise, which joins as a second one', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.endExercise(bench.id);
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
  it('keeps the Exercises not done, in their places, skipped', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);
    await tracker.endExercise(bench.id);
    await tracker.logSet(dip.id, { weight: null, reps: 12 }, 'kg');

    await tracker.finishWorkout(repeat.id);

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'skipped'],
      ['Dip', 'done'],
      ['Cable Fly', 'skipped'],
    ]);
    expect(await tracker.getWorkout(repeat.id)).toMatchObject({
      currentEntryId: null,
      nextEntryId: null,
      backToEntryId: null,
    });
  });

  it('can still have a Set added to any Exercise from History', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, fly } = await repeatOfPushDay(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.finishWorkout(repeat.id);

    await tracker.logSet(fly.id, { weight: 15, reps: 12 }, 'kg');
    await tracker.logSet(bench.id, { weight: 60, reps: 8 }, 'kg');

    expect(await statesIn(tracker, repeat.id)).toEqual([
      ['Bench Press', 'done'],
      ['Dip', 'skipped'],
      ['Cable Fly', 'done'],
    ]);
    expect((await entriesOf(tracker, repeat.id)).map(entry => entry.sets.length)).toEqual([
      2, 0, 1,
    ]);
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
  it("isn't a session: Last time and the go-heavier hint look past it", async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    // Dip's rep range is 8 to 12, and every working Set reached 12.
    const first = await doWorkoutWithEach(tracker, ['Pull-up', 'Dip'], { weight: null, reps: 12 });
    clock.setTime('2026-11-09T18:00:00-05:00');
    const second = await tracker.startWorkout({ repeatOf: first.id });
    const [pullUp, dip] = await entriesOf(tracker, second.id);
    await tracker.logSet(pullUp.id, { weight: null, reps: 10 }, 'kg');
    await tracker.endExercise(pullUp.id);
    await tracker.endExercise(dip.id);
    await tracker.finishWorkout(second.id);
    clock.setTime('2026-11-16T18:00:00-05:00');

    const third = await tracker.startWorkout({ repeatOf: second.id });

    const [, dipNow] = await entriesOf(tracker, third.id);
    expect(dipNow.lastTime?.localDate).toBe('2026-11-02');
    expect(dipNow.readyToGoHeavier).toBe(true);
  });
});
