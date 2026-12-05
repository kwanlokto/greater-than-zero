import { eq } from 'drizzle-orm';

import { plannedSets as plannedSetRows } from './schema';
import { createTestDatabase } from './test-database';
import {
  clockAt,
  entriesOf,
  entryToLog,
  findExerciseByName,
  setsOf,
  startWorkoutWithEach,
  weightsAndReps,
} from './test-helpers';
import { canFinishWorkout, createTracker, type Tracker, type WeightUnit } from './tracker';

// A repeat, in progress, of a Workout with three Sets of Bench Press, 60 × 8
// in `unit`, and one of Dip.
async function repeatOfPushDay(tracker: Tracker, unit: WeightUnit = 'kg') {
  const { workout, entries } = await startWorkoutWithEach(tracker, ['Bench Press', 'Dip']);
  for (let set = 0; set < 3; set++) {
    await tracker.logSet(entries[0].id, { weight: 60, reps: 8 }, unit);
  }
  await tracker.endExercise(entries[0].id);
  await tracker.logSet(entries[1].id, { weight: null, reps: 12 }, unit);
  await tracker.finishWorkout(workout.id);
  return tracker.startWorkout({ repeatOf: workout.id });
}

describe('Confirming a planned Set', () => {
  it('logs it with the numbers confirmed, in the unit it was planned in, and takes it off the plan', async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.setDisplayUnit('lb');
    const workout = await repeatOfPushDay(tracker, 'kg');
    const [{ plannedSets }] = await entriesOf(tracker, workout.id);

    await tracker.confirmPlannedSet(plannedSets[0].id, { weight: 60, reps: 10 });

    const [entry] = await entriesOf(tracker, workout.id);
    expect(entry.sets.map(set => [set.weight, set.weightUnit, set.reps, set.isWarmUp])).toEqual([
      [60, 'kg', 10, false],
    ]);
    expect(entry.plannedSets.map(set => set.id)).toEqual([plannedSets[1].id, plannedSets[2].id]);
  });

  it('marks the Set as logged from the plan, unlike one logged otherwise or copied', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [{ id, plannedSets }] = await entriesOf(tracker, workout.id);
    await tracker.confirmPlannedSet(plannedSets[0].id, { weight: 60, reps: 8 });
    for (const planned of plannedSets.slice(1)) await tracker.skipPlannedSet(planned.id);

    await tracker.logSet(id, { weight: 50, reps: 10 }, 'kg');
    await tracker.logSameAsLastSet(id);

    const [entry] = await entriesOf(tracker, workout.id);
    expect(entry.sets.map(set => set.fromPlan)).toEqual([true, false, false]);
  });

  it('logs the numbers as changed on the day', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [{ plannedSets }] = await entriesOf(tracker, workout.id);

    await tracker.confirmPlannedSet(plannedSets[0].id, { weight: 57.5, reps: 6 });

    expect(weightsAndReps(await setsOf(tracker, workout.id))).toEqual([[57.5, 6]]);
  });

  it('starts the rest, like any logged Set', async () => {
    const clock = clockAt('2026-09-28T18:00:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const workout = await repeatOfPushDay(tracker);
    const [{ plannedSets }] = await entriesOf(tracker, workout.id);
    expect((await tracker.getWorkout(workout.id))?.restEndsAt).toBeNull();
    clock.setTime('2026-09-28T18:05:00');

    await tracker.confirmPlannedSet(plannedSets[0].id, { weight: 60, reps: 10 });

    expect((await tracker.getWorkout(workout.id))?.restEndsAt).toEqual(
      new Date('2026-09-28T18:07:00'),
    );
  });

  it('is refused when the numbers make no Set, leaving it planned', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [{ plannedSets }] = await entriesOf(tracker, workout.id);

    await expect(
      tracker.confirmPlannedSet(plannedSets[0].id, { weight: null, reps: 10 }),
    ).rejects.toThrow('A weighted Set needs a weight');
    const [entry] = await entriesOf(tracker, workout.id);
    expect([entry.sets.length, entry.plannedSets.length]).toEqual([0, 3]);
  });

  it('is refused for one left on a finished Workout, as an imported file could hold', async () => {
    const db = createTestDatabase();
    const tracker = createTracker(db);
    const workout = await repeatOfPushDay(tracker);
    const [{ plannedSets }] = await entriesOf(tracker, workout.id);
    await tracker.confirmPlannedSet(plannedSets[0].id, { weight: 60, reps: 8 });
    await tracker.finishWorkout(workout.id);
    db.update(plannedSetRows)
      .set({ deletedAt: null })
      .where(eq(plannedSetRows.id, plannedSets[1].id))
      .run();

    await expect(
      tracker.confirmPlannedSet(plannedSets[1].id, { weight: 60, reps: 8 }),
    ).rejects.toThrow('A Set can only be logged for the current Exercise');
    expect(await setsOf(tracker, workout.id)).toHaveLength(1);
  });

  it("can't happen twice", async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [{ plannedSets }] = await entriesOf(tracker, workout.id);
    await tracker.confirmPlannedSet(plannedSets[0].id, { weight: 60, reps: 10 });

    await expect(
      tracker.confirmPlannedSet(plannedSets[0].id, { weight: 60, reps: 10 }),
    ).rejects.toThrow('No such planned Set');
    expect(await setsOf(tracker, workout.id)).toHaveLength(1);
  });
});

