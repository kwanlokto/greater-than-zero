import { createTestDatabase } from './test-database';
import {
  clockAt,
  entriesOf,
  findExerciseByName,
  logDrop,
  setsOf,
  startWorkoutWith,
  startWorkoutWithEach,
} from './test-helpers';
import { createTracker, type Tracker } from './tracker';

// Each Set's weight and reps, with "drop" on a drop set.
async function loggedOf(tracker: Tracker, workoutId: string) {
  return (await setsOf(tracker, workoutId)).map(
    set => `${set.weight}×${set.reps}${set.isDrop ? ' drop' : ''}`,
  );
}

async function restEndOf(tracker: Tracker, workoutId: string) {
  return (await tracker.getWorkout(workoutId))?.restEndsAt;
}

describe('Drop sets', () => {
  it('drop from a working Set with no rest between, then rest after the last', async () => {
    const clock = clockAt('2026-12-10T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), { now: clock.now });
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');

    await tracker.startDropSet(entry.id);
    expect(await restEndOf(tracker, workout.id)).toBeNull();
    await tracker.logSet(entry.id, { weight: 80, reps: 6 }, 'kg');
    await logDrop(tracker, entry.id, { weight: 60, reps: 6 });

    expect(await loggedOf(tracker, workout.id)).toEqual(['100×8', '80×6 drop', '60×6 drop']);
    expect(await restEndOf(tracker, workout.id)).toEqual(new Date('2026-12-10T18:02:00-05:00'));
  });

  it('once started, stay under way after Notch is closed, until the drop is logged', async () => {
    const db = createTestDatabase();
    const tracker = createTracker(db);
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await tracker.startDropSet(entry.id);

    const reopened = createTracker(db);
    const [dropping] = await entriesOf(reopened, workout.id);
    expect(dropping.dropUnderWay).toBe(true);
    await reopened.logSet(entry.id, { weight: 80, reps: 6 }, 'kg');

    expect(await loggedOf(reopened, workout.id)).toEqual(['100×8', '80×6 drop']);
    const [dropped] = await entriesOf(reopened, workout.id);
    expect(dropped.dropUnderWay).toBe(false);
  });

  it('once started, end when another Exercise is current, and stay ended back on it', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Bench Press']);
    const [bench] = entries;
    const row = await findExerciseByName(tracker, 'Barbell Row');
    const { id: rowId } = await tracker.supersetWith(bench.id, { exerciseId: row.id });
    await tracker.logSet(bench.id, { weight: 100, reps: 8 }, 'kg');
    await tracker.startDropSet(bench.id);
    const dropping = async () =>
      (await entriesOf(tracker, workout.id)).map(entry => entry.dropUnderWay);

    await tracker.goToExercise(rowId);
    expect(await dropping()).toEqual([false, false]);
    await tracker.goToExercise(bench.id);
    expect(await dropping()).toEqual([false, false]);
    await tracker.logSet(bench.id, { weight: 100, reps: 7 }, 'kg');

    expect(await loggedOf(tracker, workout.id)).toEqual(['100×8', '100×7']);
  });

  it('once started, end with the Set they drop from deleted, nor come back with the drop deleted', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await tracker.logSet(entry.id, { weight: 100, reps: 7 }, 'kg');
    const dropping = async () => (await entriesOf(tracker, workout.id))[0].dropUnderWay;

    await tracker.startDropSet(entry.id);
    const [, second] = await setsOf(tracker, workout.id);
    await tracker.deleteSet(second.id);
    expect(await dropping()).toBe(false);

    await logDrop(tracker, entry.id, { weight: 80, reps: 6 });
    const [, drop] = await setsOf(tracker, workout.id);
    await tracker.deleteSet(drop.id);
    expect(await dropping()).toBe(false);
  });

  it('once started, can be cancelled, which starts the rest the Set held back', async () => {
    const clock = clockAt('2026-12-10T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), { now: clock.now });
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    clock.setTime('2026-12-10T18:00:30-05:00');
    await tracker.startDropSet(entry.id);

    await tracker.cancelDropSet(entry.id);

    const [cancelled] = await entriesOf(tracker, workout.id);
    expect(cancelled.dropUnderWay).toBe(false);
    expect(await restEndOf(tracker, workout.id)).toEqual(new Date('2026-12-10T18:02:30-05:00'));
    await tracker.finishWorkout(workout.id);
    await expect(tracker.cancelDropSet(entry.id)).rejects.toThrow(
      'No such Exercise in a Workout in progress',
    );
  });

  it('cancelled in a Superset, pass the turn on, starting the rest only at the end of a round', async () => {
    const clock = clockAt('2026-12-10T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), { now: clock.now });
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Bench Press']);
    const [bench] = entries;
    const row = await findExerciseByName(tracker, 'Barbell Row');
    const { id: rowId } = await tracker.supersetWith(bench.id, { exerciseId: row.id });
    const current = async () => (await tracker.getWorkout(workout.id))?.currentEntryId;

    await tracker.logSet(bench.id, { weight: 100, reps: 8 }, 'kg');
    await tracker.startDropSet(bench.id);
    await tracker.cancelDropSet(bench.id);
    expect(await current()).toBe(rowId);
    expect(await restEndOf(tracker, workout.id)).toBeNull();

    await tracker.logSet(rowId, { weight: 80, reps: 8 }, 'kg');
    await tracker.startDropSet(rowId);
    await tracker.cancelDropSet(rowId);
    expect(await current()).toBe(bench.id);
    expect(await restEndOf(tracker, workout.id)).toEqual(new Date('2026-12-10T18:02:00-05:00'));
  });

  it('are logged only through Drop set: Repeat last set after one logs a working Set', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await logDrop(tracker, entry.id, { weight: 80, reps: 6 });

    await tracker.logSameAsLastSet(entry.id);

    expect(await loggedOf(tracker, workout.id)).toEqual(['100×8', '80×6 drop', '80×6']);
  });

  it('once started, end with Done, and stay ended coming back to the Exercise', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Bench Press', 'Squat']);
    const [bench] = entries;
    await tracker.logSet(bench.id, { weight: 100, reps: 8 }, 'kg');
    await tracker.startDropSet(bench.id);

    await tracker.endExercise(bench.id);
    await tracker.goToExercise(bench.id);

    const [back] = await entriesOf(tracker, workout.id);
    expect(back.dropUnderWay).toBe(false);
  });

  it('follow only a working Set of a weighted Exercise', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry: bench } = await startWorkoutWith(tracker, 'Bench Press');

    await expect(tracker.startDropSet(bench.id)).rejects.toThrow(
      'A drop set follows a working set',
    );
    await tracker.logSet(bench.id, { weight: 40, reps: 10, isWarmUp: true }, 'kg');
    await expect(tracker.startDropSet(bench.id)).rejects.toThrow(
      'A drop set follows a working set',
    );

    await tracker.discardWorkout(workout.id);
    const { entry: dip } = await startWorkoutWith(tracker, 'Dip');
    await tracker.logSet(dip.id, { weight: null, reps: 10 }, 'kg');
    await expect(tracker.startDropSet(dip.id)).rejects.toThrow(
      'Only a weighted exercise has drop sets',
    );
  });

  it('in a Superset, make the Exercise dropped from current again, then the turn moves on', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Bench Press']);
    const [bench] = entries;
    const row = await findExerciseByName(tracker, 'Barbell Row');
    await tracker.supersetWith(bench.id, { exerciseId: row.id });
    await tracker.logSet(bench.id, { weight: 100, reps: 8 }, 'kg');
    const current = async () => {
      const found = await tracker.getWorkout(workout.id);
      return found?.entries.find(each => each.id === found.currentEntryId)?.exercise.name;
    };
    expect(await current()).toBe('Barbell Row');

    await tracker.startDropSet(bench.id);
    expect(await current()).toBe('Bench Press');
    await tracker.logSet(bench.id, { weight: 80, reps: 6 }, 'kg');

    expect(await current()).toBe('Barbell Row');
  });

  it('are planned again by a repeat, with no rest before them', async () => {
    const clock = clockAt('2026-12-10T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), { now: clock.now });
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await logDrop(tracker, entry.id, { weight: 80, reps: 6 });
    await tracker.finishWorkout(workout.id);

    const repeat = await tracker.startWorkout({ repeatOf: workout.id });
    const [planned] = await entriesOf(tracker, repeat.id);
    expect(planned.plannedSets.map(each => each.isDrop)).toEqual([false, true]);

    await tracker.confirmPlannedSet(planned.plannedSets[0].id, { weight: 100, reps: 8 });
    expect(await restEndOf(tracker, repeat.id)).toBeNull();
    await tracker.confirmPlannedSet(planned.plannedSets[1].id, { weight: 80, reps: 5 });

    expect(await loggedOf(tracker, repeat.id)).toEqual(['100×8', '80×5 drop']);
    expect(await restEndOf(tracker, repeat.id)).toEqual(new Date('2026-12-10T18:02:00-05:00'));
  });

  it('planned, are dropped by Cancel drop with the drops after them, the plan going on', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await logDrop(tracker, entry.id, { weight: 80, reps: 6 });
    await logDrop(tracker, entry.id, { weight: 60, reps: 6 });
    await tracker.logSet(entry.id, { weight: 100, reps: 7 }, 'kg');
    await tracker.finishWorkout(workout.id);
    const repeat = await tracker.startWorkout({ repeatOf: workout.id });
    const [planned] = await entriesOf(tracker, repeat.id);
    await tracker.confirmPlannedSet(planned.plannedSets[0].id, { weight: 100, reps: 8 });

    await tracker.cancelDropSet(planned.id);

    const [after] = await entriesOf(tracker, repeat.id);
    expect(after.plannedSets.map(each => `${each.weight}×${each.reps}`)).toEqual(['100×7']);
    expect(await loggedOf(tracker, repeat.id)).toEqual(['100×8']);
    // Nothing more to cancel: the next planned Set is a working one.
    await tracker.cancelDropSet(planned.id);
    const [still] = await entriesOf(tracker, repeat.id);
    expect(still.plannedSets).toHaveLength(1);
  });

  it('planned, start the rest the Set held back once cancelled', async () => {
    const clock = clockAt('2026-12-10T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), { now: clock.now });
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await logDrop(tracker, entry.id, { weight: 80, reps: 6 });
    await tracker.logSet(entry.id, { weight: 100, reps: 7 }, 'kg');
    await tracker.finishWorkout(workout.id);
    const repeat = await tracker.startWorkout({ repeatOf: workout.id });
    const [planned] = await entriesOf(tracker, repeat.id);
    await tracker.confirmPlannedSet(planned.plannedSets[0].id, { weight: 100, reps: 8 });
    expect(await restEndOf(tracker, repeat.id)).toBeNull();

    await tracker.cancelDropSet(planned.id);

    expect(await restEndOf(tracker, repeat.id)).toEqual(new Date('2026-12-10T18:02:00-05:00'));
  });

  it("planned, start no rest when cancelled after other Exercises' Sets", async () => {
    const clock = clockAt('2026-12-10T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), { now: clock.now });
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Bench Press', 'Dip']);
    const [bench, dip] = entries;
    await tracker.logSet(bench.id, { weight: 100, reps: 8 }, 'kg');
    await logDrop(tracker, bench.id, { weight: 80, reps: 6 });
    await tracker.endExercise(bench.id);
    await tracker.logSet(dip.id, { weight: null, reps: 12 }, 'kg');
    await tracker.finishWorkout(workout.id);
    const repeat = await tracker.startWorkout({ repeatOf: workout.id });
    const [planned, dipToday] = await entriesOf(tracker, repeat.id);
    await tracker.confirmPlannedSet(planned.plannedSets[0].id, { weight: 100, reps: 8 });
    await tracker.endExercise(planned.id);
    clock.setTime('2026-12-10T18:05:00-05:00');
    await tracker.confirmPlannedSet(dipToday.plannedSets[0].id, { weight: null, reps: 12 });
    clock.setTime('2026-12-10T18:20:00-05:00');
    await tracker.goToExercise(planned.id);
    const restBefore = await restEndOf(tracker, repeat.id);

    await tracker.cancelDropSet(planned.id);

    const [after] = await entriesOf(tracker, repeat.id);
    expect(after.plannedSets).toEqual([]);
    expect(await restEndOf(tracker, repeat.id)).toEqual(restBefore);
  });

  it('count in Progress like any working Set', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    // 100 × 8 comes to 126.667 as an estimated one-rep max; the drop's
    // 80 × 20, to 133.333.
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await logDrop(tracker, entry.id, { weight: 80, reps: 20 });
    await tracker.finishWorkout(workout.id);

    const bench = await findExerciseByName(tracker, 'Bench Press');
    const { points } = await tracker.getProgress(bench.id, 'estimatedOneRepMax');

    expect(points.map(point => Math.round(point.value * 1000) / 1000)).toEqual([133.333]);
  });

  it('are deleted with the Set they drop from', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await logDrop(tracker, entry.id, { weight: 80, reps: 6 });
    await tracker.logSet(entry.id, { weight: 100, reps: 7 }, 'kg');
    const [first] = await setsOf(tracker, workout.id);

    await tracker.deleteSet(first.id);

    expect(await loggedOf(tracker, workout.id)).toEqual(['100×7']);
  });

  it("can't be warm-ups, nor can a Set with drops", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await logDrop(tracker, entry.id, { weight: 80, reps: 6 });
    const [working, drop] = await setsOf(tracker, workout.id);

    await expect(
      tracker.editSet(drop.id, { weight: 80, reps: 6, isWarmUp: true }),
    ).rejects.toThrow("A drop set can't be a warm-up");
    await expect(
      tracker.editSet(working.id, { weight: 100, reps: 8, isWarmUp: true }),
    ).rejects.toThrow("A set with drop sets can't be a warm-up");
  });

  it("are left out of 'Ready to go heavier', and kept in Last time marked as drops", async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(done.entry.id, { weight: 100, reps: 12 }, 'kg');
    await logDrop(tracker, done.entry.id, { weight: 80, reps: 6 });
    await tracker.finishWorkout(done.workout.id);

    const { workout } = await startWorkoutWith(tracker, 'Bench Press');
    const [entry] = await entriesOf(tracker, workout.id);

    expect(entry.readyToGoHeavier).toBe(true);
    expect(entry.lastTime?.sets.map(each => each.isDrop)).toEqual([false, true]);
  });
});
