import { createTestDatabase } from './test-database';
import {
  clockAt,
  createCategoryCalled,
  createSplitWith,
  doCategoryWorkout,
  doWarmUpOnly,
  doWorkout,
  entriesOf,
  findExerciseByName,
  startWorkoutWithEach,
} from './test-helpers';
import { createTracker, type Tracker, type Workout } from './tracker';

// Each Exercise's name with its planned Sets, as [weight, unit, reps, W?].
function planOf(workout: Workout | undefined) {
  return workout?.entries.map(entry => [
    entry.exercise.name,
    entry.plannedSets.map(set => [set.weight, set.weightUnit, set.reps, set.isWarmUp]),
  ]);
}

// A finished Workout of Bench Press then Dip, a few Sets each.
async function pushDay(tracker: Tracker) {
  const { workout, entries } = await startWorkoutWithEach(tracker, ['Bench Press', 'Dip']);
  await tracker.logSet(entries[0].id, { weight: 60, reps: 10 }, 'kg');
  await tracker.logSet(entries[0].id, { weight: 62.5, reps: 8 }, 'kg');
  await tracker.endExercise(entries[0].id);
  await tracker.logSet(entries[1].id, { weight: null, reps: 12 }, 'kg');
  await tracker.finishWorkout(workout.id);
  return workout;
}

