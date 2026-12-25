import { createTestDatabase } from '@/core/test-database';
import { findExerciseByName, startWorkoutWithEach } from '@/core/test-helpers';
import { createTracker, type Tracker } from '@/core/tracker';
import { scriptedPrompter } from '@/scripted-prompter';
import { stayOrMoveOn } from '@/stay-or-move-on';

const set = { weight: 60, reps: 8 };

async function workoutInProgress(tracker: Tracker) {
  const workout = await tracker.getWorkoutInProgress();
  if (!workout) throw new Error('No Workout in progress');
  return workout;
}

// The Exercise on screen, by name; null at the end.
async function onScreen(tracker: Tracker) {
  const { entries, currentEntryId } = await workoutInProgress(tracker);
  return entries.find(entry => entry.id === currentEntryId)?.exercise.name ?? null;
}

// A Workout in progress with a Set of its first Exercise logged.
async function startWithASet(names: string[]) {
  const tracker = createTracker(createTestDatabase());
  const { entries } = await startWorkoutWithEach(tracker, names);
  await tracker.logSet(entries[0].id, set, 'kg');
  return { tracker, first: entries[0] };
}

// Asks on the Workout as it stands, answered as given: what was asked, how it
// counts down, and what came of it.
async function askedOn(tracker: Tracker, answer: boolean) {
  const { prompter, asked, told } = scriptedPrompter([answer]);
  const outcome = await stayOrMoveOn(tracker, prompter, await workoutInProgress(tracker));
  const [{ countdown, ...question }] = asked;
  return { question, countdown, told, outcome };
}

describe('Staying on an Exercise or moving on', () => {
  it('asks by name, counting down 10 seconds, and moves on when not staying', async () => {
    const { tracker } = await startWithASet(['Bench Press', 'Dip']);

    expect(await askedOn(tracker, true)).toEqual({
      question: {
        title: 'Stay on Bench Press?',
        message: 'Next exercise: Dip',
        decline: 'Stay',
        accept: 'Next exercise',
        givesWay: true,
      },
      countdown: { seconds: 10, message: 'Next exercise: Dip in' },
      told: [],
      outcome: 'moved on',
    });
    expect(await onScreen(tracker)).toBe('Dip');
  });

  it('changes nothing when the lifter stays', async () => {
    const { tracker } = await startWithASet(['Bench Press', 'Dip']);
    const before = await workoutInProgress(tracker);

    expect(await askedOn(tracker, false)).toMatchObject({ told: [], outcome: 'stayed' });
    expect(await workoutInProgress(tracker)).toEqual(before);
  });

  it('goes to the end from the last Exercise, and leaves finishing to the lifter', async () => {
    const { tracker } = await startWithASet(['Bench Press']);

    expect(await askedOn(tracker, true)).toMatchObject({
      question: { message: "That's every exercise.", accept: 'Done' },
      countdown: { message: "That's every exercise. Moving on in" },
      outcome: 'moved on',
    });
    expect(await workoutInProgress(tracker)).toMatchObject({
      currentEntryId: null,
      endReached: true,
      finishedAt: null,
    });
  });

  it('asks once about a Superset, and moves on from all of it', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      entries: [bench],
    } = await startWorkoutWithEach(tracker, ['Bench Press', 'Dip']);
    const row = await findExerciseByName(tracker, 'Barbell Row');
    const { id: rowId } = await tracker.supersetWith(bench.id, { exerciseId: row.id });
    await tracker.logSet(bench.id, set, 'kg');
    await tracker.logSet(rowId, set, 'kg');

    expect((await askedOn(tracker, true)).question.title).toBe('Stay on this superset?');
    expect(await onScreen(tracker)).toBe('Dip');
  });

  it("says why when it can't move on", async () => {
    const { tracker, first } = await startWithASet(['Bench Press', 'Dip']);
    const asking = await workoutInProgress(tracker);
    await tracker.endExercise(first.id);
    const { prompter, told } = scriptedPrompter([true]);

    expect(await stayOrMoveOn(tracker, prompter, asking)).toBe('stayed');
    expect(told).toEqual([
      { title: "Couldn't move on", message: "That Exercise isn't the current one" },
    ]);
  });

  it('stays once taken back, whatever the answer', async () => {
    const { tracker } = await startWithASet(['Bench Press', 'Dip']);
    const before = await workoutInProgress(tracker);
    const { prompter, told } = scriptedPrompter([true]);

    expect(await stayOrMoveOn(tracker, prompter, before, AbortSignal.abort())).toBe('stayed');
    expect(told).toEqual([]);
    expect(await workoutInProgress(tracker)).toEqual(before);
  });
});
