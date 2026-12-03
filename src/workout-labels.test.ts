import type { ExerciseState, Workout } from '@/core/tracker';
import { formatTimeOfDay } from '@/dates';

import {
  backfillTitle,
  doneWorkoutSummary,
  exercisesNotDone,
  finishedWorkoutWhen,
  lastDone,
  moveOnLabel,
  otherExerciseLabel,
  setCount,
  setLabels,
  stateTitles,
  unloggedLine,
  workoutExercises,
  workoutName,
  workoutProgress,
} from './workout-labels';

function workoutWith(changes: Partial<Workout>): Workout {
  return {
    id: 'w1',
    localDate: '2026-09-12',
    startedAt: new Date(2026, 8, 12, 18, 0),
    finishedAt: new Date(2026, 8, 12, 19, 5),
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

describe('Workout labels', () => {
  // Dates leave off this year's year, so fix the clock.
  beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 10, 16, 9, 0) }));
  afterEach(() => jest.useRealTimers());

  it('calls a Workout by its Category, or plain Workout when it has none', () => {
    expect(workoutName(workoutWith(push))).toBe('Push');
    expect(workoutName(workoutWith({}))).toBe('Workout');
  });

  it("puts a finished Workout's date on the line under its name, whatever its Category", () => {
    const workout = workoutWith({});
    const times = `${formatTimeOfDay(workout.startedAt)} – ${formatTimeOfDay(workout.finishedAt!)}`;

    expect(finishedWorkoutWhen(workout)).toBe(`Saturday 12 Sep · ${times}`);
    expect(finishedWorkoutWhen(workoutWith(push))).toBe(`Saturday 12 Sep · ${times}`);
  });

  it("lists a Workout's Exercises in order, each once", () => {
    const entryOf = (name: string) =>
      ({ exercise: { name } }) as Workout['entries'][number];
    const workout = workoutWith({
      entries: [entryOf('Bench Press'), entryOf('Dip'), entryOf('Bench Press')],
    });

    expect(workoutExercises(workout)).toBe('Bench Press, Dip');
  });

  it('says how long ago a Workout was done, and its date once two weeks have passed', () => {
    expect(lastDone('2026-11-16', '2026-11-16')).toBe('today');
    expect(lastDone('2026-11-15', '2026-11-16')).toBe('yesterday');
    expect(lastDone('2026-11-07', '2026-11-16')).toBe('9 days ago');
    expect(lastDone('2026-11-03', '2026-11-16')).toBe('13 days ago');
    expect(lastDone('2026-11-02', '2026-11-16')).toBe('2 Nov');
    // Across a change of the clocks, and a month's end.
    expect(lastDone('2026-10-29', '2026-11-04')).toBe('6 days ago');
  });

  it('marks warm-ups W and numbers working Sets among themselves, planned ones following', () => {
    const warmUp = { isWarmUp: true };
    const working = { isWarmUp: false };

    expect(setLabels([warmUp, working, warmUp, working])).toEqual(['W', '1', 'W', '2']);
    expect(setLabels([warmUp, working], [working, working])).toEqual(['W', '1', '2', '3']);
    // A repeat brings its warm-ups along as planned Sets.
    expect(setLabels([], [warmUp, working, working])).toEqual(['W', '1', '2']);
    expect(setLabels([working], [warmUp, working])).toEqual(['1', 'W', '2']);
    expect(setLabels([])).toEqual([]);
  });

  it("says how many Exercises finishing leaves not done, and nothing when they're all done", () => {
    const entryWith = (sets: number) =>
      ({ sets: Array(sets).fill({}) }) as Workout['entries'][number];
    const workoutOf = (...sets: number[]) => workoutWith({ entries: sets.map(entryWith) });

    expect(exercisesNotDone(workoutOf(2, 1))).toBeUndefined();
    expect(exercisesNotDone(workoutOf(2, 0))).toBe("1 exercise wasn't done.");
    expect(exercisesNotDone(workoutOf(0, 3, 0))).toBe("2 exercises weren't done.");
  });

  it("sums up a finished Workout for Today's card: when it took place, its Exercises and its Sets", () => {
    const entryOf = (id: string, sets: number) =>
      ({
        exercise: { id },
        sets: Array(sets).fill({}),
        state: sets > 0 ? 'done' : 'skipped',
      }) as Workout['entries'][number];
    const workout = workoutWith({ entries: [entryOf('bench', 3), entryOf('dip', 1)] });
    const times = `${formatTimeOfDay(workout.startedAt)} – ${formatTimeOfDay(workout.finishedAt!)}`;

    expect(doneWorkoutSummary(workout)).toBe(`${times} · 2 exercises · 4 sets`);
    // The card's first line is the Workout's name, and the summary is the same
    // under either.
    expect(workoutName(workout)).toBe('Workout');
    const inPush = workoutWith({ ...push, entries: workout.entries });
    expect([workoutName(inPush), doneWorkoutSummary(inPush)]).toEqual([
      'Push',
      `${times} · 2 exercises · 4 sets`,
    ]);
    // One of each reads as one, and an Exercise done twice counts once.
    expect(doneWorkoutSummary(workoutWith({ entries: [entryOf('bench', 1)] }))).toBe(
      `${times} · 1 exercise · 1 set`,
    );
    expect(
      doneWorkoutSummary(workoutWith({ entries: [entryOf('bench', 2), entryOf('bench', 1)] })),
    ).toBe(`${times} · 1 exercise · 3 sets`);
    // A skipped Exercise wasn't done.
    expect(
      doneWorkoutSummary(workoutWith({ entries: [entryOf('bench', 2), entryOf('dip', 0)] })),
    ).toBe(`${times} · 1 exercise · 2 sets`);
  });

  it('names the way on from the current Exercise: Skip before a Set, Done after, then the next', () => {
    const entryOf = (name: string, sets: number) =>
      ({ exercise: { name }, sets: Array(sets).fill({}) }) as Workout['entries'][number];
    const unstarted = entryOf('Bench Press', 0);
    const started = entryOf('Bench Press', 2);
    const fly = entryOf('Cable Fly', 0);

    expect(moveOnLabel(unstarted, fly)).toBe('Skip · next: Cable Fly');
    expect(moveOnLabel(started, fly)).toBe('Done · next: Cable Fly');
    expect(moveOnLabel(unstarted, undefined)).toBe('Skip');
    expect(moveOnLabel(started, undefined)).toBe('Done');
    expect(otherExerciseLabel(unstarted)).toBe('Do another first');
    expect(otherExerciseLabel(started)).toBe('Choose another');
  });

  it('counts what is done and to do in a Workout in progress, the current one to do', () => {
    const entryIn = (state: ExerciseState) => ({ state }) as Workout['entries'][number];
    const workoutOf = (...states: ExerciseState[]) =>
      workoutWith({ finishedAt: null, entries: states.map(entryIn) });

    expect(workoutProgress(workoutOf('done', 'current', 'to do', 'to do'))).toBe(
      '1 done · 3 to do',
    );
    expect(workoutProgress(workoutOf('current', 'to do'))).toBe('0 done · 2 to do');
    expect(workoutProgress(workoutOf('skipped', 'done', 'current'))).toBe(
      '1 done · 1 to do · 1 skipped',
    );
    expect(workoutProgress(workoutOf('done', 'skipped', 'skipped'))).toBe(
      '1 done · 0 to do · 2 skipped',
    );
  });

  it("counts an Exercise's Sets, warm-ups among them, and titles each state", () => {
    expect(setCount(1)).toBe('1 set');
    expect(setCount(4)).toBe('4 sets');
    expect(stateTitles).toEqual({
      done: 'Done',
      current: 'Current',
      'to do': 'To do',
      skipped: 'Skipped',
    });
  });

  it('says what stands in for the Sets of an Exercise with none logged', () => {
    const entryWith = (state: ExerciseState, planned: number) =>
      ({ state, plannedSets: Array(planned).fill({}) }) as Workout['entries'][number];

    expect(unloggedLine(entryWith('to do', 3))).toBe('3 sets planned');
    expect(unloggedLine(entryWith('current', 1))).toBe('1 set planned');
    expect(unloggedLine(entryWith('to do', 0))).toBe('No sets yet');
    expect(unloggedLine(entryWith('skipped', 2))).toBe('Skipped');
  });

  it('names the day a backfilled Workout is for', () => {
    expect(backfillTitle(workoutWith({ isBackfilled: true }))).toBe('Workout for 12 Sep');
    expect(backfillTitle(workoutWith(push))).toBeUndefined();
  });
});
