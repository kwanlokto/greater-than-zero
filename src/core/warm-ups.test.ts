import { eq } from 'drizzle-orm';

import { sets } from './schema';
import { createTestDatabase } from './test-database';
import {
  clockAt,
  doWorkout,
  entriesOf,
  entryToLog,
  findExerciseByName,
  logDrop,
  setsOf,
  startWorkoutWith,
  startWorkoutWithEach,
} from './test-helpers';
import {
  canAddWarmUp,
  canWarmUp,
  createTracker,
  problemWithWarmUpMark,
  type SetValues,
  type Tracker,
  type WeightUnit,
} from './tracker';

const onlyOne = 'An exercise has only one warm-up';
const comesFirst = 'A warm-up comes before the first working set';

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

describe('A warm-up', () => {
  it('goes ahead of the planned Sets without using one up, and is the only one', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await repeatOfBench(tracker, twoSets);

    await tracker.startWarmUp(bench.id);
    expect(await firstOf(tracker, workout.id)).toEqual({
      logged: [],
      planned: ['80×8', '80×8'],
      underWay: true,
    });
    await tracker.logSet(bench.id, warmUp(40, 10), 'kg');

    const warmedUp = { logged: ['40×10 warm-up'], planned: ['80×8', '80×8'], underWay: false };
    expect(await firstOf(tracker, workout.id)).toEqual(warmedUp);
    expect(canWarmUp(await entryToLog(tracker, workout.id, bench.id))).toBe(false);
    await expect(tracker.startWarmUp(bench.id)).rejects.toThrow(onlyOne);
    await expect(tracker.logSet(bench.id, warmUp(55, 5), 'kg')).rejects.toThrow(onlyOne);
    expect(await firstOf(tracker, workout.id)).toEqual(warmedUp);
  });

  it('once started, stays under way after Notch is closed, until it is logged', async () => {
    const db = createTestDatabase();
    const tracker = createTracker(db);
    const { workout, bench } = await repeatOfBench(tracker, twoSets);
    await tracker.startWarmUp(bench.id);

    const reopened = createTracker(db);

    expect((await firstOf(reopened, workout.id)).underWay).toBe(true);
    await reopened.logSet(bench.id, warmUp(40, 10), 'kg');
    expect((await firstOf(reopened, workout.id)).underWay).toBe(false);
  });

  it('once started, ends when another Exercise is current, and stays ended back on it', async () => {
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
    const done = await startWorkoutWithEach(tracker, ['Bench Press', 'Squat']);
    for (const { id } of done.entries) {
      await tracker.logSet(id, { weight: 80, reps: 8 }, 'kg');
      await tracker.endExercise(id);
    }
    await tracker.finishWorkout(done.workout.id);
    const { id } = await tracker.startWorkout({ repeatOf: done.workout.id });
    const [bench, squat] = await entriesOf(tracker, id);
    await tracker.confirmPlannedSet(bench.plannedSets[0].id, { weight: 80, reps: 8 });
    await tracker.endExercise(bench.id);
    clock.setTime('2026-12-27T18:01:00-05:00');
    await tracker.startWarmUp(squat.id);

    await tracker.cancelWarmUp(squat.id);

    const after = await entryToLog(tracker, id, squat.id);
    expect([described(after.plannedSets), after.warmUpUnderWay]).toEqual([['80×8'], false]);
    expect((await tracker.getWorkout(id))?.restEndsAt).toEqual(
      new Date('2026-12-27T18:02:00-05:00'),
    );
    // Nothing left to cancel, and it can still be started.
    await tracker.cancelWarmUp(squat.id);
    expect(canWarmUp(await entryToLog(tracker, id, squat.id))).toBe(true);
  });

  it('that is planned leaves no room for another until Cancel warm-up drops it', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await repeatOfBench(tracker, [
      warmUp(40, 10),
      { weight: 80, reps: 8 },
    ]);
    const canStart = async () => canWarmUp(await entryToLog(tracker, workout.id, bench.id));
    expect((await firstOf(tracker, workout.id)).planned).toEqual(['40×10 warm-up', '80×8']);
    expect(await canStart()).toBe(false);
    await expect(tracker.startWarmUp(bench.id)).rejects.toThrow(onlyOne);
    await expect(tracker.logSet(bench.id, warmUp(40, 10), 'kg')).rejects.toThrow(onlyOne);

    await tracker.cancelWarmUp(bench.id);

    expect(await firstOf(tracker, workout.id)).toEqual({
      logged: [],
      planned: ['80×8'],
      underWay: false,
    });
    expect(await canStart()).toBe(true);
    // The next planned Set is a working one, which Cancel warm-up leaves.
    await tracker.cancelWarmUp(bench.id);
    expect((await firstOf(tracker, workout.id)).planned).toEqual(['80×8']);
  });

  it('comes only before the first Set, and can be done again once deleted', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await repeatOfBench(tracker, twoSets);
    const canStart = async () => canWarmUp(await entryToLog(tracker, workout.id, bench.id));
    await tracker.confirmPlannedSet(bench.plannedSets[0].id, { weight: 80, reps: 8 });

    expect(await canStart()).toBe(false);
    await expect(tracker.startWarmUp(bench.id)).rejects.toThrow(comesFirst);
    await expect(tracker.logSet(bench.id, warmUp(40, 10), 'kg')).rejects.toThrow(comesFirst);

    // Until that's deleted again.
    const [working] = await setsOf(tracker, workout.id);
    await tracker.deleteSet(working.id);
    expect(await canStart()).toBe(true);
    await tracker.startWarmUp(bench.id);
    await tracker.logSet(bench.id, warmUp(40, 10), 'kg');
    const [mistake] = await setsOf(tracker, workout.id);
    await tracker.deleteSet(mistake.id);
    await tracker.startWarmUp(bench.id);
    await tracker.logSet(bench.id, warmUp(45, 10), 'kg');
    await tracker.confirmPlannedSet(bench.plannedSets[1].id, { weight: 80, reps: 7 });

    expect((await firstOf(tracker, workout.id)).logged).toEqual(['45×10 warm-up', '80×7']);
  });

  it('is deleted on its own, leaving a drop right after it whose Set is gone', async () => {
    const db = createTestDatabase();
    const tracker = createTracker(db);
    const { id } = await doWorkout(tracker, 'Bench Press', [warmUp(40, 10), ...twoSets]);
    const [first, second] = await setsOf(tracker, id);
    // As an older app could leave it, the Set it dropped from deleted.
    db.update(sets).set({ isDrop: true }).where(eq(sets.id, second.id)).run();

    await tracker.deleteSet(first.id);

    expect((await firstOf(tracker, id)).logged).toEqual(['80×8', '80×8']);
  });

  it("can't be a planned working Set marked as one, once there is a Set before it", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await repeatOfBench(tracker, twoSets);
    const [first, second] = bench.plannedSets;
    await tracker.confirmPlannedSet(first.id, warmUp(40, 10));

    await expect(tracker.confirmPlannedSet(second.id, warmUp(55, 5))).rejects.toThrow(onlyOne);

    // Refused whole, so the planned Set is still there.
    expect(await firstOf(tracker, workout.id)).toEqual({
      logged: ['40×10 warm-up'],
      planned: ['80×8'],
      underWay: false,
    });
  });

  it('is started and cancelled only for the current Exercise', async () => {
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
      "Only the current Exercise's planned warm-up can be cancelled",
    );
  });

  it("isn't started or cancelled in a finished Workout", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, warmUp(40, 10), 'kg');
    await tracker.logSet(entry.id, { weight: 80, reps: 8 }, 'kg');
    await tracker.finishWorkout(workout.id);

    for (const command of [tracker.startWarmUp, tracker.cancelWarmUp]) {
      await expect(command(entry.id)).rejects.toThrow('No such Exercise in a Workout in progress');
    }
  });

  it("isn't for an Interval block's Exercises", async () => {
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

  it('keeps the turn in a Superset, and starts a rest as any Set does', async () => {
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

  it('once started, ends with any other Set logged instead', async () => {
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

  it("is each Exercise's own, in a Superset and for one in the Workout twice", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry: bench } = await startWorkoutWith(tracker, 'Bench Press');
    const row = await findExerciseByName(tracker, 'Barbell Row');
    const { id: rowId } = await tracker.supersetWith(bench.id, { exerciseId: row.id });
    const benchPress = await findExerciseByName(tracker, 'Bench Press');

    await tracker.logSet(bench.id, warmUp(40, 10), 'kg');
    await tracker.logSet(bench.id, { weight: 80, reps: 8 }, 'kg');
    await tracker.logSet(rowId, warmUp(30, 10), 'kg');
    await tracker.logSet(rowId, { weight: 60, reps: 8 }, 'kg');
    const { id: again } = await tracker.addExerciseToWorkout(workout.id, benchPress.id);
    await tracker.logSet(again, warmUp(50, 5), 'kg');

    const entries = await entriesOf(tracker, workout.id);
    expect(entries.map(entry => [entry.exercise.name, described(entry.sets)])).toEqual([
      ['Bench Press', ['40×10 warm-up', '80×8']],
      ['Barbell Row', ['30×10 warm-up', '60×8']],
      ['Bench Press', ['50×5 warm-up']],
    ]);
  });
});

describe('Marking a logged Set as the warm-up', () => {
  // Marks one of a Workout's first Exercise's Sets as a warm-up, its numbers as
  // they were, checking the screen would have been told the same.
  async function mark(tracker: Tracker, workoutId: string, index: number) {
    const [entry] = await entriesOf(tracker, workoutId);
    const { id, weight, reps } = entry.sets[index];
    const problem = problemWithWarmUpMark(entry, id);
    const marking = tracker.editSet(id, { weight, reps, isWarmUp: true });
    if (problem === undefined) await marking;
    else await expect(marking).rejects.toThrow(problem);
    return problem;
  }

  it('is for the first Set, while there is no other warm-up', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    for (const weight of [40, 60, 80]) await tracker.logSet(entry.id, { weight, reps: 8 }, 'kg');
    expect(await mark(tracker, workout.id, 1)).toBe(comesFirst);

    expect(await mark(tracker, workout.id, 0)).toBeUndefined();

    expect(await mark(tracker, workout.id, 1)).toBe(onlyOne);
    expect((await firstOf(tracker, workout.id)).logged).toEqual(['40×8 warm-up', '60×8', '80×8']);
  });

  it('can be taken back, and its numbers corrected as a warm-up', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await doWorkout(tracker, 'Bench Press', [warmUp(40, 10), ...twoSets]);
    const [{ id }] = await setsOf(tracker, workout.id);

    await tracker.editSet(id, warmUp(45, 8));
    expect((await firstOf(tracker, workout.id)).logged[0]).toBe('45×8 warm-up');
    await tracker.editSet(id, { weight: 45, reps: 8, isWarmUp: false });

    expect((await firstOf(tracker, workout.id)).logged).toEqual(['45×8', '80×8', '80×8']);
    expect(await mark(tracker, workout.id, 0)).toBeUndefined();
  });

  it('puts one taken back where it was logged, after any drops of the Set before it', async () => {
    const clock = clockAt('2026-12-28T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 80, reps: 8 }, 'kg');
    await logDrop(tracker, entry.id, { weight: 60, reps: 8 });
    await tracker.finishWorkout(workout.id);
    // Added from History as a warm-up, by mistake.
    clock.setTime('2026-12-28T20:00:00-05:00');
    await tracker.logSet(entry.id, warmUp(75, 6), 'kg');
    const [added] = await setsOf(tracker, workout.id);

    await tracker.editSet(added.id, { weight: 75, reps: 6, isWarmUp: false });

    expect((await firstOf(tracker, workout.id)).logged).toEqual(['80×8', '60×8', '75×6']);
    clock.setTime('2026-12-28T20:01:00-05:00');
    await tracker.logSet(entry.id, warmUp(40, 10), 'kg');
    await tracker.logSet(entry.id, { weight: 75, reps: 5 }, 'kg');
    expect((await firstOf(tracker, workout.id)).logged).toEqual([
      '40×10 warm-up',
      '80×8',
      '60×8',
      '75×6',
      '75×5',
    ]);
  });

  it('is never for a drop, nor for a Set with drops, logged, under way or planned', async () => {
    const tracker = createTracker(createTestDatabase());
    const hasDrops = "A set with drop sets can't be a warm-up";
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await tracker.startDropSet(entry.id);
    expect(await mark(tracker, workout.id, 0)).toBe(hasDrops);
    await tracker.logSet(entry.id, { weight: 80, reps: 6 }, 'kg');
    expect(await mark(tracker, workout.id, 0)).toBe(hasDrops);
    expect(await mark(tracker, workout.id, 1)).toBe("A drop set can't be a warm-up");
    await tracker.finishWorkout(workout.id);

    const repeat = await tracker.startWorkout({ repeatOf: workout.id });
    const [bench] = await entriesOf(tracker, repeat.id);
    await tracker.confirmPlannedSet(bench.plannedSets[0].id, { weight: 100, reps: 8 });
    expect(await mark(tracker, repeat.id, 0)).toBe(hasDrops);
    await tracker.cancelDropSet(bench.id);

    expect(await mark(tracker, repeat.id, 0)).toBeUndefined();
  });

  it("is for the first Set whatever drops another's have", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 40, reps: 10 }, 'kg');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await tracker.startDropSet(entry.id);

    expect(await mark(tracker, workout.id, 0)).toBeUndefined();
  });
});

