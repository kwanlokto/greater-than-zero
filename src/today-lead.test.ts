import type { Workout } from '@/core/tracker';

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
    latestEntryId: null,
    endReached: false,
    ...changes,
  };
}

const push = { categoryId: 'c1', categoryName: 'Push' };
const doneToday = workoutWith({ id: 'done', finishedAt: new Date(2026, 11, 10, 7, 0) });

describe("Today's lead", () => {
  it('is the Workout in progress, over one done today or Start another, with no way to start another', () => {
    const inProgress = workoutWith(push);

    for (const startingAnother of [false, true]) {
      for (const hasNextUp of [false, true]) {
        expect(todayLead({ inProgress, doneToday, startingAnother, hasNextUp })).toEqual({
          show: 'in progress',
          sectionTitle: "Today's workout",
          title: 'Push',
          sets: 'No sets logged yet',
          action: null,
          startDisabled: true,
        });
      }
    }
  });

  it("calls a backfilled Workout in progress by the day it's for", () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 10, 9, 0) });
    const inProgress = workoutWith({ ...push, isBackfilled: true, localDate: '2026-12-03' });

    expect(
      todayLead({ inProgress, doneToday: undefined, startingAnother: false, hasNextUp: true }),
    ).toMatchObject({ title: 'Workout for 3 Dec' });
    jest.useRealTimers();
  });

  it('is the Workout done today, until the lifter chooses Start another', () => {
    expect(
      todayLead({ inProgress: null, doneToday, startingAnother: false, hasNextUp: true }),
    ).toEqual({
      show: 'done',
      sectionTitle: "Today's workout",
      workout: doneToday,
      action: 'start another',
    });
    expect(
      todayLead({ inProgress: null, doneToday, startingAnother: true, hasNextUp: true }),
    ).toMatchObject({ show: 'start', startDisabled: false });
  });

  it('is the ways to start one, pointing to a split only with nothing next up', () => {
    const none = { inProgress: null, doneToday: undefined, startingAnother: false };

    expect(todayLead({ ...none, hasNextUp: true })).toEqual({
      show: 'start',
      sectionTitle: 'Start a workout',
      action: null,
      startDisabled: false,
    });
    expect(todayLead({ ...none, hasNextUp: false })).toMatchObject({ action: 'pick a split' });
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
