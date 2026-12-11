import { createTestDatabase } from './test-database';
import {
  clockAt,
  entriesOf,
  findExerciseByName,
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
    await tracker.logSet(entry.id, { weight: 80, reps: 6, isDrop: true }, 'kg');
    await tracker.startDropSet(entry.id);
    await tracker.logSet(entry.id, { weight: 60, reps: 6, isDrop: true }, 'kg');

    expect(await loggedOf(tracker, workout.id)).toEqual(['100×8', '80×6 drop', '60×6 drop']);
    expect(await restEndOf(tracker, workout.id)).toEqual(new Date('2026-12-10T18:02:00-05:00'));
  });

  it('follow only a working Set of a weighted Exercise', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry: bench } = await startWorkoutWith(tracker, 'Bench Press');
    const drop = { weight: 80, reps: 6, isDrop: true };

    await expect(tracker.logSet(bench.id, drop, 'kg')).rejects.toThrow(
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
    await tracker.logSet(bench.id, { weight: 80, reps: 6, isDrop: true }, 'kg');

    expect(await current()).toBe('Barbell Row');
  });

  it('are planned again by a repeat, with no rest before them', async () => {
    const clock = clockAt('2026-12-10T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), { now: clock.now });
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await tracker.logSet(entry.id, { weight: 80, reps: 6, isDrop: true }, 'kg');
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

  it('planned after a Set are skipped with it', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await tracker.logSet(entry.id, { weight: 80, reps: 6, isDrop: true }, 'kg');
    await tracker.logSet(entry.id, { weight: 100, reps: 7 }, 'kg');
    await tracker.finishWorkout(workout.id);
    const repeat = await tracker.startWorkout({ repeatOf: workout.id });
    const [planned] = await entriesOf(tracker, repeat.id);

    await tracker.skipPlannedSet(planned.plannedSets[0].id);

    const [after] = await entriesOf(tracker, repeat.id);
    expect(after.plannedSets.map(each => `${each.weight}×${each.reps}`)).toEqual(['100×7']);
  });

  it('planned, start the rest the Set held back once they are skipped', async () => {
    const clock = clockAt('2026-12-10T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), { now: clock.now });
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await tracker.logSet(entry.id, { weight: 80, reps: 6, isDrop: true }, 'kg');
    await tracker.logSet(entry.id, { weight: 100, reps: 7 }, 'kg');
    await tracker.finishWorkout(workout.id);
    const repeat = await tracker.startWorkout({ repeatOf: workout.id });
    const [planned] = await entriesOf(tracker, repeat.id);
    await tracker.confirmPlannedSet(planned.plannedSets[0].id, { weight: 100, reps: 8 });
    expect(await restEndOf(tracker, repeat.id)).toBeNull();

    await tracker.skipPlannedSet(planned.plannedSets[1].id);

    expect(await restEndOf(tracker, repeat.id)).toEqual(new Date('2026-12-10T18:02:00-05:00'));
  });

  it('count in Progress like any working Set', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    // 100 × 8 comes to 126.667 as an estimated one-rep max; the drop's
    // 80 × 20, to 133.333.
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await tracker.logSet(entry.id, { weight: 80, reps: 20, isDrop: true }, 'kg');
    await tracker.finishWorkout(workout.id);

    const bench = await findExerciseByName(tracker, 'Bench Press');
    const { points } = await tracker.getProgress(bench.id, 'estimatedOneRepMax');

    expect(points.map(point => Math.round(point.value * 1000) / 1000)).toEqual([133.333]);
  });

  it('are deleted with the Set they drop from', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await tracker.logSet(entry.id, { weight: 80, reps: 6, isDrop: true }, 'kg');
    await tracker.logSet(entry.id, { weight: 100, reps: 7 }, 'kg');
    const [first] = await setsOf(tracker, workout.id);

    await tracker.deleteSet(first.id);

    expect(await loggedOf(tracker, workout.id)).toEqual(['100×7']);
  });

  it("can't be warm-ups, nor can a Set with drops", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await tracker.logSet(entry.id, { weight: 80, reps: 6, isDrop: true }, 'kg');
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
    await tracker.logSet(done.entry.id, { weight: 80, reps: 6, isDrop: true }, 'kg');
    await tracker.finishWorkout(done.workout.id);

    const { workout } = await startWorkoutWith(tracker, 'Bench Press');
    const [entry] = await entriesOf(tracker, workout.id);

    expect(entry.readyToGoHeavier).toBe(true);
    expect(entry.lastTime?.sets.map(each => each.isDrop)).toEqual([false, true]);
  });
});
