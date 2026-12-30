import { createTestDatabase } from './test-database';
import {
  clockAt,
  doWarmUpOnly,
  doWorkout,
  findExerciseByName,
  logDrop,
  startWorkoutWith,
  startWorkoutWithEach,
} from './test-helpers';
import { createTracker, describeSet, type SetValues, type Tracker } from './tracker';

// What choosing the Exercise shows it was done at: "80 kg × 8" for its best,
// and the same with a date for its last. Undefined when it was never done.
async function bestAndLastOf(tracker: Tracker, exerciseName: string) {
  const exercise = await findExerciseByName(tracker, exerciseName);
  const found = (await tracker.getBestAndLast()).get(exercise.id);
  return (
    found && {
      best: describeSet(exercise.trackingType, found.best),
      last: `${describeSet(exercise.trackingType, found.last)}, ${found.last.localDate}`,
    }
  );
}

// A tracker with these Workouts done, a day apart from 2 November, each with
// this one Exercise.
async function trackerAfter(exerciseName: string, ...workouts: SetValues[][]) {
  const clock = clockAt('2026-11-02T18:00:00');
  const tracker = createTracker(createTestDatabase(), clock);
  for (const [index, sets] of workouts.entries()) {
    clock.setTime(`2026-11-0${2 + index}T18:00:00`);
    await doWorkout(tracker, exerciseName, sets);
  }
  clock.setTime(`2026-11-0${2 + workouts.length}T18:00:00`);
  return tracker;
}

describe("An Exercise's best", () => {
  it('is its heaviest for 6 reps or more, with the most reps done at it, as a repeat starts at', async () => {
    const tracker = await trackerAfter(
      'Bench Press',
      [
        { weight: 80, reps: 6 },
        { weight: 80, reps: 8 },
        { weight: 100, reps: 5 },
      ],
      [{ weight: 70, reps: 12 }],
    );

    expect(await bestAndLastOf(tracker, 'Bench Press')).toEqual({
      best: '80 kg × 8',
      last: '70 kg × 12, 2026-11-03',
    });
  });

  it('can be lighter than the last, done for fewer than 6 reps', async () => {
    const tracker = await trackerAfter(
      'Squat',
      [{ weight: 80, reps: 8 }],
      [{ weight: 100, reps: 5 }],
    );

    expect(await bestAndLastOf(tracker, 'Squat')).toEqual({
      best: '80 kg × 8',
      last: '100 kg × 5, 2026-11-03',
    });
  });

  it('is the heaviest for any reps while the Exercise has never been done for 6', async () => {
    const tracker = await trackerAfter(
      'Deadlift',
      [
        { weight: 140, reps: 2 },
        { weight: 140, reps: 3 },
      ],
      [{ weight: 120, reps: 5 }],
    );

    expect(await bestAndLastOf(tracker, 'Deadlift')).toEqual({
      best: '140 kg × 3',
      last: '120 kg × 5, 2026-11-03',
    });
  });

  it('goes by added weight for a bodyweight Exercise, and by the least help', async () => {
    const added = await trackerAfter('Pull-up', [
      { weight: null, reps: 12 },
      { weight: 10, reps: 6 },
    ]);
    expect((await bestAndLastOf(added, 'Pull-up'))?.best).toBe('Bodyweight + 10 kg × 6');

    const never = await trackerAfter('Pull-up', [
      { weight: null, reps: 9 },
      { weight: null, reps: 12 },
    ]);
    expect((await bestAndLastOf(never, 'Pull-up'))?.best).toBe('Bodyweight × 12');

    const assisted = await trackerAfter('Pull-up', [
      { weight: -30, reps: 10 },
      { weight: -20, reps: 8 },
    ]);
    expect((await bestAndLastOf(assisted, 'Pull-up'))?.best).toBe('Bodyweight − 20 kg × 8');
  });
});

