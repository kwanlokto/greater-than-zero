import { createTestDatabase } from './test-database';
import {
  clockAt,
  doWorkout,
  entriesOf,
  entryToLog,
  findExerciseByName,
  setsOf,
  startWorkoutWith,
  startWorkoutWithEach,
} from './test-helpers';
import { canWarmUp, createTracker, type SetValues, type Tracker } from './tracker';

const warmUp = (weight: number | null, reps: number): SetValues => ({
  weight,
  reps,
  isWarmUp: true,
});

// Each Set's weight and reps, with "warm-up" on a warm-up.
function described(sets: { weight: number | null; reps: number; isWarmUp: boolean }[]) {
  return sets.map(set => `${set.weight}×${set.reps}${set.isWarmUp ? ' warm-up' : ''}`);
}

// What a Workout's first Exercise has logged and planned.
async function firstOf(tracker: Tracker, workoutId: string) {
  const [entry] = await entriesOf(tracker, workoutId);
  return {
    logged: described(entry.sets),
    planned: described(entry.plannedSets),
    underWay: entry.warmUpUnderWay,
  };
}

// A repeat, in progress, of a Workout with these Sets of Bench Press.
async function repeatOfBench(tracker: Tracker, loggedSets: SetValues[]) {
  const done = await doWorkout(tracker, 'Bench Press', loggedSets);
  const workout = await tracker.startWorkout({ repeatOf: done.id });
  const [bench] = await entriesOf(tracker, workout.id);
  return { workout, bench };
}

const twoSets = [
  { weight: 80, reps: 8 },
  { weight: 80, reps: 8 },
];

