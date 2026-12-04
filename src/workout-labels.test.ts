import { createTestDatabase } from '@/core/test-database';
import { clockAt, doWorkoutWithEach, findExerciseByName } from '@/core/test-helpers';
import { createTracker, type NewWorkout, type Tracker, type Workout } from '@/core/tracker';
import { formatTimeOfDay } from '@/dates';

import {
  backfillTitle,
  doneWorkoutSummary,
  exercisesNotDone,
  finishedWorkoutWhen,
  lastDone,
  lastTimeForNextSet,
  loggedSetCount,
  moveOnLabel,
  nextSetHeading,
  otherExerciseLabel,
  setCount,
  setLabels,
  stateTitles,
  unloggedLine,
  workoutExercises,
  workoutName,
  workoutProgress,
} from './workout-labels';

// A Workout for the labels that go only by its dates, its Category or its
// Exercises' names. Where a label goes by where an Exercise stands, the
// Workout is one the tracker made (see startAndLog), so it's a shape the app
// really has.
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

// A Workout as the screens read it.
async function read(tracker: Tracker, id: string) {
  const workout = await tracker.getWorkout(id);
  if (!workout) throw new Error('No such Workout');
  return workout;
}

// Starts a Workout and adds each Exercise in turn, logging this many Sets of
// it. One with no Set goes last: it's then current, and finishing the Workout
// leaves it skipped.
async function startAndLog(
  tracker: Tracker,
  exercises: [name: string, sets: number][],
  start?: NewWorkout,
) {
  const workout = await tracker.startWorkout(start);
  for (const [name, sets] of exercises) {
    const exercise = await findExerciseByName(tracker, name);
    const entry = await tracker.addExerciseToWorkout(workout.id, exercise.id);
    for (let logged = 0; logged < sets; logged++) {
      await tracker.logSet(entry.id, { weight: 20, reps: 10 }, 'kg');
    }
  }
  return workout;
}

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

  it('heads the next Set with where it stands, warm-ups and working Sets counted apart', () => {
    const warmUp = { isWarmUp: true };
    const working = { isWarmUp: false };

    // A repeat, its two warm-ups first.
    expect(nextSetHeading([], [warmUp, warmUp, working, working, working])).toBe('Warm-up 1 of 2');
    expect(nextSetHeading([warmUp], [warmUp, working, working, working])).toBe('Warm-up 2 of 2');
    expect(nextSetHeading([warmUp, warmUp], [working, working, working])).toBe('Set 1 of 3');
    expect(nextSetHeading([warmUp, warmUp, working], [working, working])).toBe('Set 2 of 3');
    // An extra Set logged beyond the plan counts in the total.
    expect(nextSetHeading([working, working], [working, working])).toBe('Set 3 of 4');
    // With nothing planned, the number the next working Set gets, or a warm-up.
    expect(nextSetHeading([], [])).toBe('Set 1');
    expect(nextSetHeading([warmUp, working, working], [])).toBe('Set 3');
    expect(nextSetHeading([working], [], { isWarmUp: true })).toBe('Warm-up');
    // A new Set marked as a warm-up says nothing while one is planned: the
    // planned Set is the next one.
    expect(nextSetHeading([], [working], { isWarmUp: true })).toBe('Set 1 of 1');
  });

  it('picks the Set from last time that the next one matches', () => {
    const warmUp = { isWarmUp: true };
    const working = { isWarmUp: false };
    // Last time keeps working Sets only.
    const last = ['60 × 8', '62.5 × 6', '65 × 5'];

    expect(lastTimeForNextSet(last, [], [warmUp, working, working])).toBeUndefined();
    expect(lastTimeForNextSet(last, [warmUp], [working, working])).toBe('60 × 8');
    expect(lastTimeForNextSet(last, [warmUp, working], [working])).toBe('62.5 × 6');
    // With nothing planned, the new Set: the next working one, or a warm-up.
    expect(lastTimeForNextSet(last, [working], [])).toBe('62.5 × 6');
    expect(lastTimeForNextSet(last, [working], [], { isWarmUp: true })).toBeUndefined();
    // Past what last time had.
    expect(lastTimeForNextSet(last, [working, working, working], [])).toBeUndefined();
  });

  it('counts the Sets logged so far', () => {
    expect(loggedSetCount(1)).toBe('1 set logged');
    expect(loggedSetCount(3)).toBe('3 sets logged');
  });

  it("says how many Exercises finishing leaves not done, and nothing when they're all done", async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await doWorkoutWithEach(tracker, ['Squat', 'Lunge', 'Leg Press']);
    const { id } = await tracker.startWorkout({ repeatOf: done.id });
    const [squat, lunge, legPress] = (await read(tracker, id)).entries;
    const notDone = async () => exercisesNotDone(await read(tracker, id));
    const set = { weight: 100, reps: 5 };

    // One skipped and one still to do: neither was done.
    await tracker.endExercise(squat.id);
    await tracker.logSet(lunge.id, set, 'kg');
    expect(await notDone()).toBe("2 exercises weren't done.");
    await tracker.endExercise(lunge.id);
    await tracker.logSet(legPress.id, set, 'kg');
    expect(await notDone()).toBe("1 exercise wasn't done.");
    await tracker.doExerciseNow(squat.id);
    await tracker.logSet(squat.id, set, 'kg');
    expect(await notDone()).toBeUndefined();
  });

  it("sums up a finished Workout for Today's card: when it took place, its Exercises and its Sets", async () => {
    const clock = clockAt('2026-09-12T18:00:00');
    const tracker = createTracker(createTestDatabase(), clock);
    // Done from 6:00 PM to 7:05 PM, with this many Sets of each Exercise.
    const done = async (exercises: [name: string, sets: number][], start?: NewWorkout) => {
      clock.setTime('2026-09-12T18:00:00');
      const { id } = await startAndLog(tracker, exercises, start);
      clock.setTime('2026-09-12T19:05:00');
      await tracker.finishWorkout(id);
      return read(tracker, id);
    };
    const workout = await done([
      ['Bench Press', 3],
      ['Dip', 1],
    ]);
    const times = `${formatTimeOfDay(workout.startedAt)} – ${formatTimeOfDay(workout.finishedAt!)}`;

    expect(doneWorkoutSummary(workout)).toBe(`${times} · 2 exercises · 4 sets`);
    // The card's first line is the Workout's name, and the summary is the same
    // under either.
    expect(workoutName(workout)).toBe('Workout');
    const category = await tracker.createCategory('Push');
    const inPush = await done(
      [
        ['Bench Press', 3],
        ['Dip', 1],
      ],
      { categoryId: category.id },
    );
    expect([workoutName(inPush), doneWorkoutSummary(inPush)]).toEqual([
      'Push',
      `${times} · 2 exercises · 4 sets`,
    ]);
    // One of each reads as one, and an Exercise done twice counts once.
    expect(doneWorkoutSummary(await done([['Bench Press', 1]]))).toBe(
      `${times} · 1 exercise · 1 set`,
    );
    const benchTwice = await done([
      ['Bench Press', 2],
      ['Bench Press', 1],
    ]);
    expect(doneWorkoutSummary(benchTwice)).toBe(`${times} · 1 exercise · 3 sets`);
    // A skipped Exercise wasn't done.
    const dipSkipped = await done([
      ['Bench Press', 2],
      ['Dip', 0],
    ]);
    expect(dipSkipped.entries.map(entry => entry.state)).toEqual(['done', 'skipped']);
    expect(doneWorkoutSummary(dipSkipped)).toBe(`${times} · 1 exercise · 2 sets`);
  });

  it('names the way on from the current Exercise: Skip before a Set, Done after, then the next', async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await doWorkoutWithEach(tracker, ['Bench Press', 'Cable Fly']);
    const { id } = await tracker.startWorkout({ repeatOf: done.id });
    const [bench, fly] = (await read(tracker, id)).entries;
    // Both buttons' labels, from the Workout as its screen reads it.
    const waysOn = async () => {
      const workout = await read(tracker, id);
      const entry = (entryId: string | null) => workout.entries.find(each => each.id === entryId);
      const current = entry(workout.currentEntryId)!;
      return [moveOnLabel(current, entry(workout.nextEntryId)), otherExerciseLabel(current)];
    };

    expect(await waysOn()).toEqual(['Skip · next: Cable Fly', 'Do another first']);
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    expect(await waysOn()).toEqual(['Done · next: Cable Fly', 'Choose another']);
    // On the last Exercise there's no next one to name.
    await tracker.endExercise(bench.id);
    expect(await waysOn()).toEqual(['Skip', 'Do another first']);
    await tracker.logSet(fly.id, { weight: 15, reps: 12 }, 'kg');
    expect(await waysOn()).toEqual(['Done', 'Choose another']);
  });

  it('counts what is done and to do in a Workout in progress, the current one to do', async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await doWorkoutWithEach(tracker, ['Bench Press', 'Dip', 'Cable Fly']);
    const { id } = await tracker.startWorkout({ repeatOf: done.id });
    const [bench, dip, fly] = (await read(tracker, id)).entries;
    const progress = async () => workoutProgress(await read(tracker, id));

    expect(await progress()).toBe('0 done · 3 to do');
    // With a Set it's still the current one, to do until the lifter moves on.
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    expect(await progress()).toBe('0 done · 3 to do');
    await tracker.endExercise(bench.id);
    expect(await progress()).toBe('1 done · 2 to do');
    await tracker.endExercise(dip.id);
    expect(await progress()).toBe('1 done · 1 to do · 1 skipped');
    await tracker.endExercise(fly.id);
    expect(await progress()).toBe('1 done · 0 to do · 2 skipped');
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

  it('says what stands in for the Sets of an Exercise with none logged', async () => {
    const tracker = createTracker(createTestDatabase());
    // Squat was added and left, so it was skipped, and it has never been done.
    const before = await startAndLog(tracker, [
      ['Dip', 1],
      ['Bench Press', 3],
      ['Cable Fly', 2],
      ['Squat', 0],
    ]);
    await tracker.finishWorkout(before.id);
    const { id } = await tracker.startWorkout({ repeatOf: before.id });
    // Doing Cable Fly first, then skipping it, goes back to Dip.
    const flyId = (await read(tracker, id)).entries[2].id;
    await tracker.doExerciseNow(flyId);
    await tracker.endExercise(flyId);

    const [dip, bench, fly, squat] = (await read(tracker, id)).entries;
    expect([dip, bench, fly, squat].map(entry => entry.state)).toEqual([
      'current',
      'to do',
      'skipped',
      'to do',
    ]);
    expect(unloggedLine(bench)).toBe('3 sets planned');
    expect(unloggedLine(dip)).toBe('1 set planned');
    expect(unloggedLine(squat)).toBe('No sets yet');
    expect(unloggedLine(fly)).toBe('Skipped');
    // In History, the Exercise left with no Set reads the same.
    const [, , , squatBefore] = (await read(tracker, before.id)).entries;
    expect(unloggedLine(squatBefore)).toBe('Skipped');
  });

  it('names the day a backfilled Workout is for', () => {
    expect(backfillTitle(workoutWith({ isBackfilled: true }))).toBe('Workout for 12 Sep');
    expect(backfillTitle(workoutWith(push))).toBeUndefined();
  });
});