// Each Exercise's name and state, in the Workout's order.
async function statesIn(tracker: Tracker, workoutId: string) {
  const workout = await tracker.getWorkout(workoutId);
  return workout?.entries.map(entry => [entry.exercise.name, entry.state]);
}

// Confirms each of the entry's planned Sets as planned, in order.
async function confirmEachPlanned(tracker: Tracker, workoutId: string, entryId: string) {
  const entry = (await entriesOf(tracker, workoutId)).find(each => each.id === entryId);
  for (const planned of entry?.plannedSets ?? []) {
    await tracker.confirmPlannedSet(planned.id, planned);
  }
}

describe('The plan running out', () => {
  it('leaves the Exercise current, to do a Set more', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [bench] = await entriesOf(tracker, workout.id);

    await confirmEachPlanned(tracker, workout.id, bench.id);
    await tracker.logSet(bench.id, { weight: 50, reps: 12 }, 'kg');

    expect(await statesIn(tracker, workout.id)).toEqual([
      ['Bench Press', 'current'],
      ['Dip', 'to do'],
    ]);
    expect(weightsAndReps(await setsOf(tracker, workout.id))).toEqual([
      [60, 8],
      [60, 8],
      [60, 8],
      [50, 12],
    ]);
  });

  it('moves on only when the lifter says Done', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [bench] = await entriesOf(tracker, workout.id);
    await confirmEachPlanned(tracker, workout.id, bench.id);

    await tracker.endExercise(bench.id);

    expect(await statesIn(tracker, workout.id)).toEqual([
      ['Bench Press', 'done'],
      ['Dip', 'current'],
    ]);
  });

  it('says the plan is done once every planned Set is logged or skipped', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [{ id, plannedSets }] = await entriesOf(tracker, workout.id);
    const planDone = async () => (await entryToLog(tracker, workout.id, id)).planDone;
    expect(await planDone()).toBe(false);

    await tracker.confirmPlannedSet(plannedSets[0].id, { weight: 60, reps: 8 });
    await tracker.confirmPlannedSet(plannedSets[1].id, { weight: 60, reps: 8 });
    expect(await planDone()).toBe(false);
    await tracker.skipPlannedSet(plannedSets[2].id);

    expect(await planDone()).toBe(true);
  });

  it("doesn't say so while planned Sets are left, after ending early", async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [{ id, plannedSets }] = await entriesOf(tracker, workout.id);
    await tracker.confirmPlannedSet(plannedSets[0].id, { weight: 60, reps: 8 });

    await tracker.endExercise(id);

    expect((await entryToLog(tracker, workout.id, id)).planDone).toBe(false);
  });

  it("doesn't say so when every planned Set was skipped, with nothing logged", async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [{ id, plannedSets }] = await entriesOf(tracker, workout.id);

    for (const planned of plannedSets) await tracker.skipPlannedSet(planned.id);

    expect((await entryToLog(tracker, workout.id, id)).planDone).toBe(false);
  });

  it('stops saying so once the Sets logged from the plan are deleted', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [bench] = await entriesOf(tracker, workout.id);
    await confirmEachPlanned(tracker, workout.id, bench.id);
    expect((await entryToLog(tracker, workout.id, bench.id)).planDone).toBe(true);

    for (const set of await setsOf(tracker, workout.id)) await tracker.deleteSet(set.id);

    expect((await entryToLog(tracker, workout.id, bench.id)).planDone).toBe(false);
  });

  it("doesn't say so for an Exercise swapped in after the plan was skipped", async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [{ id, plannedSets }] = await entriesOf(tracker, workout.id);
    for (const planned of plannedSets) await tracker.skipPlannedSet(planned.id);
    const squat = await findExerciseByName(tracker, 'Squat');

    await tracker.swapExercise(id, squat.id);

    expect((await entryToLog(tracker, workout.id, id)).planDone).toBe(false);
  });

  it("doesn't say so once a Set is logged for an Exercise swapped in after the plan was skipped", async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [{ id, plannedSets }] = await entriesOf(tracker, workout.id);
    for (const planned of plannedSets) await tracker.skipPlannedSet(planned.id);
    const squat = await findExerciseByName(tracker, 'Squat');
    await tracker.swapExercise(id, squat.id);

    await tracker.logSet(id, { weight: 100, reps: 5 }, 'kg');

    expect((await entryToLog(tracker, workout.id, id)).planDone).toBe(false);
  });

  it("doesn't say so when every planned Set was skipped and a Set more logged", async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [{ id, plannedSets }] = await entriesOf(tracker, workout.id);
    for (const planned of plannedSets) await tracker.skipPlannedSet(planned.id);

    await tracker.logSet(id, { weight: 50, reps: 10 }, 'kg');

    expect((await entryToLog(tracker, workout.id, id)).planDone).toBe(false);
  });

  it('says so with one planned Set logged and the rest skipped', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [{ id, plannedSets }] = await entriesOf(tracker, workout.id);
    await tracker.skipPlannedSet(plannedSets[0].id);
    await tracker.confirmPlannedSet(plannedSets[1].id, { weight: 60, reps: 8 });

    await tracker.skipPlannedSet(plannedSets[2].id);

    expect((await entryToLog(tracker, workout.id, id)).planDone).toBe(true);
  });

  it('is never said of a finished Workout', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [bench] = await entriesOf(tracker, workout.id);
    await confirmEachPlanned(tracker, workout.id, bench.id);

    await tracker.finishWorkout(workout.id);

    expect((await entryToLog(tracker, workout.id, bench.id)).planDone).toBe(false);
  });

  it('never says so for an Exercise that had nothing planned', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      workout,
      entries: [bench],
    } = await startWorkoutWithEach(tracker, ['Bench Press', 'Dip']);

    await tracker.logSet(bench.id, { weight: 60, reps: 8 }, 'kg');

    expect((await entryToLog(tracker, workout.id, bench.id)).planDone).toBe(false);
  });
});

