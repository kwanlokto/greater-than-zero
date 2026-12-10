import { createTestDatabase } from './test-database';
import { clockAt, createCategoryCalled, findExerciseByName, startTestWorkout } from './test-helpers';
import { createTracker, type NewWorkout, type SetValues, type Tracker } from './tracker';

// Starts a Workout in the Category, adds these Exercises in order, logs a Set
// for each but those in `skipped`, and finishes it.
async function doWorkoutIn(
  tracker: Tracker,
  categoryId: string,
  exerciseNames: string[],
  { skipped = [], set = { weight: 60, reps: 10 }, start = {} }: {
    skipped?: string[];
    set?: SetValues;
    start?: NewWorkout;
  } = {},
) {
  const workout = await startTestWorkout(tracker, { ...start, categoryId });
  for (const name of exerciseNames) {
    const exercise = await findExerciseByName(tracker, name);
    const entry = await tracker.addExerciseToWorkout(workout.id, exercise.id);
    if (!skipped.includes(name)) await tracker.logSet(entry.id, set, 'kg');
  }
  await tracker.finishWorkout(workout.id);
  return workout;
}

// Each Workout listed as [date, Exercises].
async function listed(tracker: Tracker, categoryId: string, limit = 20) {
  const { workouts } = await tracker.getCategoryWorkouts(categoryId, limit);
  return workouts.map(workout => [
    workout.localDate,
    workout.entries.map(entry => entry.exercise.name),
  ]);
}

