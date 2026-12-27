import { createTestDatabase } from '@/core/test-database';
import {
  clockAt,
  doWorkoutWithEach,
  findExerciseByName,
  startWorkoutWith,
} from '@/core/test-helpers';
import { createTracker, type Tracker } from '@/core/tracker';
import { discardWorkout, finishWorkout } from '@/leave-workout';
import type { Prompter } from '@/prompter';
import { scriptedPrompter } from '@/scripted-prompter';

async function workoutInProgress(tracker: Tracker) {
  const workout = await tracker.getWorkoutInProgress();
  if (!workout) throw new Error('No Workout in progress');
  return workout;
}

// What happened, in order: each question asked, and the Workout closing.
function recording(prompter: Prompter, events: string[]): Prompter {
  return {
    ask: question => {
      events.push(question.title);
      return prompter.ask(question);
    },
    tell: prompter.tell,
  };
}

describe('Finishing a Workout', () => {
  it("never offers to discard instead: with no working Set, the core's refusal is told", async () => {
    const tracker = createTracker(createTestDatabase());
    await startWorkoutWith(tracker, 'Squat');
    const { prompter, asked, told } = scriptedPrompter([true]);
    const closeWorkout = jest.fn();

    const workout = await workoutInProgress(tracker);
    expect(await finishWorkout(tracker, prompter, workout, new Date(), closeWorkout)).toBe('kept');
    expect(asked.map(question => question.title)).toEqual(['Finish workout?']);
    expect(told).toEqual([
      {
        title: "Couldn't finish the workout",
        message: 'A Workout needs a working Set, or an Interval block started, to be finished',
      },
    ]);
    expect(closeWorkout).not.toHaveBeenCalled();
    expect(await tracker.getWorkoutInProgress()).not.toBeNull();
  });

  it('asks first, and leaves it in progress when the lifter cancels', async () => {
    const tracker = createTracker(createTestDatabase());
    const { entry } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
    const { prompter, asked } = scriptedPrompter([false]);

    const workout = await workoutInProgress(tracker);
    expect(await finishWorkout(tracker, prompter, workout, new Date(), jest.fn())).toBe('kept');
    // With every Exercise done, the question says it all.
    expect(asked).toEqual([expect.objectContaining({ title: 'Finish workout?', message: undefined })]);
    expect(await tracker.getWorkoutInProgress()).not.toBeNull();
  });

  it('closes the Workout once finished, and asks nothing more', async () => {
    const tracker = createTracker(createTestDatabase());
    const { entry } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
    const events: string[] = [];
    const { prompter } = scriptedPrompter([true]);

    const ended = await finishWorkout(
      tracker,
      recording(prompter, events),
      await workoutInProgress(tracker),
      new Date(),
      () => events.push('closed'),
    );

    expect(ended).toBe('finished');
    expect(events).toEqual(['Finish workout?', 'closed']);
    expect(await tracker.getWorkoutInProgress()).toBeNull();
  });

  it('says first how many Exercises have no working Set, as they will be left out', async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await doWorkoutWithEach(tracker, ['Squat', 'Lunge', 'Leg Press']);
    await tracker.startWorkout({ repeatOf: done.id });
    const [squat] = (await workoutInProgress(tracker)).entries;
    await tracker.confirmPlannedSet(squat.plannedSets[0].id, { weight: 100, reps: 5 });
    const { prompter, asked } = scriptedPrompter([true]);

    await finishWorkout(tracker, prompter, await workoutInProgress(tracker), new Date(), jest.fn());

    expect(asked).toEqual([
      expect.objectContaining({
        title: 'Finish workout?',
        message: '2 exercises with no working sets will be left out.',
      }),
    ]);
  });

  it('says first that an Interval block under way will end, until it is over', async () => {
    const clock = clockAt('2026-12-12T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const workout = await tracker.startWorkout();
    const burpee = await findExerciseByName(tracker, 'Burpee');
    const block = await tracker.addIntervalBlock(workout.id, {
      settings: { format: 'amrap', lengthSeconds: 600 },
      exercises: [{ exerciseId: burpee.id, weight: null, weightUnit: 'kg', targetReps: 10 }],
    });
    await tracker.startIntervalBlock(block.id);
    const { prompter, asked } = scriptedPrompter([false, false]);
    const finishAt = async (time: string) => {
      clock.setTime(time);
      const workout = await workoutInProgress(tracker);
      await finishWorkout(tracker, prompter, workout, clock.now(), jest.fn());
    };

    await finishAt('2026-12-12T18:01:00-05:00');
    // Its 10 s get-ready and 10 minutes are up.
    await finishAt('2026-12-12T18:10:10-05:00');

    expect(asked.map(question => question.message)).toEqual([
      'The interval block under way will end, keeping what was done.',
      undefined,
    ]);
  });

  it('says so of one only warmed up, and leaves it out', async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await doWorkoutWithEach(tracker, ['Squat', 'Lunge']);
    const { id } = await tracker.startWorkout({ repeatOf: done.id });
    const [squat, lunge] = (await workoutInProgress(tracker)).entries;
    await tracker.confirmPlannedSet(squat.plannedSets[0].id, { weight: 100, reps: 5 });
    await tracker.endExercise(squat.id);
    await tracker.logSet(lunge.id, { weight: 10, reps: 10, isWarmUp: true }, 'kg');
    const { prompter, asked } = scriptedPrompter([true]);

    await finishWorkout(tracker, prompter, await workoutInProgress(tracker), new Date(), jest.fn());

    expect(asked).toEqual([
      expect.objectContaining({
        title: 'Finish workout?',
        message: '1 exercise with no working sets will be left out.',
      }),
    ]);
    const finished = await tracker.getWorkout(id);
    expect(finished?.entries.map(entry => entry.exercise.name)).toEqual(['Squat']);
  });

  it('lands on Today once finished', async () => {
    const tracker = createTracker(createTestDatabase());
    const { entry } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
    const closeWorkout = jest.fn();

    await finishWorkout(
      tracker,
      scriptedPrompter([true]).prompter,
      await workoutInProgress(tracker),
      new Date(),
      closeWorkout,
    );

    expect(closeWorkout).toHaveBeenCalledWith({ on: 'today' });
  });

  it('lands a backfilled Workout on the Day it was added to', async () => {
    const tracker = createTracker(createTestDatabase(), clockAt('2026-11-20T18:00:00'));
    const { entry } = await startWorkoutWith(tracker, 'Squat', { localDate: '2026-11-16' });
    await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
    const closeWorkout = jest.fn();

    await finishWorkout(
      tracker,
      scriptedPrompter([true]).prompter,
      await workoutInProgress(tracker),
      new Date(),
      closeWorkout,
    );

    expect(closeWorkout).toHaveBeenCalledWith({ on: 'day', localDate: '2026-11-16' });
  });

  it("tells the lifter why it couldn't finish, and leaves the Workout open", async () => {
    const tracker = createTracker(createTestDatabase());
    const { entry } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
    const workout = await workoutInProgress(tracker);
    // Finished meanwhile, e.g. by a second tap.
    await tracker.finishWorkout(workout.id);
    const { prompter, told } = scriptedPrompter([true]);
    const closeWorkout = jest.fn();

    expect(await finishWorkout(tracker, prompter, workout, new Date(), closeWorkout)).toBe('kept');
    expect(told).toEqual([
      { title: "Couldn't finish the workout", message: 'That Workout is not in progress' },
    ]);
    expect(closeWorkout).not.toHaveBeenCalled();
  });
});