describe('Skipping a planned Set', () => {
  it('drops it, logs nothing and leaves the Exercise current while others are planned', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [{ plannedSets }] = await entriesOf(tracker, workout.id);

    await tracker.skipPlannedSet(plannedSets[0].id);

    const [bench] = await entriesOf(tracker, workout.id);
    expect(bench.sets).toEqual([]);
    expect(bench.plannedSets.map(set => set.id)).toEqual([plannedSets[1].id, plannedSets[2].id]);
    expect(bench.state).toBe('current');
  });

  it("doesn't start a rest", async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [{ plannedSets }] = await entriesOf(tracker, workout.id);

    await tracker.skipPlannedSet(plannedSets[0].id);

    expect((await tracker.getWorkout(workout.id))?.restEndsAt).toBeNull();
  });

  it('leaves the Exercise current when the last one is skipped, for Done or Skip to end', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [{ id, plannedSets }] = await entriesOf(tracker, workout.id);

    for (const planned of plannedSets) await tracker.skipPlannedSet(planned.id);

    expect(await statesIn(tracker, workout.id)).toEqual([
      ['Bench Press', 'current'],
      ['Dip', 'to do'],
    ]);
    await tracker.endExercise(id);
    expect(await statesIn(tracker, workout.id)).toEqual([
      ['Bench Press', 'skipped'],
      ['Dip', 'current'],
    ]);
  });

  it("is refused for an Exercise that isn't current, leaving it planned", async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [, dip] = await entriesOf(tracker, workout.id);

    await expect(tracker.skipPlannedSet(dip.plannedSets[0].id)).rejects.toThrow(
      "Only the current Exercise's planned Sets can be skipped",
    );
    const [, after] = await entriesOf(tracker, workout.id);
    expect(after.plannedSets).toHaveLength(1);
  });

  it("can't happen twice", async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [{ plannedSets }] = await entriesOf(tracker, workout.id);
    await tracker.skipPlannedSet(plannedSets[0].id);

    await expect(tracker.skipPlannedSet(plannedSets[0].id)).rejects.toThrow('No such planned Set');
    const [bench] = await entriesOf(tracker, workout.id);
    expect(bench.plannedSets).toHaveLength(2);
  });

  it('leaves it out of the next repeat', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [bench, dip] = await entriesOf(tracker, workout.id);
    await tracker.skipPlannedSet(bench.plannedSets[0].id);
    await confirmEachPlanned(tracker, workout.id, bench.id);
    await tracker.endExercise(bench.id);
    await confirmEachPlanned(tracker, workout.id, dip.id);
    await tracker.finishWorkout(workout.id);

    const next = await tracker.startWorkout({ repeatOf: workout.id });

    const [nextBench] = await entriesOf(tracker, next.id);
    expect(weightsAndReps(nextBench.plannedSets)).toEqual([
      [60, 8],
      [60, 8],
    ]);
  });
});