describe('Repeating a Workout', () => {
  // The weight and reps they're planned at are in best-sets.test.ts.
  it('starts with the same Exercises in order, as many Sets planned as were logged', async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await pushDay(tracker);

    const repeat = await tracker.startWorkout({ repeatOf: done.id });

    const started = await tracker.getWorkout(repeat.id);
    expect(started?.finishedAt).toBeNull();
    expect(started?.entries.map(entry => entry.sets.length)).toEqual([0, 0]);
    expect(planOf(started)).toEqual([
      [
        'Bench Press',
        [
          [62.5, 'kg', 8, false],
          [62.5, 'kg', 8, false],
        ],
      ],
      ['Dip', [[null, 'kg', 12, false]]],
    ]);
  });

  it('plans a warm-up as a warm-up, and confirming it logs one', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Squat']);
    await tracker.logSet(entries[0].id, { weight: 40, reps: 10, isWarmUp: true }, 'kg');
    await tracker.logSet(entries[0].id, { weight: 100, reps: 5 }, 'kg');
    await tracker.finishWorkout(workout.id);

    const repeat = await tracker.startWorkout({ repeatOf: workout.id });

    const [entry] = await entriesOf(tracker, repeat.id);
    expect(entry.plannedSets.map(set => set.isWarmUp)).toEqual([true, false]);
    await tracker.confirmPlannedSet(entry.plannedSets[0].id, { weight: 40, reps: 10 });
    await tracker.confirmPlannedSet(entry.plannedSets[1].id, { weight: 100, reps: 5 });
    const [confirmed] = await entriesOf(tracker, repeat.id);
    expect(confirmed.sets.map(set => [set.weight, set.isWarmUp])).toEqual([
      [40, true],
      [100, false],
    ]);
  });

  it("keeps each Set's unit, and a bodyweight Set's added or assisted weight, as it was done", async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.setDisplayUnit('kg');
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Bench Press', 'Pull-up']);
    await tracker.logSet(entries[0].id, { weight: 135, reps: 8 }, 'lb');
    await tracker.endExercise(entries[0].id);
    // Never done for 6 reps, so with no best Set to go by.
    await tracker.logSet(entries[1].id, { weight: 10, reps: 3 }, 'kg');
    await tracker.logSet(entries[1].id, { weight: -20, reps: 5 }, 'lb');
    await tracker.finishWorkout(workout.id);

    const repeat = await tracker.startWorkout({ repeatOf: workout.id });

    expect(planOf(await tracker.getWorkout(repeat.id))).toEqual([
      ['Bench Press', [[135, 'lb', 8, false]]],
      [
        'Pull-up',
        [
          [10, 'kg', 3, false],
          [-20, 'lb', 5, false],
        ],
      ],
    ]);
  });

  it('leaves out an Exercise nothing was logged for, as finishing did', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Bench Press', 'Dip']);
    await tracker.logSet(entries[0].id, { weight: 60, reps: 10 }, 'kg');
    await tracker.finishWorkout(workout.id);

    const repeat = await tracker.startWorkout({ repeatOf: workout.id });

    expect(planOf(await tracker.getWorkout(repeat.id))).toEqual([
      ['Bench Press', [[60, 'kg', 10, false]]],
    ]);
  });

  // An Exercise with no Set in a finished Workout is one added from History
  // since, as finishing leaves out those with none.
  it('plans an Exercise with no Set from the last Workout it was done in, its warm-up included', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const { workout: first, entries } = await startWorkoutWithEach(tracker, ['Bench Press', 'Dip']);
    await tracker.logSet(entries[0].id, { weight: 60, reps: 10 }, 'kg');
    await tracker.endExercise(entries[0].id);
    await tracker.logSet(entries[1].id, { weight: null, reps: 8, isWarmUp: true }, 'kg');
    await tracker.logSet(entries[1].id, { weight: 10, reps: 12 }, 'kg');
    await tracker.finishWorkout(first.id);
    clock.setTime('2026-11-09T18:00:00-05:00');
    const second = await tracker.startWorkout({ repeatOf: first.id });
    const [bench, dip] = await entriesOf(tracker, second.id);
    await tracker.confirmPlannedSet(bench.plannedSets[0].id, { weight: 62.5, reps: 10 });
    await tracker.endExercise(bench.id);
    // Dip is reached but left with no Set.
    expect((await tracker.getWorkout(second.id))?.currentEntryId).toBe(dip.id);
    await tracker.finishWorkout(second.id);
    await tracker.addExerciseToWorkout(second.id, dip.exercise.id);
    clock.setTime('2026-11-16T18:00:00-05:00');

    const third = await tracker.startWorkout({ repeatOf: second.id });

    expect(planOf(await tracker.getWorkout(third.id))).toEqual([
      ['Bench Press', [[62.5, 'kg', 10, false]]],
      [
        'Dip',
        [
          [null, 'kg', 8, true],
          [10, 'kg', 12, false],
        ],
      ],
    ]);
  });

  it('plans one only warmed up that day the same, from the last Workout with a working Set', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    await doWorkout(tracker, 'Squat', [
      { weight: 60, reps: 10, isWarmUp: true },
      { weight: 100, reps: 8 },
      { weight: 100, reps: 7 },
    ]);
    clock.setTime('2026-11-09T18:00:00-05:00');
    await doWarmUpOnly(tracker, 'Squat', { weight: 50, reps: 10 });
    clock.setTime('2026-11-16T18:00:00-05:00');
    const warmedUp = await doWarmUpOnly(tracker, 'Squat', { weight: 40, reps: 12 });

    const repeat = await tracker.startWorkout({ repeatOf: warmedUp.id });

    expect(planOf(await tracker.getWorkout(repeat.id))).toEqual([
      [
        'Squat',
        [
          [60, 'kg', 10, true],
          [100, 'kg', 8, false],
          [100, 'kg', 8, false],
        ],
      ],
    ]);
  });

  it('plans nothing, not even its warm-up, for an Exercise only ever warmed up', async () => {
    const tracker = createTracker(createTestDatabase());
    const warmedUp = await doWarmUpOnly(tracker, 'Squat', { weight: 40, reps: 12 });

    const repeat = await tracker.startWorkout({ repeatOf: warmedUp.id });

    expect(planOf(await tracker.getWorkout(repeat.id))).toEqual([['Squat', []]]);
  });

  it('plans nothing for an entry with no working Set when its Exercise was done elsewhere in it', async () => {
    const tracker = createTracker(createTestDatabase());
    const bench = await findExerciseByName(tracker, 'Bench Press');
    const done = await tracker.startWorkout();
    const main = await tracker.addExerciseToWorkout(done.id, bench.id);
    await tracker.logSet(main.id, { weight: 100, reps: 5 }, 'kg');
    await tracker.endExercise(main.id);
    await tracker.finishWorkout(done.id);
    await tracker.addExerciseToWorkout(done.id, bench.id);
    const warmedUp = await tracker.addExerciseToWorkout(done.id, bench.id);
    await tracker.logSet(warmedUp.id, { weight: 40, reps: 10, isWarmUp: true }, 'kg');

    const repeat = await tracker.startWorkout({ repeatOf: done.id });

    expect(planOf(await tracker.getWorkout(repeat.id))).toEqual([
      ['Bench Press', [[100, 'kg', 5, false]]],
      ['Bench Press', []],
      ['Bench Press', []],
    ]);
  });

  it('plans each entry of an Exercise with no Set from its own place in the last Workout', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const [bench, dip] = await Promise.all(
      ['Bench Press', 'Dip'].map(name => findExerciseByName(tracker, name)),
    );
    const first = await tracker.startWorkout();
    const main = await tracker.addExerciseToWorkout(first.id, bench.id);
    await tracker.logSet(main.id, { weight: 100, reps: 5 }, 'kg');
    const finisher = await tracker.addExerciseToWorkout(first.id, bench.id);
    await tracker.logSet(finisher.id, { weight: 60, reps: 4 }, 'kg');
    await tracker.finishWorkout(first.id);
    clock.setTime('2026-11-09T18:00:00-05:00');
    const second = await tracker.startWorkout();
    const dips = await tracker.addExerciseToWorkout(second.id, dip.id);
    await tracker.logSet(dips.id, { weight: null, reps: 10 }, 'kg');
    await tracker.finishWorkout(second.id);
    await tracker.addExerciseToWorkout(second.id, bench.id);
    await tracker.addExerciseToWorkout(second.id, bench.id);
    clock.setTime('2026-11-16T18:00:00-05:00');

    const third = await tracker.startWorkout({ repeatOf: second.id });

    expect(planOf(await tracker.getWorkout(third.id))).toEqual([
      ['Dip', [[null, 'kg', 10, false]]],
      ['Bench Press', [[100, 'kg', 5, false]]],
      ['Bench Press', [[60, 'kg', 4, false]]],
    ]);
  });

  it('looks past an entry only warmed up in that last Workout, to the one done there', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const bench = await findExerciseByName(tracker, 'Bench Press');
    const first = await tracker.startWorkout();
    const warmedUp = await tracker.addExerciseToWorkout(first.id, bench.id);
    await tracker.logSet(warmedUp.id, { weight: 40, reps: 10 }, 'kg');
    const main = await tracker.addExerciseToWorkout(first.id, bench.id);
    await tracker.logSet(main.id, { weight: 60, reps: 8 }, 'kg');
    await tracker.finishWorkout(first.id);
    const [{ sets }] = await entriesOf(tracker, first.id);
    await tracker.editSet(sets[0].id, { weight: 40, reps: 10, isWarmUp: true });
    clock.setTime('2026-11-09T18:00:00-05:00');
    const second = await doWorkout(tracker, 'Squat', [{ weight: 100, reps: 8 }]);
    await tracker.addExerciseToWorkout(second.id, bench.id);

    const third = await tracker.startWorkout({ repeatOf: second.id });

    expect(planOf(await tracker.getWorkout(third.id))).toEqual([
      ['Squat', [[100, 'kg', 8, false]]],
      ['Bench Press', [[60, 'kg', 8, false]]],
    ]);
  });

  it('leaves out Sets deleted and Exercises removed from the Workout since', async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await pushDay(tracker);
    const [bench, dip] = await entriesOf(tracker, done.id);
    await tracker.deleteSet(bench.sets[0].id);
    await tracker.removeExerciseFromWorkout(dip.id);

    const repeat = await tracker.startWorkout({ repeatOf: done.id });

    expect(planOf(await tracker.getWorkout(repeat.id))).toEqual([
      ['Bench Press', [[62.5, 'kg', 8, false]]],
    ]);
  });

  it("has the Sets of the Workout picked, not of the Exercise's latest session", async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const earlier = await doWorkout(tracker, 'Bench Press', [
      { weight: 60, reps: 10 },
      { weight: 60, reps: 10 },
    ]);
    clock.setTime('2026-11-09T18:00:00-05:00');
    await doWorkout(tracker, 'Bench Press', [{ weight: 70, reps: 5 }]);
    clock.setTime('2026-11-16T18:00:00-05:00');

    const repeat = await tracker.startWorkout({ repeatOf: earlier.id });

    const [entry] = await entriesOf(tracker, repeat.id);
    expect(entry.plannedSets.map(set => [set.weight, set.reps])).toEqual([
      [60, 10],
      [60, 10],
    ]);
    expect(entry.lastTime?.sets.map(set => [set.weight, set.reps])).toEqual([[70, 5]]);
  });

  it('is a copy: changing it never changes the Workout it came from', async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await pushDay(tracker);
    const before = await tracker.getWorkout(done.id);

    const repeat = await tracker.startWorkout({ repeatOf: done.id });
    const [bench, dip] = await entriesOf(tracker, repeat.id);
    await tracker.confirmPlannedSet(bench.plannedSets[0].id, { weight: 65, reps: 10 });
    await tracker.removeExerciseFromWorkout(dip.id);
    const squat = await findExerciseByName(tracker, 'Squat');
    await tracker.addExerciseToWorkout(repeat.id, squat.id);
    await tracker.finishWorkout(repeat.id);

    expect(await tracker.getWorkout(done.id)).toEqual(before);
  });

  it('starts today, in progress and not backfilled', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const done = await pushDay(tracker);
    clock.setTime('2026-11-16T07:30:00-05:00');

    const repeat = await tracker.startWorkout({ repeatOf: done.id });

    expect(await tracker.getWorkoutInProgress()).toMatchObject({
      id: repeat.id,
      localDate: '2026-11-16',
      isBackfilled: false,
      restEndsAt: null,
    });
  });

  it('only repeats a finished Workout', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout } = await startWorkoutWithEach(tracker, ['Bench Press']);

    await expect(tracker.startWorkout({ repeatOf: workout.id })).rejects.toThrow(
      'No such finished Workout',
    );
    await expect(tracker.startWorkout({ repeatOf: 'no-such-workout' })).rejects.toThrow(
      'No such finished Workout',
    );
  });

  it('is refused while another Workout is in progress', async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await pushDay(tracker);
    await tracker.startWorkout();

    await expect(tracker.startWorkout({ repeatOf: done.id })).rejects.toThrow(
      'A Workout is already in progress',
    );
  });

  it('is refused onto a past date', async () => {
    const clock = clockAt('2026-11-16T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const done = await pushDay(tracker);

    await expect(
      tracker.startWorkout({ repeatOf: done.id, localDate: '2026-11-10' }),
    ).rejects.toThrow('A Workout is repeated onto today, on its own');
  });

  it('stays in the Category of the Workout it repeats, counting toward the Split as that does', async () => {
    const tracker = createTracker(createTestDatabase());
    const { split, categories } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull']);
    await tracker.setActiveSplit(split.id);
    const { workout: push } = await doCategoryWorkout(tracker, categories[0].id);
    await doCategoryWorkout(tracker, categories[1].id);
    expect((await tracker.getNextUp())?.name).toBe('Push');

    const repeat = await tracker.startWorkout({ repeatOf: push.id });

    const started = await tracker.getWorkout(repeat.id);
    expect(started).toMatchObject({ categoryId: categories[0].id, categoryName: 'Push' });
    await tracker.confirmPlannedSet(started!.entries[0].plannedSets[0].id, {
      weight: 60,
      reps: 10,
    });
    await tracker.finishWorkout(repeat.id);
    expect((await tracker.getNextUp())?.name).toBe('Pull');
  });

  it('is in no Category when the Workout it repeats has none', async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await pushDay(tracker);

    const repeat = await tracker.startWorkout({ repeatOf: done.id });

    expect(await tracker.getWorkout(repeat.id)).toMatchObject({
      categoryId: null,
      categoryName: null,
    });
  });
});
