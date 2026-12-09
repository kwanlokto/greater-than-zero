import { createTestDatabase } from '@/core/test-database';
import { doWorkout, entriesOf, names, startWorkoutWithEach } from '@/core/test-helpers';
import { createTracker, type Tracker } from '@/core/tracker';
import { actionsFor, removeExercise } from '@/exercise-actions';
import { scriptedPrompter } from '@/scripted-prompter';

const withoutSwap = ['Add note', 'Rest and rep range', 'Progress', 'Remove exercise'];

// The names of a Workout's Exercises, in order.
async function exercisesIn(tracker: Tracker, workoutId: string) {
  return names((await entriesOf(tracker, workoutId)).map(entry => entry.exercise));
}

// A Workout in progress with Bench Press, current, and Dip, nothing logged.
async function benchAndDip(tracker: Tracker) {
  const { workout } = await startWorkoutWithEach(tracker, ['Bench Press', 'Dip']);
  const [bench, dip] = await entriesOf(tracker, workout.id);
  return { workout, bench, dip };
}

describe("The actions an Exercise's sheet offers", () => {
  it('start with Swap until a Set is logged for the Exercise', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench, dip } = await benchAndDip(tracker);

    expect(actionsFor(bench, { inOverview: false })).toEqual(['Swap exercise', ...withoutSwap]);

    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    const [benchNow] = await entriesOf(tracker, workout.id);
    expect(actionsFor(benchNow, { inOverview: false })).toEqual(withoutSwap);
    // An Exercise left with no Set can still be swapped once the Workout is
    // finished.
    await tracker.finishWorkout(workout.id);
    const [, dipSkipped] = await entriesOf(tracker, workout.id);
    expect(dipSkipped).toMatchObject({ id: dip.id, state: 'skipped' });
    expect(actionsFor(dipSkipped, { inOverview: false })).toEqual([
      'Swap exercise',
      ...withoutSwap,
    ]);
  });

  it('never include Swap in the Workout overview, Set or no Set', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench, dip } = await benchAndDip(tracker);

    expect(actionsFor(bench, { inOverview: true })).toEqual(withoutSwap);
    expect(actionsFor(dip, { inOverview: true })).toEqual(withoutSwap);

    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    const [benchNow] = await entriesOf(tracker, workout.id);
    expect(actionsFor(benchNow, { inOverview: true })).toEqual(withoutSwap);
  });

  it('offer to edit the note in place of adding one once the Exercise has a note', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await benchAndDip(tracker);

    await tracker.setExerciseNote(bench.exercise.id, 'Shoulder blades back');
    const [benchNow, dip] = await entriesOf(tracker, workout.id);

    expect(actionsFor(benchNow, { inOverview: false })).toEqual([
      'Swap exercise',
      'Edit note',
      'Rest and rep range',
      'Progress',
      'Remove exercise',
    ]);
    expect(actionsFor(benchNow, { inOverview: true })).toEqual([
      'Edit note',
      'Rest and rep range',
      'Progress',
      'Remove exercise',
    ]);
    // Only the Exercise with the note.
    expect(actionsFor(dip, { inOverview: true })).toEqual(withoutSwap);

    await tracker.setExerciseNote(bench.exercise.id, '');
    const [benchEmptied] = await entriesOf(tracker, workout.id);
    expect(actionsFor(benchEmptied, { inOverview: true })).toEqual(withoutSwap);
  });
});

describe('Removing an Exercise from a Workout', () => {
  const failure = "Couldn't remove the exercise";

  it('takes one with no Set out at once, asking nothing', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await benchAndDip(tracker);
    const { prompter, asked, told } = scriptedPrompter();

    expect(await removeExercise(tracker, prompter, bench)).toBe('removed');

    expect(asked).toEqual([]);
    expect(told).toEqual([]);
    expect(await exercisesIn(tracker, workout.id)).toEqual(['Dip']);
  });

  it('asks first when it has Sets, naming the Exercise and how many go with it', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await benchAndDip(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.logSet(bench.id, { weight: 60, reps: 8 }, 'kg');
    const [benchNow] = await entriesOf(tracker, workout.id);
    const { prompter, asked, told } = scriptedPrompter([true]);

    expect(await removeExercise(tracker, prompter, benchNow)).toBe('removed');

    expect(asked).toEqual([
      {
        title: 'Remove Bench Press and its 2 sets?',
        decline: 'Cancel',
        accept: 'Remove',
        destructive: true,
      },
    ]);
    expect(told).toEqual([]);
    expect(await exercisesIn(tracker, workout.id)).toEqual(['Dip']);
  });

  it('keeps the Exercise and its Sets when the lifter cancels', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await benchAndDip(tracker);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    const [benchNow] = await entriesOf(tracker, workout.id);
    const { prompter, asked, told } = scriptedPrompter([false]);

    expect(await removeExercise(tracker, prompter, benchNow)).toBe('kept');

    expect(asked.map(question => question.title)).toEqual(['Remove Bench Press and its 1 set?']);
    expect(told).toEqual([]);
    const [kept] = await entriesOf(tracker, workout.id);
    expect(kept).toMatchObject({ id: bench.id, sets: [{ weight: 60, reps: 10 }] });
  });

  it("tells the lifter why a finished Workout's only Exercise with Sets stays", async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await doWorkout(tracker, 'Squat', [{ weight: 100, reps: 5 }]);
    const [squat] = await entriesOf(tracker, done.id);
    const { prompter, asked, told } = scriptedPrompter([true]);

    expect(await removeExercise(tracker, prompter, squat)).toBe('kept');

    expect(asked.map(question => question.title)).toEqual(['Remove Squat and its 1 set?']);
    expect(told).toEqual([
      {
        title: failure,
        message: 'A finished Workout keeps at least one Set: delete the Workout instead',
      },
    ]);
    const [kept] = await entriesOf(tracker, done.id);
    expect(kept).toMatchObject({ id: squat.id, sets: [{ weight: 100, reps: 5 }] });
  });

  it('tells the lifter when it was removed already, e.g. by a second tap', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await benchAndDip(tracker);
    await tracker.removeExerciseFromWorkout(bench.id);
    const { prompter, asked, told } = scriptedPrompter();

    expect(await removeExercise(tracker, prompter, bench)).toBe('kept');

    expect(asked).toEqual([]);
    expect(told).toEqual([{ title: failure, message: 'No such Exercise in a Workout' }]);
    expect(await exercisesIn(tracker, workout.id)).toEqual(['Dip']);
  });
});