describe('A warm-up added to a finished Workout', () => {
  it("goes ahead of the Exercise's other Sets, once", async () => {
    const tracker = createTracker(createTestDatabase());
    const { id } = await doWorkout(tracker, 'Bench Press', twoSets);
    const [bench] = await entriesOf(tracker, id);
    expect(canAddWarmUp(bench)).toBe(true);

    await tracker.logSet(bench.id, warmUp(40, 10), 'kg');

    expect((await firstOf(tracker, id)).logged).toEqual(['40×10 warm-up', '80×8', '80×8']);
    expect(canAddWarmUp(await entryToLog(tracker, id, bench.id))).toBe(false);
    await expect(tracker.logSet(bench.id, warmUp(55, 5), 'kg')).rejects.toThrow(onlyOne);
    // A working Set still goes last, and a deleted warm-up makes room for one.
    await tracker.logSet(bench.id, { weight: 80, reps: 6 }, 'kg');
    const [first] = await setsOf(tracker, id);
    await tracker.deleteSet(first.id);
    await tracker.logSet(bench.id, warmUp(45, 10), 'kg');
    expect((await firstOf(tracker, id)).logged).toEqual([
      '45×10 warm-up',
      '80×8',
      '80×8',
      '80×6',
    ]);
  });

  it('is the first Set of one added since with none', async () => {
    const tracker = createTracker(createTestDatabase());
    const { id } = await doWorkout(tracker, 'Bench Press', twoSets);
    const squat = await findExerciseByName(tracker, 'Squat');
    const { id: squatId } = await tracker.addExerciseToWorkout(id, squat.id);

    await tracker.logSet(squatId, warmUp(50, 10), 'kg');
    await tracker.logSet(squatId, { weight: 100, reps: 5 }, 'kg');

    expect(described((await entryToLog(tracker, id, squatId)).sets)).toEqual([
      '50×10 warm-up',
      '100×5',
    ]);
  });
});