describe('Warm-ups', () => {
  it('go ahead of the planned Sets without using one up, one after another', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await repeatOfBench(tracker, twoSets);

    await tracker.startWarmUp(bench.id);
    expect(await firstOf(tracker, workout.id)).toEqual({
      logged: [],
      planned: ['80×8', '80×8'],
      underWay: true,
    });
    await tracker.logSet(bench.id, warmUp(40, 10), 'kg');
    expect((await firstOf(tracker, workout.id)).underWay).toBe(false);
    await tracker.startWarmUp(bench.id);
    await tracker.logSet(bench.id, warmUp(55, 5), 'kg');

    expect(await firstOf(tracker, workout.id)).toEqual({
      logged: ['40×10 warm-up', '55×5 warm-up'],
      planned: ['80×8', '80×8'],
      underWay: false,
    });
  });

  it('once started, stay under way after Notch is closed, until one is logged', async () => {
    const db = createTestDatabase();
    const tracker = createTracker(db);
    const { workout, bench } = await repeatOfBench(tracker, twoSets);
    await tracker.startWarmUp(bench.id);

    const reopened = createTracker(db);

    expect((await firstOf(reopened, workout.id)).underWay).toBe(true);
    await reopened.logSet(bench.id, warmUp(40, 10), 'kg');
    expect((await firstOf(reopened, workout.id)).underWay).toBe(false);
  });

  it('once started, end when another Exercise is current, and stay ended back on it', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Bench Press']);
    const [bench] = entries;
    const row = await findExerciseByName(tracker, 'Barbell Row');
    const { id: rowId } = await tracker.supersetWith(bench.id, { exerciseId: row.id });
    const underWay = async () =>
      (await entriesOf(tracker, workout.id)).map(entry => entry.warmUpUnderWay);
    await tracker.startWarmUp(bench.id);
    expect(await underWay()).toEqual([true, false]);

    await tracker.goToExercise(rowId);
    expect(await underWay()).toEqual([false, false]);
    await tracker.goToExercise(bench.id);

    expect(await underWay()).toEqual([false, false]);
  });

  it('once started, can be cancelled, leaving the plan and the rest as they were', async () => {
    const clock = clockAt('2026-12-27T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const { workout, bench } = await repeatOfBench(tracker, twoSets);
    await tracker.startWarmUp(bench.id);
    await tracker.logSet(bench.id, warmUp(40, 10), 'kg');
    clock.setTime('2026-12-27T18:01:00-05:00');
    await tracker.startWarmUp(bench.id);

    await tracker.cancelWarmUp(bench.id);

    expect(await firstOf(tracker, workout.id)).toEqual({
      logged: ['40×10 warm-up'],
      planned: ['80×8', '80×8'],
      underWay: false,
    });
    expect((await tracker.getWorkout(workout.id))?.restEndsAt).toEqual(
      new Date('2026-12-27T18:02:00-05:00'),
    );
    // Nothing left to cancel: the next planned Set is a working one.
    await tracker.cancelWarmUp(bench.id);
    expect((await firstOf(tracker, workout.id)).planned).toEqual(['80×8', '80×8']);
  });

  it('planned, are dropped one at a time by Cancel warm-up, the plan going on', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await repeatOfBench(tracker, [
      warmUp(40, 10),
      warmUp(60, 5),
      { weight: 80, reps: 8 },
    ]);

    await tracker.cancelWarmUp(bench.id);
    expect((await firstOf(tracker, workout.id)).planned).toEqual(['60×5 warm-up', '80×8']);
    // One started goes ahead of those planned, and is the one cancelled.
    await tracker.startWarmUp(bench.id);
    await tracker.cancelWarmUp(bench.id);
    expect((await firstOf(tracker, workout.id)).planned).toEqual(['60×5 warm-up', '80×8']);
    await tracker.cancelWarmUp(bench.id);

    expect(await firstOf(tracker, workout.id)).toEqual({
      logged: [],
      planned: ['80×8'],
      underWay: false,
    });
  });

  it('come only before the first working Set', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await repeatOfBench(tracker, twoSets);
    const canStart = async () => canWarmUp(await entryToLog(tracker, workout.id, bench.id));
    await tracker.logSet(bench.id, warmUp(40, 10), 'kg');
    expect(await canStart()).toBe(true);
    await tracker.confirmPlannedSet(bench.plannedSets[0].id, { weight: 80, reps: 8 });

    expect(await canStart()).toBe(false);
    await expect(tracker.startWarmUp(bench.id)).rejects.toThrow(
      'A warm-up comes before the first working set',
    );

    // Until it's deleted again.
    const [, working] = await setsOf(tracker, workout.id);
    await tracker.deleteSet(working.id);
    expect(await canStart()).toBe(true);
    await tracker.startWarmUp(bench.id);
  });

  it('are started and cancelled only for the current Exercise', async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await startWorkoutWithEach(tracker, ['Bench Press', 'Dip']);
    await tracker.logSet(done.entries[0].id, { weight: 80, reps: 8 }, 'kg');
    await tracker.endExercise(done.entries[0].id);
    await tracker.logSet(done.entries[1].id, warmUp(null, 5), 'kg');
    await tracker.logSet(done.entries[1].id, { weight: null, reps: 10 }, 'kg');
    await tracker.finishWorkout(done.workout.id);
    const repeat = await tracker.startWorkout({ repeatOf: done.workout.id });
    const [, dip] = await entriesOf(tracker, repeat.id);

    await expect(tracker.startWarmUp(dip.id)).rejects.toThrow(
      'A Set can only be logged for the current Exercise',
    );
    await expect(tracker.cancelWarmUp(dip.id)).rejects.toThrow(
      "Only the current Exercise's planned warm-ups can be cancelled",
    );
  });

  it("aren't started or cancelled in a finished Workout", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, warmUp(40, 10), 'kg');
    await tracker.logSet(entry.id, { weight: 80, reps: 8 }, 'kg');
    await tracker.finishWorkout(workout.id);

    for (const command of [tracker.startWarmUp, tracker.cancelWarmUp]) {
      await expect(command(entry.id)).rejects.toThrow('No such Exercise in a Workout in progress');
    }
  });

  it("aren't for an Interval block's Exercises", async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await tracker.startWorkout();
    const burpee = await findExerciseByName(tracker, 'Burpee');
    await tracker.addIntervalBlock(workout.id, {
      settings: { format: 'amrap', lengthSeconds: 600 },
      exercises: [{ exerciseId: burpee.id, weight: null, weightUnit: 'kg', targetReps: 10 }],
    });
    const [entry] = await entriesOf(tracker, workout.id);

    await expect(tracker.startWarmUp(entry.id)).rejects.toThrow(
      "An interval block's exercises take no sets",
    );
  });

  it('keep the turn in a Superset, and start a rest as any Set does', async () => {
    const clock = clockAt('2026-12-27T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const { workout, entry: bench } = await startWorkoutWith(tracker, 'Bench Press');
    const row = await findExerciseByName(tracker, 'Barbell Row');
    await tracker.supersetWith(bench.id, { exerciseId: row.id });

    await tracker.startWarmUp(bench.id);
    await tracker.logSet(bench.id, warmUp(40, 10), 'kg');

    const read = await tracker.getWorkout(workout.id);
    expect(read?.currentEntryId).toBe(bench.id);
    expect(read?.restEndsAt).toEqual(new Date('2026-12-27T18:02:00-05:00'));
  });

  it('once started, end with any other Set logged instead', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await repeatOfBench(tracker, twoSets);
    await tracker.startWarmUp(bench.id);

    await tracker.confirmPlannedSet(bench.plannedSets[0].id, { weight: 80, reps: 8 });

    expect(await firstOf(tracker, workout.id)).toEqual({
      logged: ['80×8'],
      planned: ['80×8'],
      underWay: false,
    });
  });
});