describe('Swapping an Exercise with planned Sets', () => {
  it('keeps the planned Sets and their reps, but not the weight', async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.setDisplayUnit('kg');
    const workout = await repeatOfPushDay(tracker, 'lb');
    const [entry] = await entriesOf(tracker, workout.id);
    const incline = await findExerciseByName(tracker, 'Incline Bench Press');

    await tracker.swapExercise(entry.id, incline.id);

    // The weight was what Bench Press was done at, so it's typed afresh, in
    // the display unit.
    const [swapped] = await entriesOf(tracker, workout.id);
    expect(swapped.exercise.name).toBe('Incline Bench Press');
    expect(swapped.plannedSets.map(set => [set.weight, set.weightUnit, set.reps])).toEqual([
      [null, 'kg', 8],
      [null, 'kg', 8],
      [null, 'kg', 8],
    ]);
  });

  it('logs a kept planned Set to the Exercise swapped in, in the display unit', async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.setDisplayUnit('kg');
    const workout = await repeatOfPushDay(tracker, 'lb');
    const [entry] = await entriesOf(tracker, workout.id);
    const incline = await findExerciseByName(tracker, 'Incline Bench Press');
    await tracker.swapExercise(entry.id, incline.id);
    const [swapped] = await entriesOf(tracker, workout.id);

    await tracker.confirmPlannedSet(swapped.plannedSets[0].id, { weight: 30, reps: 9 });

    const [logged] = await entriesOf(tracker, workout.id);
    expect(logged.exercise.name).toBe('Incline Bench Press');
    expect(logged.sets.map(set => [set.weight, set.weightUnit, set.reps])).toEqual([[30, 'kg', 9]]);
    expect(logged.plannedSets).toHaveLength(2);
  });
});

describe('Finishing a Workout with planned Sets', () => {
  it('drops the ones never confirmed, keeping the logged ones', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const [bench] = await entriesOf(tracker, workout.id);
    await tracker.confirmPlannedSet(bench.plannedSets[0].id, { weight: 60, reps: 10 });

    await tracker.finishWorkout(workout.id);

    const finished = await tracker.getWorkout(workout.id);
    expect(
      finished?.entries.map(entry => [
        entry.exercise.name,
        entry.sets.length,
        entry.plannedSets.length,
      ]),
    ).toEqual([
      ['Bench Press', 1, 0],
      ['Dip', 0, 0],
    ]);
  });

  it('needs a logged Set: planned ones alone are nothing done', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await repeatOfPushDay(tracker);
    const started = { entries: await entriesOf(tracker, workout.id) };

    expect(canFinishWorkout(started)).toBe(false);
    await expect(tracker.finishWorkout(workout.id)).rejects.toThrow(
      'A Workout needs at least one Set to be finished',
    );
  });

  it('leaves them out of the next repeat and of "last time"', async () => {
    const tracker = createTracker(createTestDatabase());
    const first = await repeatOfPushDay(tracker);
    const [entry] = await entriesOf(tracker, first.id);
    await tracker.confirmPlannedSet(entry.plannedSets[0].id, { weight: 60, reps: 12 });
    await tracker.finishWorkout(first.id);

    const second = await tracker.startWorkout({ repeatOf: first.id });

    const [next] = await entriesOf(tracker, second.id);
    expect(next.plannedSets.map(set => set.reps)).toEqual([12]);
    expect(next.lastTime?.sets.map(set => set.reps)).toEqual([12]);
  });
});
