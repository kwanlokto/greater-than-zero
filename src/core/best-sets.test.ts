import { createTestDatabase } from './test-database';
import {
  clockAt,
  createCategoryCalled,
  doWorkout,
  entriesOf,
  findExerciseByName,
  logDrop,
  startWorkoutWith,
} from './test-helpers';
import { createTracker, type SetValues, type Tracker, type WeightUnit } from './tracker';

// The Sets a repeat of the Workout plans, all Exercises together, as
// "80 kg × 8", a warm-up's or a drop's marked. The repeat is discarded, so
// the next can start.
async function plannedByRepeating(tracker: Tracker, workoutId: string) {
  const repeat = await tracker.startWorkout({ repeatOf: workoutId });
  const entries = await entriesOf(tracker, repeat.id);
  await tracker.discardWorkout(repeat.id);
  return entries.flatMap(entry =>
    entry.plannedSets.map(set => {
      const kind = set.isWarmUp ? ' warm-up' : set.isDrop ? ' drop' : '';
      return `${set.weight} ${set.weightUnit} × ${set.reps}${kind}`;
    }),
  );
}

// What repeating a Workout with these Sets of an Exercise, its first ever,
// plans.
async function plannedAfter(exerciseName: string, loggedSets: SetValues[], unit?: WeightUnit) {
  const tracker = createTracker(createTestDatabase());
  const done = await doWorkout(tracker, exerciseName, loggedSets, unit);
  return plannedByRepeating(tracker, done.id);
}

