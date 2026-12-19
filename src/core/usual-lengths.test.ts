import { createTestDatabase } from './test-database';
import {
  clockAt,
  createCategoryCalled,
  createSplitWith,
  findExerciseByName,
  startTestWorkout,
} from './test-helpers';
import { usualLengthLooksBack } from './session-history';
import { createTracker, type Tracker } from './tracker';

const minute = 60_000;

// A tracker on 2 November, and a way to do a Workout that takes `minutes`.
function trackerOnNov2() {
  const clock = clockAt('2026-11-02T18:00:00-05:00');
  const tracker = createTracker(createTestDatabase(), clock);
  let day = 0;

  // Starts a Workout at 6 PM on the next day from 1 August, or backfilled onto
  // `backfilledOnto`, in the Category if one is given, logs a Set of each
  // Exercise in turn and finishes it `minutes` after it started.
  async function doWorkoutTaking(
    minutes: number,
    exerciseNames: string[],
    { categoryId, backfilledOnto }: { categoryId?: string; backfilledOnto?: string } = {},
  ) {
    day += 1;
    const started = new Date(Date.parse('2026-08-01T18:00:00-04:00') + day * 24 * 60 * minute);
    clock.setTime(started.toISOString());
    const workout = await startTestWorkout(tracker, {
      categoryId,
      ...(backfilledOnto ? { localDate: backfilledOnto } : {}),
    });
    for (const name of exerciseNames) {
      const exercise = await findExerciseByName(tracker, name);
      const entry = await tracker.addExerciseToWorkout(workout.id, exercise.id);
      await tracker.logSet(entry.id, { weight: 60, reps: 8 }, 'kg');
    }
    clock.setTime(new Date(started.getTime() + minutes * minute).toISOString());
    await tracker.finishWorkout(workout.id);
    clock.setTime('2026-11-02T18:00:00-05:00');
    return workout;
  }

  return { tracker, doWorkoutTaking };
}

async function usualMinutes(tracker: Tracker, workoutId: string) {
  const lengths = await tracker.getUsualLengths([workoutId]);
  const length = lengths[workoutId];
  return length === null || length === undefined ? length : length / minute;
}

