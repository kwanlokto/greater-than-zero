import { createTestDatabase } from '@/core/test-database';
import { clockAt, findExerciseByName, startWorkoutWith } from '@/core/test-helpers';
import { createTracker, type Workout } from '@/core/tracker';
import { doneWorkoutSummary } from '@/workout-labels';

import { doneTodayLine, showsWorkoutBar, todayLead } from './today-lead';

// A Workout as Today reads it; only its Category, day and Sets matter here.
function workoutWith(changes: Partial<Workout>): Workout {
  return {
    id: 'w1',
    localDate: '2026-12-10',
    startedAt: new Date(2026, 11, 10, 18, 0),
    finishedAt: null,
    isBackfilled: false,
    restEndsAt: null,
    categoryId: null,
    categoryName: null,
    startedInCategory: false,
    entries: [],
    currentEntryId: null,
    nextEntryId: null,
    latestEntryId: null,
    endReached: false,
    ...changes,
  };
}

const push = { categoryId: 'c1', categoryName: 'Push' };
const doneToday = workoutWith({ id: 'done', finishedAt: new Date(2026, 11, 10, 7, 0) });

// The active Split as Today reads it; only its name and its Categories, in
// order, matter here.
function splitOf(name: string, categoryNames: string[], builtIn = false) {
  return {
    id: name.toLowerCase(),
    name,
    builtIn,
    entries: categoryNames.map(categoryName => ({
      category: { id: categoryName.toLowerCase(), name: categoryName },
    })),
  };
}

const ppl = splitOf('Push / Pull / Legs', ['Push', 'Pull', 'Legs']);
const pullNext = { id: 'pull', name: 'Pull' };
// Following Push / Pull / Legs, with Pull next up.
const following = { activeSplit: ppl, nextUp: pullNext };
const nothingStarted = { inProgress: null, doneToday: undefined, startingAnother: false };

describe("Today's lead", () => {
  it('is the Workout in progress, over one done today or Start another, with no way to start another', () => {
    const inProgress = workoutWith(push);

    for (const startingAnother of [false, true]) {
      expect(todayLead({ inProgress, doneToday, startingAnother, ...following })).toEqual({
        show: 'in progress',
        sectionTitle: "Today's workout",
        workout: inProgress,
        title: 'Push',
        actions: [],
      });
    }
  });

  it("calls a backfilled Workout in progress by its name and the day it's for", () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 10, 9, 0) });
    const inProgress = workoutWith({ ...push, isBackfilled: true, localDate: '2026-12-03' });

    expect(
      todayLead({ inProgress, doneToday: undefined, startingAnother: false, ...following }),
    ).toMatchObject({ title: 'Push for 3 Dec' });
    jest.useRealTimers();
  });

  it('is the Workout done today, until the lifter chooses Start another', () => {
    expect(todayLead({ inProgress: null, doneToday, startingAnother: false, ...following })).toEqual({
      show: 'done',
      sectionTitle: "Today's workout",
      workout: doneToday,
      actions: ['start another'],
      note: 'Next up in Push / Pull / Legs: Pull',
    });
    expect(todayLead({ inProgress: null, doneToday, startingAnother: true, ...following })).toMatchObject({
      show: 'start',
    });
  });

  it('is the ways to start one', () => {
    expect(todayLead({ ...nothingStarted, ...following })).toEqual({
      show: 'start',
      sectionTitle: 'Push / Pull / Legs',
      actions: [],
      nothingNextUp: null,
    });
  });

  // The Splits are in the Library, a tab of their own.
  it('never offers Splits', () => {
    const inProgress = workoutWith(push);
    const states = [
      { inProgress, doneToday, startingAnother: false },
      { inProgress: null, doneToday, startingAnother: false },
      { inProgress: null, doneToday, startingAnother: true },
      { inProgress: null, doneToday: undefined, startingAnother: false },
    ];

    for (const state of states) {
      expect(todayLead({ ...state, ...following }).actions).not.toContain('splits');
    }
  });
});

