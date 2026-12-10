import { createTestDatabase } from '@/core/test-database';
import { findExerciseByName, startTestWorkout } from '@/core/test-helpers';
import { createTracker, type Workout } from '@/core/tracker';

import { showsWorkoutBar, todayLead } from './today-lead';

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
    backToEntryId: null,
    ...changes,
  };
}

const push = { categoryId: 'c1', categoryName: 'Push' };
const doneToday = workoutWith({ id: 'done', finishedAt: new Date(2026, 11, 10, 7, 0) });

describe("Today's lead", () => {
  it('is the Workout in progress, over one done today or Start another', () => {
    const inProgress = workoutWith(push);

    for (const startingAnother of [false, true]) {
      expect(
        todayLead({ inProgress, doneToday, startingAnother, hasNextUp: true }),
      ).toMatchObject({ show: 'in progress', title: 'Push' });
    }
  });

  it("is the Workout done today, until the lifter chooses Start another", () => {
    expect(
      todayLead({ inProgress: null, doneToday, startingAnother: false, hasNextUp: true }),
    ).toEqual({ show: 'done' });
    expect(
      todayLead({ inProgress: null, doneToday, startingAnother: true, hasNextUp: true }),
    ).toEqual({ show: 'start', pickSplit: false });
  });

  it('is the ways to start one with none done today, pointing to a split with nothing next up', () => {
    const none = { inProgress: null, doneToday: undefined, startingAnother: false };

    expect(todayLead({ ...none, hasNextUp: true })).toEqual({ show: 'start', pickSplit: false });
    expect(todayLead({ ...none, hasNextUp: false })).toEqual({ show: 'start', pickSplit: true });
  });

  describe('as the Workout in progress', () => {
    // Dates leave off this year's year, so fix the clock.
    beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 11, 10, 9, 0) }));
    afterEach(() => jest.useRealTimers());

    function leadFor(inProgress: Workout) {
      return todayLead({
        inProgress,
        doneToday: undefined,
        startingAnother: false,
        hasNextUp: true,
      });
    }

    it("is called by its Category, plain Workout without one, or by its day when it's backfilled", () => {
      expect(leadFor(workoutWith(push))).toMatchObject({ title: 'Push' });
      expect(leadFor(workoutWith({}))).toMatchObject({ title: 'Workout' });
      expect(
        leadFor(workoutWith({ ...push, isBackfilled: true, localDate: '2026-12-03' })),
      ).toMatchObject({ title: 'Workout for 3 Dec' });
    });

    it('says how many Sets are logged in it', async () => {
      const tracker = createTracker(createTestDatabase());
      const workout = await startTestWorkout(tracker);
      expect(leadFor((await tracker.getWorkout(workout.id))!)).toMatchObject({
        sets: 'No sets logged yet',
      });

      for (const [name, sets] of [['Bench Press', 2], ['Dip', 1]] as const) {
        const exercise = await findExerciseByName(tracker, name);
        const entry = await tracker.addExerciseToWorkout(workout.id, exercise.id);
        for (let logged = 0; logged < sets; logged++) {
          await tracker.logSet(entry.id, { weight: 20, reps: 10 }, 'kg');
        }
      }

      expect(leadFor((await tracker.getWorkout(workout.id))!)).toMatchObject({
        sets: '3 sets logged',
      });
    });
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