describe("A Workout's Usual length", () => {
  it('is the length of the one Workout of its kind', async () => {
    const { tracker, doWorkoutTaking } = trackerOnNov2();
    const push = await createCategoryCalled(tracker, 'Push');
    const workout = await doWorkoutTaking(52, ['Bench Press', 'Dip'], { categoryId: push.id });

    expect(await usualMinutes(tracker, workout.id)).toBe(52);
  });

  it('is the median of those of its kind: the middle one, or the mean of the middle two', async () => {
    const { tracker, doWorkoutTaking } = trackerOnNov2();
    const push = await createCategoryCalled(tracker, 'Push');
    const done = { categoryId: push.id };
    await doWorkoutTaking(40, ['Bench Press'], done);
    await doWorkoutTaking(90, ['Bench Press'], done);
    const third = await doWorkoutTaking(50, ['Bench Press'], done);
    expect(await usualMinutes(tracker, third.id)).toBe(50);

    const fourth = await doWorkoutTaking(60, ['Bench Press'], done);
    expect(await usualMinutes(tracker, fourth.id)).toBe(55);
  });

  it('goes by the latest 5 of its kind alone', async () => {
    const { tracker, doWorkoutTaking } = trackerOnNov2();
    const push = await createCategoryCalled(tracker, 'Push');
    const done = { categoryId: push.id };
    await doWorkoutTaking(200, ['Bench Press'], done);
    for (const minutes of [30, 40, 50, 60]) await doWorkoutTaking(minutes, ['Bench Press'], done);
    const latest = await doWorkoutTaking(70, ['Bench Press'], done);

    // All six would give 55.
    expect(await usualMinutes(tracker, latest.id)).toBe(50);
  });

  it('leaves out backfilled Workouts, whose times are only when they were entered', async () => {
    const { tracker, doWorkoutTaking } = trackerOnNov2();
    const push = await createCategoryCalled(tracker, 'Push');
    const backfilled = await doWorkoutTaking(3, ['Bench Press'], {
      categoryId: push.id,
      backfilledOnto: '2026-07-01',
    });
    expect(await usualMinutes(tracker, backfilled.id)).toBeNull();

    await doWorkoutTaking(45, ['Bench Press'], { categoryId: push.id });
    expect(await usualMinutes(tracker, backfilled.id)).toBe(45);
  });

  it("counts only Workouts in the same Category with the same Exercises in the same order", async () => {
    const { tracker, doWorkoutTaking } = trackerOnNov2();
    const push = await createCategoryCalled(tracker, 'Push');
    const chest = await createCategoryCalled(tracker, 'Chest');
    await doWorkoutTaking(100, ['Bench Press', 'Dip'], { categoryId: chest.id });
    await doWorkoutTaking(100, ['Dip', 'Bench Press'], { categoryId: push.id });
    await doWorkoutTaking(100, ['Bench Press'], { categoryId: push.id });
    await doWorkoutTaking(100, ['Bench Press', 'Dip']);
    const workout = await doWorkoutTaking(40, ['Bench Press', 'Dip'], { categoryId: push.id });

    expect(await usualMinutes(tracker, workout.id)).toBe(40);
  });

  it('counts an Exercise done twice in a Workout once', async () => {
    const { tracker, doWorkoutTaking } = trackerOnNov2();
    const push = await createCategoryCalled(tracker, 'Push');
    await doWorkoutTaking(30, ['Bench Press', 'Dip', 'Bench Press'], { categoryId: push.id });
    const workout = await doWorkoutTaking(50, ['Bench Press', 'Dip'], { categoryId: push.id });

    expect(await usualMinutes(tracker, workout.id)).toBe(40);
  });

  it("looks only among its Category's latest timed Workouts, so the read doesn't grow", async () => {
    const { tracker, doWorkoutTaking } = trackerOnNov2();
    const push = await createCategoryCalled(tracker, 'Push');
    const old = await doWorkoutTaking(45, ['Bench Press'], { categoryId: push.id });
    for (let done = 1; done < usualLengthLooksBack; done++) {
      await doWorkoutTaking(30, ['Dip'], { categoryId: push.id });
    }
    expect(await usualMinutes(tracker, old.id)).toBe(45);

    await doWorkoutTaking(30, ['Dip'], { categoryId: push.id });
    expect(await usualMinutes(tracker, old.id)).toBeNull();
  });

  it('goes by the Exercises alone for Workouts in no Category', async () => {
    const { tracker, doWorkoutTaking } = trackerOnNov2();
    await doWorkoutTaking(20, ['Squat']);
    const workout = await doWorkoutTaking(30, ['Squat']);

    expect(await usualMinutes(tracker, workout.id)).toBe(25);
  });

  it('is given for each Workout asked about that is still there', async () => {
    const { tracker, doWorkoutTaking } = trackerOnNov2();
    const squat = await doWorkoutTaking(20, ['Squat']);
    const bench = await doWorkoutTaking(30, ['Bench Press']);
    const deleted = await doWorkoutTaking(40, ['Dip']);
    await tracker.deleteWorkout(deleted.id);

    expect(await tracker.getUsualLengths([squat.id, bench.id, deleted.id])).toEqual({
      [squat.id]: 20 * minute,
      [bench.id]: 30 * minute,
    });
  });
});

describe("Next up's Usual length", () => {
  it('is null for a Category not done yet', async () => {
    const { tracker } = trackerOnNov2();
    const { split } = await createSplitWith(tracker, 'Push Pull', ['Push', 'Pull']);
    await tracker.setActiveSplit(split.id);

    expect((await tracker.getNextUp())?.usualLength).toBeNull();
  });

  it('goes by the Exercises it starts with', async () => {
    const { tracker, doWorkoutTaking } = trackerOnNov2();
    const { split, categories } = await createSplitWith(tracker, 'Push Pull', ['Push', 'Pull']);
    await tracker.setActiveSplit(split.id);
    const [push, pull] = categories;
    await doWorkoutTaking(50, ['Bench Press', 'Dip'], { categoryId: push.id });
    await doWorkoutTaking(30, ['Bench Press'], { categoryId: push.id });
    await doWorkoutTaking(70, ['Bench Press', 'Dip'], { categoryId: push.id });
    await doWorkoutTaking(45, ['Pull-up'], { categoryId: pull.id });

    const nextUp = await tracker.getNextUp();
    expect(nextUp?.name).toBe('Push');
    expect(nextUp?.usualLength).toBe(60 * minute);
  });

  it('is null once the Exercises it starts with are changed to ones never done together', async () => {
    const { tracker, doWorkoutTaking } = trackerOnNov2();
    const { split, categories } = await createSplitWith(tracker, 'Push Pull', ['Push', 'Pull']);
    await tracker.setActiveSplit(split.id);
    const [push, pull] = categories;
    await doWorkoutTaking(50, ['Bench Press'], { categoryId: push.id });
    await doWorkoutTaking(45, ['Pull-up'], { categoryId: pull.id });
    const dip = await findExerciseByName(tracker, 'Dip');
    await tracker.addExerciseToCategory(push.id, dip.id);

    expect((await tracker.getNextUp())?.usualLength).toBeNull();
  });
});
