import { createTestDatabase } from '@/core/test-database';
import { createCategoryCalled, doWorkout, startWorkoutWith } from '@/core/test-helpers';
import { createTracker, type Tracker } from '@/core/tracker';

import { nameWorkout } from './name-workout';
import { scriptedPrompter } from './scripted-prompter';

async function read(tracker: Tracker, id: string) {
  const workout = await tracker.getWorkout(id);
  if (!workout) throw new Error('No such Workout');
  return workout;
}

async function finishedInNone(tracker: Tracker) {
  const { id } = await doWorkout(tracker, 'Bench Press', [{ weight: 60, reps: 10 }]);
  return read(tracker, id);
}

describe('Naming a Workout', () => {
  it('changes one in progress at once, and takes its name off again, without asking', async () => {
    const tracker = createTracker(createTestDatabase());
    const bench = await createCategoryCalled(tracker, 'Bench Day');
    const { workout } = await startWorkoutWith(tracker, 'Bench Press');
    const { prompter, asked } = scriptedPrompter();
    const leave = jest.fn();

    const inProgress = await read(tracker, workout.id);
    expect(await nameWorkout(tracker, prompter, inProgress, bench.id, leave)).toBe(true);
    expect((await read(tracker, workout.id)).categoryName).toBe('Bench Day');
    expect(await nameWorkout(tracker, prompter, inProgress, null, leave)).toBe(true);
    expect((await read(tracker, workout.id)).categoryName).toBeNull();

    expect(asked).toEqual([]);
    expect(leave).toHaveBeenCalledTimes(2);
  });

  it('asks before naming a finished one, as that is for good', async () => {
    const tracker = createTracker(createTestDatabase());
    const bench = await createCategoryCalled(tracker, 'Bench Day');
    const workout = await finishedInNone(tracker);
    const { prompter, asked } = scriptedPrompter([true]);
    const leave = jest.fn();

    expect(await nameWorkout(tracker, prompter, workout, bench.id, leave)).toBe(true);

    expect(asked).toEqual([
      {
        title: 'Name this workout Bench Day?',
        message: "You can't change it later.",
        decline: 'Cancel',
        accept: 'Name it',
      },
    ]);
    expect((await read(tracker, workout.id)).categoryName).toBe('Bench Day');
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it('leaves a finished one as it was, on the same screen, when the lifter declines', async () => {
    const tracker = createTracker(createTestDatabase());
    const bench = await createCategoryCalled(tracker, 'Bench Day');
    const workout = await finishedInNone(tracker);
    const { prompter } = scriptedPrompter([false]);
    const leave = jest.fn();

    expect(await nameWorkout(tracker, prompter, workout, bench.id, leave)).toBe(false);

    expect((await read(tracker, workout.id)).categoryName).toBeNull();
    expect(leave).not.toHaveBeenCalled();
  });

  it('says why it is refused, and stays', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await finishedInNone(tracker);
    const { prompter, asked, told } = scriptedPrompter();
    const leave = jest.fn();

    expect(await nameWorkout(tracker, prompter, workout, 'no-such', leave)).toBe(false);

    expect(asked).toEqual([]);
    expect(told).toEqual([{ title: "Couldn't change the category", message: 'No such Category' }]);
    expect(leave).not.toHaveBeenCalled();
  });
});
