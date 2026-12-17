import { createTestDatabase } from '@/core/test-database';
import { clockAt, findExerciseByName, startWorkoutWith } from '@/core/test-helpers';
import { createTracker, type Workout } from '@/core/tracker';
import { doneWorkoutSummary } from '@/workout-labels';

import { doneTodayLine, showsWorkoutBar, type TodayLead, todayLead } from './today-lead';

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
function splitOf(name: string, categoryNames: string[]) {
  return {
    id: name.toLowerCase(),
    name,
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

// The order line under Next up as it reads, the one next up in [brackets];
// null with none.
function orderLineOf(lead: TodayLead): string | null {
  if (lead.show !== 'start' || !lead.order) return null;
  return lead.order.pieces
    .map(({ text, isNext }) => (isNext ? `[${text}]` : text))
    .join('')
    .replaceAll('\u00a0', ' ');
}

describe("Today's lead", () => {
  it('is the Workout in progress, over one done today or Start another, with no way to start another', () => {
    const inProgress = workoutWith(push);

    for (const startingAnother of [false, true]) {
      expect(todayLead({ inProgress, doneToday, startingAnother, ...following })).toEqual({
        show: 'in progress',
        sectionTitle: "Today's workout",
        workout: inProgress,
        title: 'Push',
        sets: 'No sets logged yet',
        actions: ['splits'],
        startDisabled: true,
      });
    }
  });

  it("calls a backfilled Workout in progress by the day it's for", () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 10, 9, 0) });
    const inProgress = workoutWith({ ...push, isBackfilled: true, localDate: '2026-12-03' });

    expect(
      todayLead({ inProgress, doneToday: undefined, startingAnother: false, ...following }),
    ).toMatchObject({ title: 'Workout for 3 Dec' });
    jest.useRealTimers();
  });

  it('is the Workout done today, until the lifter chooses Start another', () => {
    expect(todayLead({ inProgress: null, doneToday, startingAnother: false, ...following })).toEqual({
      show: 'done',
      sectionTitle: "Today's workout",
      workout: doneToday,
      actions: ['start another', 'splits'],
      note: 'Next up in Push / Pull / Legs: Pull',
    });
    expect(todayLead({ inProgress: null, doneToday, startingAnother: true, ...following })).toMatchObject({
      show: 'start',
      startDisabled: false,
    });
  });

  it('is the ways to start one', () => {
    const lead = todayLead({ ...nothingStarted, ...following });

    expect({ ...lead, order: orderLineOf(lead) }).toEqual({
      show: 'start',
      sectionTitle: 'Push / Pull / Legs',
      actions: ['splits'],
      startDisabled: false,
      order: 'Push → [Pull] → Legs',
      nothingNextUp: null,
    });
  });

  // Splits lives on Today, not in Settings: always beside the section's
  // title, and last, so it doesn't move as what leads changes.
  it('always offers Splits, last', () => {
    const inProgress = workoutWith(push);
    const states = [
      { inProgress, doneToday, startingAnother: false },
      { inProgress: null, doneToday, startingAnother: false },
      { inProgress: null, doneToday, startingAnother: true },
      { inProgress: null, doneToday: undefined, startingAnother: false },
    ];

    for (const state of states) {
      expect(todayLead({ ...state, ...following }).actions.at(-1)).toBe('splits');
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

  it("lists the Split's Categories in order under Next up, marking the one next", () => {
    expect(orderLineOf(todayLead({ ...nothingStarted, ...following }))).toBe(
      'Push → [Pull] → Legs',
    );
    expect(
      orderLineOf(
        todayLead({ ...nothingStarted, activeSplit: ppl, nextUp: { id: 'push', name: 'Push' } }),
      ),
    ).toBe('[Push] → Pull → Legs');
  });

  it('comes back with Start another, under the Workout done today', () => {
    const lead = todayLead({ inProgress: null, doneToday, startingAnother: true, ...following });

    expect(lead).toMatchObject({
      show: 'start',
      sectionTitle: 'Push / Pull / Legs',
      nothingNextUp: null,
    });
    expect(orderLineOf(lead)).toBe('Push → [Pull] → Legs');
  });

  it('says the order line for TalkBack', () => {
    expect(todayLead({ ...nothingStarted, ...following })).toMatchObject({
      order: { spoken: 'Push, Pull, Legs. Pull is next.' },
    });
  });

  it('has no order line for a Split of one Category', () => {
    const lead = todayLead({
      ...nothingStarted,
      activeSplit: splitOf('Full Body', ['Full Body']),
      nextUp: { id: 'full body', name: 'Full Body' },
    });

    expect(lead).toMatchObject({ sectionTitle: 'Full Body', nothingNextUp: null });
    expect(orderLineOf(lead)).toBeNull();
  });

  // The card's own label says "Start a workout", so the section doesn't.
  it('says why nothing is next up with no Split switched on, opening Splits', () => {
    expect(todayLead({ ...nothingStarted, activeSplit: null, nextUp: null })).toMatchObject({
      show: 'start',
      sectionTitle: "Today's workout",
      order: null,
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
      order: null,
      nothingNextUp: {
        title: 'Arnold is empty',
        detail: 'Add categories to have one next up',
        emptySplitId: 'arnold',
      },
    });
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