describe("An Exercise's last", () => {
  it('is the heaviest of the most recent Workout it was done in, not the last Set logged', async () => {
    const tracker = await trackerAfter(
      'Bench Press',
      [{ weight: 90, reps: 8 }],
      [
        { weight: 70, reps: 10 },
        { weight: 75, reps: 7 },
        { weight: 75, reps: 8 },
        { weight: 72.5, reps: 9 },
      ],
    );

    expect((await bestAndLastOf(tracker, 'Bench Press'))?.last).toBe('75 kg × 8, 2026-11-03');
  });

  it('goes by the order Workouts go in, so one added for an earlier day later is not the last', async () => {
    const tracker = await trackerAfter('Bench Press', [{ weight: 75, reps: 8 }]);
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press', {
      localDate: '2026-11-01',
    });
    await tracker.logSet(entry.id, { weight: 60, reps: 8 }, 'kg');
    await tracker.finishWorkout(workout.id);

    expect((await bestAndLastOf(tracker, 'Bench Press'))?.last).toBe('75 kg × 8, 2026-11-02');
  });

  it('is its own for each Exercise, whatever else its Workout held', async () => {
    const clock = clockAt('2026-11-02T18:00:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Bench Press', 'Squat']);
    await tracker.logSet(entries[0].id, { weight: 95, reps: 6 }, 'kg');
    await tracker.endExercise(entries[0].id);
    await tracker.logSet(entries[1].id, { weight: 120, reps: 6 }, 'kg');
    await tracker.finishWorkout(workout.id);
    clock.setTime('2026-11-04T18:00:00');
    await doWorkout(tracker, 'Bench Press', [{ weight: 85, reps: 8 }]);

    expect(await bestAndLastOf(tracker, 'Bench Press')).toEqual({
      best: '95 kg × 6',
      last: '85 kg × 8, 2026-11-04',
    });
    expect(await bestAndLastOf(tracker, 'Squat')).toEqual({
      best: '120 kg × 6',
      last: '120 kg × 6, 2026-11-02',
    });
  });

  it('takes in every place the Exercise had in its Workout', async () => {
    const tracker = createTracker(createTestDatabase(), clockAt('2026-11-02T18:00:00'));
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Bench Press', 'Bench Press']);
    await tracker.logSet(entries[0].id, { weight: 60, reps: 10 }, 'kg');
    await tracker.endExercise(entries[0].id);
    await tracker.logSet(entries[1].id, { weight: 80, reps: 8 }, 'kg');
    await tracker.finishWorkout(workout.id);

    expect((await bestAndLastOf(tracker, 'Bench Press'))?.last).toBe('80 kg × 8, 2026-11-02');
  });
});

describe('What the best and the last leave out', () => {
  it('is the Workout in progress', async () => {
    const tracker = await trackerAfter('Bench Press', [{ weight: 80, reps: 8 }]);
    const { entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 90, reps: 8 }, 'kg');

    expect(await bestAndLastOf(tracker, 'Bench Press')).toEqual({
      best: '80 kg × 8',
      last: '80 kg × 8, 2026-11-02',
    });
  });

  it('is a Workout deleted since', async () => {
    const tracker = await trackerAfter('Bench Press', [{ weight: 80, reps: 8 }]);
    const deleted = await doWorkout(tracker, 'Bench Press', [{ weight: 90, reps: 8 }]);
    await tracker.deleteWorkout(deleted.id);

    expect(await bestAndLastOf(tracker, 'Bench Press')).toEqual({
      best: '80 kg × 8',
      last: '80 kg × 8, 2026-11-02',
    });
  });

  it('is warm-ups, and a Workout the Exercise was only warmed up in', async () => {
    const tracker = await trackerAfter('Bench Press', [
      { weight: 100, reps: 6, isWarmUp: true },
      { weight: 80, reps: 8 },
    ]);
    await doWarmUpOnly(tracker, 'Bench Press', { weight: 110, reps: 6 });

    expect(await bestAndLastOf(tracker, 'Bench Press')).toEqual({
      best: '80 kg × 8',
      last: '80 kg × 8, 2026-11-02',
    });
  });

  it('is drops, even one heavier than its Set', async () => {
    const tracker = createTracker(createTestDatabase(), clockAt('2026-11-02T18:00:00'));
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 80, reps: 8 }, 'kg');
    await logDrop(tracker, entry.id, { weight: 85, reps: 10 });
    await tracker.finishWorkout(workout.id);

    expect(await bestAndLastOf(tracker, 'Bench Press')).toEqual({
      best: '80 kg × 8',
      last: '80 kg × 8, 2026-11-02',
    });
  });

  it('is every Exercise never done', async () => {
    const tracker = await trackerAfter('Bench Press', [{ weight: 80, reps: 8 }]);

    expect(await bestAndLastOf(tracker, 'Squat')).toBeUndefined();
    expect((await tracker.getBestAndLast()).size).toBe(1);
  });
});

describe('The unit the best and the last are shown in', () => {
  it('is the display unit, compared across the units they were logged in', async () => {
    const tracker = await trackerAfter('Bench Press', [{ weight: 100, reps: 8 }]);
    // 225 lb is 102.06 kg.
    await doWorkout(tracker, 'Bench Press', [{ weight: 225, reps: 6 }], 'lb');

    expect(await bestAndLastOf(tracker, 'Bench Press')).toEqual({
      best: '102.1 kg × 6',
      last: '102.1 kg × 6, 2026-11-03',
    });
    await tracker.setDisplayUnit('lb');
    expect((await bestAndLastOf(tracker, 'Bench Press'))?.best).toBe('225 lb × 6');
  });
});