describe("The Done card's line", () => {
  it("is what each Interval block came to, then the Workout's times and counts", async () => {
    const clock = clockAt('2026-12-12T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const { workout, entry: squat } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(squat.id, { weight: 100, reps: 5 }, 'kg');
    await tracker.endExercise(squat.id);
    const { id: burpee } = await findExerciseByName(tracker, 'Burpee');
    const block = await tracker.addIntervalBlock(workout.id, {
      settings: { format: 'amrap', lengthSeconds: 600 },
      exercises: [{ exerciseId: burpee, weight: null, weightUnit: 'kg', targetReps: 10 }],
    });
    await tracker.startIntervalBlock(block.id);
    clock.setTime('2026-12-12T18:11:00-05:00');
    await tracker.setAmrapResult(block.id, { rounds: 6, extraReps: 4 });
    await tracker.finishWorkout(workout.id);

    const done = (await tracker.getWorkout(workout.id))!;

    expect(doneTodayLine(done, clock.now())).toBe(
      `AMRAP · 10 min: 6 rounds + 4 · ${doneWorkoutSummary(done)}`,
    );
    expect(doneWorkoutSummary(done)).toContain('1 exercise');
  });

  it('is the times and counts alone with no Interval block', () => {
    expect(doneTodayLine(doneToday, new Date(2026, 11, 10, 9, 0))).toBe(
      doneWorkoutSummary(doneToday),
    );
  });
});

describe('The Workout bar', () => {
  // Tabs go by their route's name: Today's is index.
  it('shows on every tab but Today, where its card leads instead', () => {
    expect(['index', 'history', 'food', 'progress'].map(showsWorkoutBar)).toEqual([
      false,
      true,
      true,
      true,
    ]);
  });
});

describe("Today's lead, with a Split", () => {
  it('is titled with the active Split', () => {
    expect(todayLead({ ...nothingStarted, activeSplit: ppl, nextUp: pullNext })).toMatchObject({
      show: 'start',
      sectionTitle: 'Push / Pull / Legs',
    });
  });

  it('comes back with Start another, under the Workout done today', () => {
    expect(todayLead({ inProgress: null, doneToday, startingAnother: true, ...following })).toMatchObject({
      show: 'start',
      sectionTitle: 'Push / Pull / Legs',
      nothingNextUp: null,
    });
  });

  it('is titled with a Split of one Category too', () => {
    const lead = todayLead({
      ...nothingStarted,
      activeSplit: splitOf('Full Body', ['Full Body']),
      nextUp: { id: 'full body', name: 'Full Body' },
    });

    expect(lead).toMatchObject({ sectionTitle: 'Full Body', nothingNextUp: null });
  });

  // The card's own label says "Start a workout", so the section doesn't.
  it("says why nothing is next up with no Split switched on, opening the Library's Splits", () => {
    expect(todayLead({ ...nothingStarted, activeSplit: null, nextUp: null })).toMatchObject({
      show: 'start',
      sectionTitle: "Today's workout",
      nothingNextUp: {
        title: 'No split active',
        detail: "A split decides what's next up",
        emptySplitId: null,
      },
    });
  });

  it('says the active Split is empty, opening it', () => {
    expect(
      todayLead({ ...nothingStarted, activeSplit: splitOf('Arnold', []), nextUp: null }),
    ).toMatchObject({
      show: 'start',
      sectionTitle: "Today's workout",
      nothingNextUp: {
        title: 'Split is empty',
        detail: 'Add categories to Arnold',
        emptySplitId: 'arnold',
      },
    });
  });

  // Only the lifter's own Splits open on S33. A built-in one always has its
  // Categories, but should one be found empty, the card opens the Library.
  it('opens the Library for an empty built-in Split, which S33 can\'t open', () => {
    expect(
      todayLead({ ...nothingStarted, activeSplit: splitOf('Arnold', [], true), nextUp: null }),
    ).toMatchObject({ nothingNextUp: { title: 'Split is empty', emptySplitId: null } });
  });

  it('has no note under the Workout done today when nothing is next up', () => {
    const done = { inProgress: null, doneToday, startingAnother: false };

    expect(todayLead({ ...done, activeSplit: null, nextUp: null })).toMatchObject({
      show: 'done',
      note: null,
    });
    expect(
      todayLead({ ...done, activeSplit: splitOf('Arnold', []), nextUp: null }),
    ).toMatchObject({ show: 'done', note: null });
  });
});