describe('Discarding a Workout', () => {
  it('asks first, and keeps the Workout when the lifter declines', async () => {
    const tracker = createTracker(createTestDatabase());
    const { entry } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
    const { prompter, asked } = scriptedPrompter([false]);
    const closeWorkout = jest.fn();

    expect(
      await discardWorkout(tracker, prompter, await workoutInProgress(tracker), closeWorkout),
    ).toBe('kept');
    expect(asked.map(question => question.title)).toEqual(['Discard this workout?']);
    expect(closeWorkout).not.toHaveBeenCalled();
    expect(await tracker.getWorkoutInProgress()).not.toBeNull();
  });

  it('discards it when the lifter agrees, and lands on Today', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
    const { prompter } = scriptedPrompter([true]);
    const closeWorkout = jest.fn();

    expect(
      await discardWorkout(tracker, prompter, await workoutInProgress(tracker), closeWorkout),
    ).toBe('discarded');
    expect(closeWorkout).toHaveBeenCalledWith({ on: 'today' });
    expect(await tracker.getWorkoutInProgress()).toBeNull();
    // Never recorded: it isn't a finished Workout either.
    expect(await tracker.getWorkout(workout.id)).toBeUndefined();
  });

  it('lands a discarded backfill on the Day it was being added to', async () => {
    const tracker = createTracker(createTestDatabase(), clockAt('2026-11-20T18:00:00'));
    await startWorkoutWith(tracker, 'Squat', { localDate: '2026-11-16' });
    const closeWorkout = jest.fn();

    await discardWorkout(
      tracker,
      scriptedPrompter([true]).prompter,
      await workoutInProgress(tracker),
      closeWorkout,
    );

    expect(closeWorkout).toHaveBeenCalledWith({ on: 'day', localDate: '2026-11-16' });
  });

  it("tells the lifter why it couldn't discard, and leaves the Workout open", async () => {
    const tracker = createTracker(createTestDatabase());
    await startWorkoutWith(tracker, 'Squat');
    const workout = await workoutInProgress(tracker);
    // Discarded meanwhile, e.g. by a second tap.
    await tracker.discardWorkout(workout.id);
    const { prompter, told } = scriptedPrompter([true]);
    const closeWorkout = jest.fn();

    expect(await discardWorkout(tracker, prompter, workout, closeWorkout)).toBe('kept');
    expect(told.map(({ title }) => title)).toEqual(["Couldn't discard the workout"]);
    expect(closeWorkout).not.toHaveBeenCalled();
  });
});