describe("A Category's Workouts to choose from", () => {
  it('are its finished Workouts, the newest first', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const push = await createCategoryCalled(tracker, 'Push');
    await doWorkoutIn(tracker, push.id, ['Bench Press']);
    clock.setTime('2026-11-04T18:00:00-05:00');
    await doWorkoutIn(tracker, push.id, ['Overhead Press']);
    clock.setTime('2026-11-06T18:00:00-05:00');
    await doWorkoutIn(tracker, push.id, ['Dip']);

    expect(await listed(tracker, push.id)).toEqual([
      ['2026-11-06', ['Dip']],
      ['2026-11-04', ['Overhead Press']],
      ['2026-11-02', ['Bench Press']],
    ]);
  });

  it('show Workouts with the same Exercises in the same order once, the newest, whatever their Sets', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const push = await createCategoryCalled(tracker, 'Push');
    await doWorkoutIn(tracker, push.id, ['Bench Press', 'Dip'], { set: { weight: 60, reps: 10 } });
    clock.setTime('2026-11-04T18:00:00-05:00');
    await doWorkoutIn(tracker, push.id, ['Overhead Press']);
    clock.setTime('2026-11-06T18:00:00-05:00');
    const newest = await doWorkoutIn(tracker, push.id, ['Bench Press', 'Dip'], {
      set: { weight: 65, reps: 8 },
    });

    const { workouts } = await tracker.getCategoryWorkouts(push.id, 20);

    expect(workouts[0].id).toBe(newest.id);
    expect(await listed(tracker, push.id)).toEqual([
      ['2026-11-06', ['Bench Press', 'Dip']],
      ['2026-11-04', ['Overhead Press']],
    ]);
  });

  it('list Workouts with the same Exercises in another order apart', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const push = await createCategoryCalled(tracker, 'Push');
    await doWorkoutIn(tracker, push.id, ['Bench Press', 'Dip']);
    clock.setTime('2026-11-04T18:00:00-05:00');
    await doWorkoutIn(tracker, push.id, ['Dip', 'Bench Press']);

    expect(await listed(tracker, push.id)).toEqual([
      ['2026-11-04', ['Dip', 'Bench Press']],
      ['2026-11-02', ['Bench Press', 'Dip']],
    ]);
  });

  it('count an Exercise skipped that day, and once when it was done twice', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const push = await createCategoryCalled(tracker, 'Push');
    await doWorkoutIn(tracker, push.id, ['Bench Press', 'Dip']);
    clock.setTime('2026-11-04T18:00:00-05:00');
    await doWorkoutIn(tracker, push.id, ['Bench Press']);
    clock.setTime('2026-11-06T18:00:00-05:00');
    // Dip skipped: it's still in the Workout, so it reads as the first one.
    await doWorkoutIn(tracker, push.id, ['Bench Press', 'Dip'], { skipped: ['Dip'] });
    clock.setTime('2026-11-08T18:00:00-05:00');
    // Bench Press done twice reads as Bench Press once.
    await doWorkoutIn(tracker, push.id, ['Bench Press', 'Bench Press']);

    expect(await listed(tracker, push.id)).toEqual([
      ['2026-11-08', ['Bench Press', 'Bench Press']],
      ['2026-11-06', ['Bench Press', 'Dip']],
    ]);
  });

  it('go by the Exercises still in a Workout, after one is removed', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const push = await createCategoryCalled(tracker, 'Push');
    await doWorkoutIn(tracker, push.id, ['Bench Press']);
    clock.setTime('2026-11-04T18:00:00-05:00');
    const second = await doWorkoutIn(tracker, push.id, ['Bench Press', 'Dip']);
    const dip = (await tracker.getWorkout(second.id))!.entries[1];
    await tracker.removeExerciseFromWorkout(dip.id);

    expect(await listed(tracker, push.id)).toEqual([['2026-11-04', ['Bench Press']]]);
  });

  it('take two Exercises with the same name for the same, as their rows read the same', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const push = await createCategoryCalled(tracker, 'Push');
    await doWorkoutIn(tracker, push.id, ['Bench Press']);
    clock.setTime('2026-11-04T18:00:00-05:00');
    const own = await tracker.createExercise({
      name: 'Bench Press',
      trackingType: 'weighted',
      muscleGroup: 'chest',
    });
    const workout = await startTestWorkout(tracker, { categoryId: push.id });
    const entry = await tracker.addExerciseToWorkout(workout.id, own.id);
    await tracker.logSet(entry.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.finishWorkout(workout.id);

    const { workouts } = await tracker.getCategoryWorkouts(push.id, 20);

    expect(workouts.map(({ id }) => id)).toEqual([workout.id]);
  });

  it('leave out Workouts in progress, deleted ones, and those in another Category or in none', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const push = await createCategoryCalled(tracker, 'Push');
    const pull = await createCategoryCalled(tracker, 'Pull');
    await doWorkoutIn(tracker, push.id, ['Bench Press']);
    clock.setTime('2026-11-03T18:00:00-05:00');
    await doWorkoutIn(tracker, pull.id, ['Pull-up']);
    clock.setTime('2026-11-04T18:00:00-05:00');
    const deleted = await doWorkoutIn(tracker, push.id, ['Dip']);
    await tracker.deleteWorkout(deleted.id);
    clock.setTime('2026-11-05T18:00:00-05:00');
    const inNone = await tracker.startWorkout();
    const squat = await findExerciseByName(tracker, 'Squat');
    const entry = await tracker.addExerciseToWorkout(inNone.id, squat.id);
    await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
    await tracker.finishWorkout(inNone.id);
    clock.setTime('2026-11-06T18:00:00-05:00');
    await startTestWorkout(tracker, { categoryId: push.id });

    expect(await listed(tracker, push.id)).toEqual([['2026-11-02', ['Bench Press']]]);
  });

  it('count a Workout given the Category afterwards', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const push = await createCategoryCalled(tracker, 'Push');
    const workout = await tracker.startWorkout();
    const dip = await findExerciseByName(tracker, 'Dip');
    const entry = await tracker.addExerciseToWorkout(workout.id, dip.id);
    await tracker.logSet(entry.id, { weight: 0, reps: 12 }, 'kg');
    await tracker.finishWorkout(workout.id);
    await tracker.setWorkoutCategory(workout.id, { id: push.id });

    expect(await listed(tracker, push.id)).toEqual([['2026-11-02', ['Dip']]]);
  });

  it('put a backfilled Workout by the day it counts toward, not when it was typed in', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const push = await createCategoryCalled(tracker, 'Push');
    await doWorkoutIn(tracker, push.id, ['Bench Press']);
    clock.setTime('2026-11-06T18:00:00-05:00');
    await doWorkoutIn(tracker, push.id, ['Overhead Press']);
    clock.setTime('2026-11-08T18:00:00-05:00');
    await doWorkoutIn(tracker, push.id, ['Dip'], { start: { localDate: '2026-11-04' } });

    expect(await listed(tracker, push.id)).toEqual([
      ['2026-11-06', ['Overhead Press']],
      ['2026-11-04', ['Dip']],
      ['2026-11-02', ['Bench Press']],
    ]);
  });

  it('come as many as asked for, saying whether there are more, and a longer list carries on the shorter', async () => {
    const clock = clockAt('2026-11-02T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const push = await createCategoryCalled(tracker, 'Push');
    await doWorkoutIn(tracker, push.id, ['Bench Press']);
    clock.setTime('2026-11-04T18:00:00-05:00');
    await doWorkoutIn(tracker, push.id, ['Overhead Press']);
    clock.setTime('2026-11-06T18:00:00-05:00');
    await doWorkoutIn(tracker, push.id, ['Bench Press']);
    clock.setTime('2026-11-08T18:00:00-05:00');
    await doWorkoutIn(tracker, push.id, ['Dip']);

    const firstTwo = await tracker.getCategoryWorkouts(push.id, 2);
    const all = await tracker.getCategoryWorkouts(push.id, 20);

    expect(firstTwo.more).toBe(true);
    expect(all.more).toBe(false);
    expect(await listed(tracker, push.id, 2)).toEqual([
      ['2026-11-08', ['Dip']],
      ['2026-11-06', ['Bench Press']],
    ]);
    // The Bench Press of 2 November reads as the newer one, so three, not four.
    expect(await listed(tracker, push.id)).toEqual([
      ['2026-11-08', ['Dip']],
      ['2026-11-06', ['Bench Press']],
      ['2026-11-04', ['Overhead Press']],
    ]);
    expect((await tracker.getCategoryWorkouts(push.id, 3)).more).toBe(false);
  });

  it('are none, with no more, for a Category with nothing finished', async () => {
    const tracker = createTracker(createTestDatabase(), clockAt('2026-11-02T18:00:00-05:00'));
    const push = await createCategoryCalled(tracker, 'Push');

    expect(await tracker.getCategoryWorkouts(push.id, 20)).toEqual({ workouts: [], more: false });
  });
});
