import { createTestDatabase } from '@/core/test-database';
import {
  doWorkout,
  entriesOf,
  findExerciseByName,
  names,
  startWorkoutWithEach,
} from '@/core/test-helpers';
import { createTracker, type Tracker } from '@/core/tracker';
import { actionsFor, removeExercise, takeOutOfSuperset } from '@/exercise-actions';
import { scriptedPrompter } from '@/scripted-prompter';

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
  it('are its note, Progress and Remove, Set or no Set, in progress or finished', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench, dip } = await benchAndDip(tracker);
    const offered = ['Add note', 'Progress', 'Remove exercise'];

    expect(actionsFor(bench, 'earlier page')).toEqual(offered);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    const [benchNow] = await entriesOf(tracker, workout.id);
    expect(actionsFor(benchNow, 'earlier page')).toEqual(offered);
    await tracker.finishWorkout(workout.id);
    // Finishing leaves out an Exercise with no working Set; one added from
    // History afterwards is skipped until it has a Set.
    const added = await tracker.addExerciseToWorkout(workout.id, dip.exercise.id);
    const [, dipSkipped] = await entriesOf(tracker, workout.id);
    expect(dipSkipped).toMatchObject({ id: added.id, state: 'skipped' });
    expect(actionsFor(dipSkipped, 'finished')).toEqual(offered);
  });

  it('offer Superset with… on the latest page of a Workout in progress only', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await benchAndDip(tracker);

    expect(actionsFor(bench, 'latest page')).toEqual([
      'Add note',
      'Superset with…',
      'Progress',
      'Remove exercise',
    ]);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.finishWorkout(workout.id);
    const [benchDone] = await entriesOf(tracker, workout.id);
    expect(actionsFor(benchDone, 'finished')).not.toContain('Superset with…');
  });

  it('offer Take out of superset for an Exercise in one, while the Workout is in progress', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench, dip } = await benchAndDip(tracker);
    await tracker.supersetWith(bench.id, { entryId: dip.id });
    const [inSuperset, alsoIn] = await entriesOf(tracker, workout.id);

    expect(actionsFor(inSuperset, 'latest page')).toEqual([
      'Add note',
      'Superset with…',
      'Take out of superset',
      'Progress',
      'Remove exercise',
    ]);
    expect(actionsFor(alsoIn, 'earlier page')).toContain('Take out of superset');

    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.logSet(dip.id, { weight: null, reps: 10 }, 'kg');
    await tracker.finishWorkout(workout.id);
    const [finished] = await entriesOf(tracker, workout.id);
    expect(finished.supersetId).not.toBeNull();
    expect(actionsFor(finished, 'finished')).not.toContain('Take out of superset');
  });

  it('offer to edit the note in place of adding one once the Exercise has a note', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await benchAndDip(tracker);

    await tracker.setExerciseNote(bench.exercise.id, 'Shoulder blades back');
    const [benchNow, dip] = await entriesOf(tracker, workout.id);

    expect(actionsFor(benchNow, 'earlier page')).toEqual(['Edit note', 'Progress', 'Remove exercise']);
    // Only the Exercise with the note.
    expect(actionsFor(dip, 'earlier page')).toEqual(['Add note', 'Progress', 'Remove exercise']);

    await tracker.setExerciseNote(bench.exercise.id, '');
    const [benchEmptied] = await entriesOf(tracker, workout.id);
    expect(actionsFor(benchEmptied, 'earlier page')).toEqual([
      'Add note',
      'Progress',
      'Remove exercise',
    ]);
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
        message: 'A finished Workout keeps a Set or an Interval block: delete the Workout instead',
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

describe('Taking an Exercise out of its Superset', () => {
  it('gives it its own page after the Superset, asking nothing', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench, dip } = await benchAndDip(tracker);
    const squat = await findExerciseByName(tracker, 'Squat');
    await tracker.supersetWith(bench.id, { entryId: dip.id });
    await tracker.supersetWith(bench.id, { exerciseId: squat.id });
    const { prompter, asked, told } = scriptedPrompter();

    await takeOutOfSuperset(tracker, prompter, bench);

    expect(asked).toEqual([]);
    expect(told).toEqual([]);
    const entries = await entriesOf(tracker, workout.id);
    expect(entries.map(entry => [entry.exercise.name, entry.supersetId !== null])).toEqual([
      ['Dip', true],
      ['Squat', true],
      ['Bench Press', false],
    ]);
  });

  it('tells the lifter when it was out already, e.g. by a second tap', async () => {
    const tracker = createTracker(createTestDatabase());
    const { bench, dip } = await benchAndDip(tracker);
    await tracker.supersetWith(bench.id, { entryId: dip.id });
    await tracker.takeOutOfSuperset(dip.id);
    const { prompter, told } = scriptedPrompter();

    await takeOutOfSuperset(tracker, prompter, dip);

    expect(told.map(each => each.title)).toEqual(["Couldn't take the exercise out"]);
  });
});