describe('The max warm-up', () => {
  // The max warm-up one started for the Exercise begins at, as "50 kg × 8".
  async function maxOf(tracker: Tracker, exerciseName: string) {
    const { workout, entry } = await startWorkoutWith(tracker, exerciseName);
    await tracker.startWarmUp(entry.id);
    const { maxWarmUp } = await entryToLog(tracker, workout.id, entry.id);
    await tracker.discardWorkout(workout.id);
    return maxWarmUp && `${maxWarmUp.weight} ${maxWarmUp.weightUnit} × ${maxWarmUp.reps}`;
  }

  // Finishes a Workout of the Exercise for each of these warm-ups, in turn.
  async function warmedUpAt(
    tracker: Tracker,
    exerciseName: string,
    warmUps: [weight: number | null, reps: number, unit?: WeightUnit][],
  ) {
    for (const [weight, reps, unit = 'kg'] of warmUps) {
      await doWorkout(tracker, exerciseName, [warmUp(weight, reps), { weight: 80, reps: 8 }], unit);
    }
  }

  it('is the heaviest ever, for any number of reps, with the most reps done at it', async () => {
    const tracker = createTracker(createTestDatabase());

    await warmedUpAt(tracker, 'Bench Press', [
      [40, 10],
      [50, 3],
      [50, 5],
      [50, 4],
      [45, 12],
    ]);

    expect(await maxOf(tracker, 'Bench Press')).toBe('50 kg × 5');
    // Only its own Exercise's, and nothing for one never warmed up for.
    await doWorkout(tracker, 'Squat', [{ weight: 100, reps: 8 }]);
    expect(await maxOf(tracker, 'Squat')).toBeNull();
  });

  it('is worked out across units, and kept in the unit it was logged in', async () => {
    const tracker = createTracker(createTestDatabase());

    // 95 lb is 43.09 kg.
    await warmedUpAt(tracker, 'Bench Press', [
      [40, 10],
      [95, 5, 'lb'],
      [42.5, 8],
    ]);

    expect(await maxOf(tracker, 'Bench Press')).toBe('95 lb × 5');
  });

  it('is the most added weight of a bodyweight Exercise, or the least help', async () => {
    const tracker = createTracker(createTestDatabase());

    await warmedUpAt(tracker, 'Pull-up', [
      [-40, 8],
      [-20, 6],
    ]);
    expect(await maxOf(tracker, 'Pull-up')).toBe('-20 kg × 6');
    await warmedUpAt(tracker, 'Pull-up', [
      [null, 5],
      [null, 7],
    ]);

    expect(await maxOf(tracker, 'Pull-up')).toBe('null kg × 7');
  });

  it('goes only by warm-ups still in a finished Workout', async () => {
    const tracker = createTracker(createTestDatabase());
    await warmedUpAt(tracker, 'Bench Press', [[40, 10]]);
    const deleted = await doWorkout(tracker, 'Bench Press', [warmUp(60, 5), ...twoSets]);
    const discarded = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(discarded.entry.id, warmUp(70, 5), 'kg');
    await tracker.discardWorkout(discarded.workout.id);
    expect(await maxOf(tracker, 'Bench Press')).toBe('60 kg × 5');

    // Corrected to a lighter one, and then its Workout deleted.
    const [set] = await setsOf(tracker, deleted.id);
    await tracker.editSet(set.id, warmUp(50, 5));
    expect(await maxOf(tracker, 'Bench Press')).toBe('50 kg × 5');
    await tracker.deleteWorkout(deleted.id);

    expect(await maxOf(tracker, 'Bench Press')).toBe('40 kg × 10');
  });

  it('is given only while a warm-up is under way', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await repeatOfBench(tracker, [warmUp(40, 10), ...twoSets]);
    const starts = async () => {
      const { maxWarmUp, warmsUpTo } = await entryToLog(tracker, workout.id, bench.id);
      return [maxWarmUp?.weight, warmsUpTo?.weight];
    };
    const nothing = [undefined, undefined];
    // The one planned has its own numbers.
    expect(await starts()).toEqual(nothing);
    await tracker.cancelWarmUp(bench.id);
    expect(await starts()).toEqual(nothing);

    await tracker.startWarmUp(bench.id);
    expect(await starts()).toEqual([40, undefined]);
    await tracker.logSet(bench.id, warmUp(40, 10), 'kg');

    expect(await starts()).toEqual(nothing);
  });
});