describe('The weight a repeat starts at', () => {
  it('is the heaviest done for 6 reps or more, with the most reps done at it, for every working Set', async () => {
    const planned = await plannedAfter('Bench Press', [
      { weight: 60, reps: 10 },
      { weight: 80, reps: 7 },
      { weight: 80, reps: 8 },
      { weight: 85, reps: 5 },
    ]);

    expect(planned).toEqual(['80 kg × 8', '80 kg × 8', '80 kg × 8', '80 kg × 8']);
  });

  it('counts a Set of exactly 6 reps', async () => {
    const planned = await plannedAfter('Bench Press', [
      { weight: 80, reps: 8 },
      { weight: 85, reps: 6 },
    ]);

    expect(planned).toEqual(['85 kg × 6', '85 kg × 6']);
  });

  it('is the best ever done, before or since the Workout repeated', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    await doWorkout(tracker, 'Bench Press', [{ weight: 90, reps: 6 }]);
    clock.setTime('2026-11-09T18:00:00-05:00');
    const repeated = await doWorkout(tracker, 'Bench Press', [
      { weight: 70, reps: 10 },
      { weight: 70, reps: 9 },
    ]);
    expect(await plannedByRepeating(tracker, repeated.id)).toEqual(['90 kg × 6', '90 kg × 6']);

    clock.setTime('2026-11-16T18:00:00-05:00');
    await doWorkout(tracker, 'Bench Press', [{ weight: 92.5, reps: 7 }]);

    expect(await plannedByRepeating(tracker, repeated.id)).toEqual(['92.5 kg × 7', '92.5 kg × 7']);
  });

  it('is that best even where the Workout repeated was heavier for fewer reps', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    await doWorkout(tracker, 'Squat', [{ weight: 80, reps: 8 }]);
    clock.setTime('2026-11-09T18:00:00-05:00');
    const heavy = await doWorkout(tracker, 'Squat', [
      { weight: 100, reps: 5 },
      { weight: 100, reps: 5 },
    ]);

    expect(await plannedByRepeating(tracker, heavy.id)).toEqual(['80 kg × 8', '80 kg × 8']);
  });

  it('stays as it was done for an Exercise never done for 6 reps', async () => {
    const planned = await plannedAfter('Deadlift', [
      { weight: 100, reps: 5 },
      { weight: 105, reps: 3 },
    ]);

    expect(planned).toEqual(['100 kg × 5', '105 kg × 3']);
  });

  it('is worked out across units, and kept in the unit it was logged in', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    // 225 lb is 102.06 kg, and 220 lb is 99.79 kg.
    await tracker.logSet(entry.id, { weight: 220, reps: 9 }, 'lb');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await tracker.finishWorkout(workout.id);
    expect(await plannedByRepeating(tracker, workout.id)).toEqual(['100 kg × 8', '100 kg × 8']);

    await doWorkout(tracker, 'Bench Press', [{ weight: 225, reps: 6 }], 'lb');

    expect(await plannedByRepeating(tracker, workout.id)).toEqual(['225 lb × 6', '225 lb × 6']);
  });

  it('is the most added weight of a bodyweight Exercise, or the least help', async () => {
    expect(
      await plannedAfter('Pull-up', [
        { weight: null, reps: 12 },
        { weight: 10, reps: 6 },
      ]),
    ).toEqual(['10 kg × 6', '10 kg × 6']);
    expect(
      await plannedAfter('Pull-up', [
        { weight: -30, reps: 10 },
        { weight: -20, reps: 8 },
      ]),
    ).toEqual(['-20 kg × 8', '-20 kg × 8']);
    // No added weight, left blank or typed as 0, is more than any help.
    expect(
      await plannedAfter('Pull-up', [
        { weight: -5, reps: 15 },
        { weight: 0, reps: 6 },
        { weight: null, reps: 7 },
      ]),
    ).toEqual(['null kg × 7', 'null kg × 7', 'null kg × 7']);
  });

  it('leaves warm-ups and drops as they were done', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 40, reps: 10, isWarmUp: true }, 'kg');
    await tracker.logSet(entry.id, { weight: 60, reps: 8 }, 'kg');
    await tracker.logSet(entry.id, { weight: 70, reps: 7 }, 'kg');
    await logDrop(tracker, entry.id, { weight: 55, reps: 9 });
    await tracker.logSet(entry.id, { weight: 60, reps: 6 }, 'kg');
    await tracker.finishWorkout(workout.id);

    expect(await plannedByRepeating(tracker, workout.id)).toEqual([
      '40 kg × 10 warm-up',
      '70 kg × 7',
      '70 kg × 7',
      '55 kg × 9 drop',
      '70 kg × 7',
    ]);
  });

  it("is never a warm-up's or a drop's, and leaves out one too heavy to go with it", async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    await doWorkout(tracker, 'Squat', [{ weight: 80, reps: 8 }]);
    clock.setTime('2026-11-09T18:00:00-05:00');
    const { workout, entry } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(entry.id, { weight: 60, reps: 5, isWarmUp: true }, 'kg');
    await tracker.logSet(entry.id, { weight: 85, reps: 6, isWarmUp: true }, 'kg');
    await tracker.logSet(entry.id, { weight: 110, reps: 5 }, 'kg');
    await logDrop(tracker, entry.id, { weight: 90, reps: 6 });
    await logDrop(tracker, entry.id, { weight: 80, reps: 6 });
    await logDrop(tracker, entry.id, { weight: 65, reps: 8 });
    await tracker.finishWorkout(workout.id);

    expect(await plannedByRepeating(tracker, workout.id)).toEqual([
      '60 kg × 5 warm-up',
      '80 kg × 8',
      '65 kg × 8 drop',
    ]);
  });

  it('keeps a warm-up at the same weight, as a bodyweight one is', async () => {
    const planned = await plannedAfter('Pull-up', [
      { weight: null, reps: 5, isWarmUp: true },
      { weight: null, reps: 10 },
    ]);

    expect(planned).toEqual(['null kg × 5 warm-up', 'null kg × 10']);
  });

  it('comes after every warm-up, wherever they were logged', async () => {
    const planned = await plannedAfter('Bench Press', [
      { weight: 40, reps: 10, isWarmUp: true },
      { weight: 80, reps: 8 },
      { weight: 60, reps: 5, isWarmUp: true },
      { weight: 80, reps: 7 },
    ]);

    expect(planned).toEqual([
      '40 kg × 10 warm-up',
      '60 kg × 5 warm-up',
      '80 kg × 8',
      '80 kg × 8',
    ]);
  });

  it('goes only by Sets still in a finished Workout', async () => {
    const tracker = createTracker(createTestDatabase());
    const kept = await doWorkout(tracker, 'Bench Press', [
      { weight: 60, reps: 8 },
      { weight: 70, reps: 8 },
    ]);
    const deleted = await doWorkout(tracker, 'Bench Press', [{ weight: 100, reps: 8 }]);
    await tracker.deleteWorkout(deleted.id);
    const removed = await doWorkout(tracker, 'Bench Press', [{ weight: 95, reps: 8 }]);
    const squat = await findExerciseByName(tracker, 'Squat');
    const { id: squatId } = await tracker.addExerciseToWorkout(removed.id, squat.id);
    await tracker.logSet(squatId, { weight: 140, reps: 8 }, 'kg');
    await tracker.removeExerciseFromWorkout((await entriesOf(tracker, removed.id))[0].id);
    const discarded = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(discarded.entry.id, { weight: 90, reps: 8 }, 'kg');
    await tracker.discardWorkout(discarded.workout.id);
    expect(await plannedByRepeating(tracker, kept.id)).toEqual(['70 kg × 8', '70 kg × 8']);

    // A mistyped weight goes once it's corrected.
    const [{ sets }] = await entriesOf(tracker, kept.id);
    await tracker.editSet(sets[1].id, { weight: 65, reps: 8 });

    expect(await plannedByRepeating(tracker, kept.id)).toEqual(['65 kg × 8', '65 kg × 8']);
  });

  it("is each Exercise's own, the same wherever the Workout has it", async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await tracker.startWorkout();
    const log = async (name: string, set: SetValues) => {
      const exercise = await findExerciseByName(tracker, name);
      const { id } = await tracker.addExerciseToWorkout(workout.id, exercise.id);
      await tracker.logSet(id, set, 'kg');
    };
    await log('Bench Press', { weight: 80, reps: 8 });
    await log('Squat', { weight: 120, reps: 6 });
    await log('Bench Press', { weight: 50, reps: 15 });
    await tracker.finishWorkout(workout.id);

    expect(await plannedByRepeating(tracker, workout.id)).toEqual([
      '80 kg × 8',
      '120 kg × 6',
      '80 kg × 8',
    ]);
  });

  it('is the same from Next up as from History', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    await doWorkout(tracker, 'Bench Press', [{ weight: 90, reps: 6 }]);
    const push = await createCategoryCalled(tracker, 'Push');
    clock.setTime('2026-11-09T18:00:00-05:00');
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press', {
      categoryId: push.id,
    });
    await tracker.logSet(entry.id, { weight: 70, reps: 10 }, 'kg');
    await tracker.finishWorkout(workout.id);

    const { id } = await tracker.startCategory(push.id);

    const [bench] = await entriesOf(tracker, id);
    expect(bench.plannedSets.map(set => [set.weight, set.reps])).toEqual([[90, 6]]);
  });

  it('is planned for an Exercise added since with no Set, as many Sets as the last time', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    await doWorkout(tracker, 'Squat', [{ weight: 120, reps: 6 }]);
    clock.setTime('2026-11-09T18:00:00-05:00');
    await doWorkout(tracker, 'Squat', [
      { weight: 60, reps: 10, isWarmUp: true },
      { weight: 100, reps: 8 },
      { weight: 100, reps: 7 },
    ]);
    clock.setTime('2026-11-16T18:00:00-05:00');
    const bench = await doWorkout(tracker, 'Bench Press', [{ weight: 80, reps: 8 }]);
    const squat = await findExerciseByName(tracker, 'Squat');
    await tracker.addExerciseToWorkout(bench.id, squat.id);

    expect(await plannedByRepeating(tracker, bench.id)).toEqual([
      '80 kg × 8',
      '60 kg × 10 warm-up',
      '120 kg × 6',
      '120 kg × 6',
    ]);
  });

  it("isn't filled in for an Exercise added to the Workout", async () => {
    const tracker = createTracker(createTestDatabase());
    await doWorkout(tracker, 'Bench Press', [{ weight: 80, reps: 8 }]);

    const { workout } = await startWorkoutWith(tracker, 'Bench Press');

    const [bench] = await entriesOf(tracker, workout.id);
    expect(bench.plannedSets).toEqual([]);
  });
});