describe('The weight a warm-up works up to', () => {
  // What a warm-up of the Workout's first Exercise works up to, by the read.
  async function worksUpTo(tracker: Tracker, workoutId: string) {
    const [entry] = await entriesOf(tracker, workoutId);
    return entry.warmsUpTo && [entry.warmsUpTo.weight, entry.warmsUpTo.weightUnit];
  }

  it('is that of the first working Set planned, in its unit', async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.setDisplayUnit('kg');
    const { workout: done, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, warmUp(95, 10), 'lb');
    await tracker.logSet(entry.id, { weight: 185, reps: 8 }, 'lb');
    await tracker.finishWorkout(done.id);

    const repeat = await tracker.startWorkout({ repeatOf: done.id });

    expect(await worksUpTo(tracker, repeat.id)).toEqual([185, 'lb']);
  });

  it('is the best ever done with none planned', async () => {
    const tracker = createTracker(createTestDatabase());
    await doWorkout(tracker, 'Bench Press', [
      { weight: 80, reps: 8 },
      { weight: 90, reps: 3 },
    ]);

    const { workout } = await startWorkoutWith(tracker, 'Bench Press');

    expect(await worksUpTo(tracker, workout.id)).toEqual([80, 'kg']);
  });

  it('is nothing with neither, once a working Set is logged, or in a finished Workout', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    expect(await worksUpTo(tracker, workout.id)).toBeNull();
    await tracker.logSet(entry.id, { weight: 80, reps: 8 }, 'kg');
    await tracker.finishWorkout(workout.id);
    expect(await worksUpTo(tracker, workout.id)).toBeNull();

    const again = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(again.entry.id, { weight: 80, reps: 8 }, 'kg');

    expect(await worksUpTo(tracker, again.workout.id)).toBeNull();
  });

  it('is nothing for a bodyweight Exercise, whose added weight says little of the load', async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await doWorkout(tracker, 'Pull-up', [{ weight: 20, reps: 8 }]);

    const repeat = await tracker.startWorkout({ repeatOf: done.id });

    expect(await worksUpTo(tracker, repeat.id)).toBeNull();
  });
});