describe('The warm-up a repeat plans', () => {
  it("is at the max warm-up, not that day's, and only for an Exercise warmed up that day", async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    await doWorkout(tracker, 'Bench Press', [warmUp(50, 8), { weight: 80, reps: 8 }]);
    clock.setTime('2026-11-09T18:00:00-05:00');
    const cold = await doWorkout(tracker, 'Bench Press', twoSets);
    clock.setTime('2026-11-16T18:00:00-05:00');
    const light = await doWorkout(tracker, 'Bench Press', [warmUp(30, 12), ...twoSets]);
    clock.setTime('2026-11-23T18:00:00-05:00');
    const plannedBy = async (repeatOf: string) => {
      const { id } = await tracker.startWorkout({ repeatOf });
      const { planned } = await firstOf(tracker, id);
      await tracker.discardWorkout(id);
      return planned;
    };

    expect(await plannedBy(light.id)).toEqual(['50×8 warm-up', '80×8', '80×8']);
    expect(await plannedBy(cold.id)).toEqual(['80×8', '80×8']);
  });

  it('is at the max even when that is heavier than the working Sets', async () => {
    const tracker = createTracker(createTestDatabase());
    // Warmed up at 85 for a heavy 100 × 5, which isn't a best Set to repeat.
    const { workout } = await repeatOfBench(tracker, [
      warmUp(85, 3),
      { weight: 100, reps: 5 },
      { weight: 80, reps: 8 },
    ]);

    expect((await firstOf(tracker, workout.id)).planned).toEqual(['85×3 warm-up', '80×8', '80×8']);
  });
});

describe('The weight a warm-up works up to', () => {
  // What a warm-up started for the Workout's first Exercise, never warmed up
  // for, works up to, by the read.
  async function worksUpTo(tracker: Tracker, workoutId: string) {
    const [{ id }] = await entriesOf(tracker, workoutId);
    await tracker.startWarmUp(id);
    const { warmsUpTo } = await entryToLog(tracker, workoutId, id);
    return warmsUpTo && [warmsUpTo.weight, warmsUpTo.weightUnit];
  }

  it('is that of the first working Set planned, in its unit', async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.setDisplayUnit('kg');
    const done = await doWorkout(tracker, 'Bench Press', [{ weight: 185, reps: 8 }], 'lb');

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

  it('is nothing with neither', async () => {
    const tracker = createTracker(createTestDatabase());
    // Never done for 6 reps, so it has no best Set.
    await doWorkout(tracker, 'Bench Press', [{ weight: 100, reps: 5 }]);

    const { workout } = await startWorkoutWith(tracker, 'Bench Press');

    expect(await worksUpTo(tracker, workout.id)).toBeNull();
  });

  it('is nothing for a bodyweight Exercise, whose added weight says little of the load', async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await doWorkout(tracker, 'Pull-up', [{ weight: 20, reps: 8 }]);

    const repeat = await tracker.startWorkout({ repeatOf: done.id });

    expect(await worksUpTo(tracker, repeat.id)).toBeNull();
  });
});
