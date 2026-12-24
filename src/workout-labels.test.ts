import { createTestDatabase } from '@/core/test-database';
import {
  clockAt,
  createCategoryCalled,
  doWorkoutWithEach,
  findExerciseByName,
  startTestWorkout,
  startWorkoutWithEach,
  type TestStart,
} from '@/core/test-helpers';
import {
  createTracker,
  pageHolding,
  type BlockSettings,
  type Tracker,
  type Workout,
} from '@/core/tracker';
import { formatTimeOfDay } from '@/dates';

import {
  backfillTitle,
  doneLabel,
  doneWorkoutSummary,
  exercisesLeftOut,
  finishedWorkoutWhen,
  inProgressLine,
  inProgressTitle,
  exerciseLines,
  firstLines,
  lastDone,
  lastTimeLine,
  recordedLines,
  lengthRange,
  nextUpLabel,
  loggedSetCount,
  loggedSetsOf,
  setCount,
  setLabels,
  unloggedLine,
  workoutName,
  usuallyTakes,
  withUsualLength,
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
    startedInCategory: false,
    entries: [],
    currentEntryId: null,
    latestEntryId: null,
    endReached: false,
    nextEntryId: null,
    ...changes,
  };
}

const push = { categoryId: 'c1', categoryName: 'Push' };

// A Workout as the screens read it.
// The Exercises of the page Done goes to: the next Exercise, with the rest
// of its Superset or its Interval block when it's in one.
function nextPageOf(workout: Workout) {
  const next = pageHolding(workout.entries, workout.nextEntryId);
  return next.length > 0 ? next : undefined;
}

const amrap: BlockSettings = { format: 'amrap', lengthSeconds: 600 };

// Adds an Interval block of Burpee to the Workout in progress, at the place
// reached.
async function addBurpeeBlock(tracker: Tracker, workoutId: string, settings = amrap) {
  const burpee = await findExerciseByName(tracker, 'Burpee');
  return tracker.addIntervalBlock(workoutId, {
    settings,
    exercises: [{ exerciseId: burpee.id, weight: null, weightUnit: 'kg', targetReps: 10 }],
  });
}

async function read(tracker: Tracker, id: string) {
  const workout = await tracker.getWorkout(id);
  if (!workout) throw new Error('No such Workout');
  return workout;
}

// Starts a Workout and adds each Exercise in turn, logging this many Sets of
// it. One with no Set goes last: it's then current, and finishing the Workout
// leaves it out.
async function startAndLog(
  tracker: Tracker,
  exercises: [name: string, sets: number][],
  start?: TestStart,
) {
  const workout = await startTestWorkout(tracker, start);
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

  it('says how long ago a Workout was done, and its date once two weeks have passed', () => {
    expect(lastDone('2026-11-16', '2026-11-16')).toBe('today');
    expect(lastDone('2026-11-15', '2026-11-16')).toBe('yesterday');
    expect(lastDone('2026-11-07', '2026-11-16')).toBe('9 days ago');
    expect(lastDone('2026-11-03', '2026-11-16')).toBe('13 days ago');
    expect(lastDone('2026-11-02', '2026-11-16')).toBe('2 Nov');
    // Across a change of the clocks, and a month's end.
    expect(lastDone('2026-10-29', '2026-11-04')).toBe('6 days ago');
  });

  it('marks warm-ups W and numbers working Sets among themselves', () => {
    const warmUp = { isWarmUp: true, isDrop: false };
    const working = { isWarmUp: false, isDrop: false };

    expect(setLabels([warmUp, working, warmUp, working])).toEqual(['W', '1', 'W', '2']);
    expect(setLabels([])).toEqual([]);
  });

  it('marks drops D, numbered among the drops of their Set', () => {
    const working = { isWarmUp: false, isDrop: false };
    const drop = { isWarmUp: false, isDrop: true };

    expect(setLabels([working, drop, drop, working, drop])).toEqual(['1', 'D1', 'D2', '2', 'D1']);
  });

  it('counts the Sets logged so far', () => {
    expect(loggedSetCount(0)).toBe('No sets logged yet');
    expect(loggedSetCount(1)).toBe('1 set logged');
    expect(loggedSetCount(3)).toBe('3 sets logged');
  });

  it("counts the Sets logged in a Workout, across its Exercises", async () => {
    const tracker = createTracker(createTestDatabase());
    const empty = await startAndLog(tracker, []);
    expect(loggedSetsOf((await tracker.getWorkout(empty.id))!)).toBe('No sets logged yet');
    await tracker.discardWorkout(empty.id);

    const workout = await startAndLog(tracker, [['Bench Press', 2], ['Dip', 1]]);

    expect(loggedSetsOf((await tracker.getWorkout(workout.id))!)).toBe('3 sets logged');
  });

  it('counts the Interval blocks started too, so a Workout of blocks reads as begun', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await tracker.startWorkout();
    const block = await addBurpeeBlock(tracker, workout.id);
    expect(loggedSetsOf(await read(tracker, workout.id))).toBe('No sets logged yet');

    await tracker.startIntervalBlock(block.id);
    expect(loggedSetsOf(await read(tracker, workout.id))).toBe('1 interval block started');

    await tracker.endIntervalBlock(block.id);
    const bench = await findExerciseByName(tracker, 'Bench Press');
    const entry = await tracker.addExerciseToWorkout(workout.id, bench.id);
    await tracker.logSet(entry.id, { weight: 60, reps: 8 }, 'kg');
    expect(loggedSetsOf(await read(tracker, workout.id))).toBe(
      '1 set logged · 1 interval block started',
    );
  });

  it('says how many Exercises finishing leaves out, and nothing when they all have a Set', async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await doWorkoutWithEach(tracker, ['Squat', 'Lunge', 'Leg Press']);
    const { id } = await tracker.startWorkout({ repeatOf: done.id });
    const [squat, lunge, legPress] = (await read(tracker, id)).entries;
    const leftOut = async () => exercisesLeftOut(await read(tracker, id));
    const set = { weight: 100, reps: 5 };

    // The two still to do have no Set.
    await tracker.logSet(squat.id, set, 'kg');
    expect(await leftOut()).toBe('2 exercises with no sets will be left out.');
    await tracker.endExercise(squat.id);
    await tracker.logSet(lunge.id, set, 'kg');
    expect(await leftOut()).toBe('1 exercise with no sets will be left out.');
    await tracker.endExercise(lunge.id);
    await tracker.logSet(legPress.id, set, 'kg');
    expect(await leftOut()).toBeUndefined();
  });

  it('counts the Interval blocks not started that finishing leaves out, with the Exercises', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await startAndLog(tracker, [['Squat', 1]]);
    const leftOut = async () => exercisesLeftOut(await read(tracker, workout.id));

    const block = await addBurpeeBlock(tracker, workout.id);
    expect(await leftOut()).toBe('1 interval block not started will be left out.');
    const dip = await findExerciseByName(tracker, 'Dip');
    await tracker.addExerciseToWorkout(workout.id, dip.id);
    await addBurpeeBlock(tracker, workout.id);
    expect(await leftOut()).toBe(
      '1 exercise with no sets and 2 interval blocks not started will be left out.',
    );

    const { entries } = await read(tracker, workout.id);
    const blockEntry = entries.find(entry => entry.inBlock?.block.id === block.id)!;
    await tracker.doExerciseNow(blockEntry.id);
    await tracker.startIntervalBlock(block.id);
    expect(await leftOut()).toBe(
      '1 exercise with no sets and 1 interval block not started will be left out.',
    );
  });

  it("sums up a finished Workout for Today's card: when it took place, its Exercises and its Sets", async () => {
    const clock = clockAt('2026-09-12T18:00:00');
    const tracker = createTracker(createTestDatabase(), clock);
    // Done from 6:00 PM to 7:05 PM, with this many Sets of each Exercise.
    const done = async (exercises: [name: string, sets: number][], start?: TestStart) => {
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
    const category = await createCategoryCalled(tracker, 'Push');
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
    // A skipped Exercise wasn't done, and finishing left it out.
    const dipSkipped = await done([
      ['Bench Press', 2],
      ['Dip', 0],
    ]);
    expect(dipSkipped.entries.map(entry => entry.state)).toEqual(['done']);
    expect(doneWorkoutSummary(dipSkipped)).toBe(`${times} · 1 exercise · 2 sets`);
  });

  it("leaves a finished Workout's Interval blocks out of its summary, which has a line each", async () => {
    const clock = clockAt('2026-09-12T18:00:00');
    const tracker = createTracker(createTestDatabase(), clock);
    // Squat, then a block, or the block alone.
    const done = async (squatSets: number) => {
      clock.setTime('2026-09-12T18:00:00');
      const workout = await startAndLog(tracker, squatSets > 0 ? [['Squat', squatSets]] : []);
      const [squat] = (await read(tracker, workout.id)).entries;
      if (squat) await tracker.endExercise(squat.id);
      const block = await addBurpeeBlock(tracker, workout.id);
      await tracker.startIntervalBlock(block.id);
      clock.setTime('2026-09-12T19:05:00');
      await tracker.finishWorkout(workout.id);
      return read(tracker, workout.id);
    };
    const withSquat = await done(2);
    const { startedAt, finishedAt } = withSquat;
    const times = `${formatTimeOfDay(startedAt)} – ${formatTimeOfDay(finishedAt!)}`;

    expect(doneWorkoutSummary(withSquat)).toBe(`${times} · 1 exercise · 2 sets`);
    expect(doneWorkoutSummary(await done(0))).toBe(times);
  });

  it('names the Exercise Done goes to, and none from the last', async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await doWorkoutWithEach(tracker, ['Bench Press', 'Cable Fly']);
    const { id } = await tracker.startWorkout({ repeatOf: done.id });
    const [bench, fly] = (await read(tracker, id)).entries;
    // Done's label, from the Workout as its screen reads it.
    const label = async () => {
      const workout = await read(tracker, id);
      return doneLabel(nextPageOf(workout));
    };

    expect(await label()).toBe('Next exercise: Cable Fly');
    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.endExercise(bench.id);
    expect(await label()).toBe('Done');
    expect((await read(tracker, id)).currentEntryId).toBe(fly.id);
  });

  it('says a Superset is next, rather than naming one of its Exercises', async () => {
    const tracker = createTracker(createTestDatabase());
    const set = { weight: 60, reps: 8 };
    const {
      workout,
      entries: [bench, row],
    } = await startWorkoutWithEach(tracker, ['Bench Press', 'Barbell Row']);
    await tracker.logSet(bench.id, set, 'kg');
    await tracker.endExercise(bench.id);
    const fly = await findExerciseByName(tracker, 'Cable Fly');
    const joined = await tracker.supersetWith(row.id, { exerciseId: fly.id });
    await tracker.logSet(row.id, set, 'kg');
    await tracker.logSet(joined.id, set, 'kg');
    await tracker.finishWorkout(workout.id);

    const repeat = await tracker.startWorkout({ repeatOf: workout.id });

    expect(doneLabel(nextPageOf(await read(tracker, repeat.id)))).toBe('Next: Superset');
  });

  it('names an Interval block next by its format', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await startAndLog(tracker, [['Squat', 1]]);
    const [squat] = (await read(tracker, workout.id)).entries;
    await tracker.endExercise(squat.id);
    const block = await addBurpeeBlock(tracker, workout.id);
    await tracker.startIntervalBlock(block.id);
    await tracker.finishWorkout(workout.id);

    const repeat = await tracker.startWorkout({ repeatOf: workout.id });

    expect(doneLabel(nextPageOf(await read(tracker, repeat.id)))).toBe('Next: AMRAP');
  });

  it("counts an Exercise's Sets, warm-ups among them", () => {
    expect(setCount(1)).toBe('1 set');
    expect(setCount(4)).toBe('4 sets');
  });

  it('says what stands in for the Sets of an Exercise with none logged', async () => {
    const tracker = createTracker(createTestDatabase());
    const before = await startAndLog(tracker, [
      ['Dip', 1],
      ['Bench Press', 3],
      ['Cable Fly', 2],
    ]);
    await tracker.finishWorkout(before.id);
    // Squat, never done, is added in History afterwards, with no Set.
    await tracker.addExerciseToWorkout(before.id, (await findExerciseByName(tracker, 'Squat')).id);
    const { id } = await tracker.startWorkout({ repeatOf: before.id });

    const [dip, bench, fly, squat] = (await read(tracker, id)).entries;
    expect([dip, bench, fly, squat].map(entry => entry.state)).toEqual([
      'current',
      'to do',
      'to do',
      'to do',
    ]);
    expect(unloggedLine(bench)).toBe('3 sets planned');
    expect(unloggedLine(dip)).toBe('1 set planned');
    expect(unloggedLine(fly)).toBe('2 sets planned');
    expect(unloggedLine(squat)).toBe('No sets yet');
    // In History, the Exercise added with no Set reads the same.
    const [, , , squatBefore] = (await read(tracker, before.id)).entries;
    expect(unloggedLine(squatBefore)).toBe('Skipped');
  });

  it('calls a Workout in progress by its name, with its day when backfilled', () => {
    expect(inProgressTitle(workoutWith({ ...push, isBackfilled: true }))).toBe('Push for 12 Sep');
    expect(inProgressTitle(workoutWith(push))).toBe('Push');
    expect(inProgressTitle(workoutWith({}))).toBe('Workout');
  });

  it('leads the line of a Workout in progress with how long it has run', () => {
    const started = workoutWith({ ...push, finishedAt: null });
    const at = (minutes: number, seconds = 0) =>
      new Date(started.startedAt.getTime() + (minutes * 60 + seconds) * 1000);

    expect(inProgressLine(started, at(0))).toBe('0:00 · No sets logged yet');
    expect(inProgressLine(started, at(12, 34))).toBe('12:34 · No sets logged yet');
    expect(inProgressLine(started, at(65, 9))).toBe('1:05:09 · No sets logged yet');
  });

  it("gives a backfilled Workout in progress no time, as its times are only when it's typed in", () => {
    const backfilled = workoutWith({ ...push, isBackfilled: true, finishedAt: null });

    expect(inProgressLine(backfilled, new Date(2026, 8, 12, 18, 30))).toBe('No sets logged yet');
  });

  it('names the day a backfilled Workout is for', () => {
    expect(backfillTitle(workoutWith({ isBackfilled: true }))).toBe('Workout for 12 Sep');
    expect(backfillTitle(workoutWith({ ...push, isBackfilled: true }))).toBe('Push for 12 Sep');
    expect(backfillTitle(workoutWith(push))).toBeUndefined();
  });
});

describe('About how long a Workout takes', () => {
  const ofKind = (minutes: number) => ({ median: minutes * 60_000, sameKind: true });
  const fromCategory = (minutes: number) => ({ median: minutes * 60_000, sameKind: false });

  it('is 5 minutes either side of the median for Workouts of its kind', () => {
    expect(lengthRange(ofKind(55))).toBe('50–60 min');
    expect(lengthRange(ofKind(90))).toBe('85–95 min');
  });

  it("is 15 minutes either side of the Category's median", () => {
    expect(lengthRange(fromCategory(55))).toBe('40–70 min');
    expect(lengthRange(fromCategory(90))).toBe('75–105 min');
  });

  it('rounds the median to the nearest 5 minutes first', () => {
    expect(lengthRange(ofKind(53))).toBe('50–60 min');
    expect(lengthRange(ofKind(52))).toBe('45–55 min');
    expect(lengthRange(fromCategory(57.4))).toBe('40–70 min');
  });

  it('never goes under 5 minutes', () => {
    expect(lengthRange(ofKind(6))).toBe('5–10 min');
    expect(lengthRange(ofKind(0))).toBe('5–10 min');
    expect(lengthRange(fromCategory(12))).toBe('5–25 min');
  });

  it('leads a row on S38, and is left out with nothing to go by', () => {
    expect(withUsualLength('Bench Press, Dip', ofKind(55))).toBe('50–60 min · Bench Press, Dip');
    expect(withUsualLength('3 days ago', fromCategory(55))).toBe('40–70 min · 3 days ago');
    expect(withUsualLength('Bench Press, Dip', null)).toBe('Bench Press, Dip');
    expect(withUsualLength('Bench Press, Dip', undefined)).toBe('Bench Press, Dip');
  });

  it("names the Category on S11 and S43 when it's the Category's", () => {
    expect(usuallyTakes(ofKind(55), 'Push')).toBe('Usually takes 50–60 min');
    expect(usuallyTakes(fromCategory(55), 'Push')).toBe('Push workouts take 40–70 min');
    expect(usuallyTakes(ofKind(55), null)).toBe('Usually takes 50–60 min');
    expect(usuallyTakes(null, 'Push')).toBeUndefined();
  });

  it("goes in Next up's label", () => {
    expect(nextUpLabel(ofKind(55))).toBe('Next up · 50–60 min');
    expect(nextUpLabel(null)).toBe('Next up');
  });
});

describe('Last time, in a line', () => {
  type Entry = Parameters<typeof lastTimeLine>[0];
  const exercise = { trackingType: 'weighted' } as Entry['exercise'];
  const weight = { weight: 65, displayWeight: { value: 65, unit: 'kg' } };
  const sets = [8, 7].map(reps => ({ ...weight, reps })) as NonNullable<
    Entry['lastTime']
  >['sets'];
  const entry: Entry = { exercise, lastTime: { localDate: '2025-12-20', sets } };

  it('says when it was and the sets chosen from it, each kept in one piece', () => {
    expect(lastTimeLine(entry, sets)).toBe(
      'Last time, 20 Dec 2025: 65\u00a0kg\u00a0×\u00a08, 65\u00a0kg\u00a0×\u00a07',
    );
  });

  it('says just when it was with no set chosen, as for a warm-up', () => {
    expect(lastTimeLine(entry, [])).toBe('Last time, 20 Dec 2025');
  });

  it("is nothing for an Exercise that wasn't done before", () => {
    expect(lastTimeLine({ exercise, lastTime: null }, [])).toBeNull();
  });
});

describe('A past Exercise, a line per weight', () => {
  const set = (
    weight: number | null,
    reps: number,
    { isWarmUp = false, isDrop = false, unit = 'kg' as 'kg' | 'lb' } = {},
  ) => ({
    weight,
    displayWeight: weight === null ? null : { value: weight, unit },
    reps,
    isWarmUp,
    isDrop,
  });
  const lines = (...args: Parameters<typeof recordedLines>) =>
    recordedLines(...args).map(({ kind, text }) => `${kind}: ${text}`);

  it('puts Sets in a row at one weight on one line, their reps in turn', () => {
    expect(lines('weighted', [set(65, 8), set(65, 8), set(62.5, 7), set(65, 6)])).toEqual([
      'working: 65 kg × 8, 8',
      'working: 62.5 kg × 7',
      'working: 65 kg × 6',
    ]);
  });

  it('gives warm-ups lines of their own', () => {
    expect(
      lines('weighted', [set(40, 10, { isWarmUp: true }), set(40, 8, { isWarmUp: true }), set(40, 8)]),
    ).toEqual(['warm-up: 40 kg × 10, 8', 'working: 40 kg × 8']);
  });

  it('puts each drop under its Set, which a Set after it at that weight does not join', () => {
    expect(
      lines('weighted', [
        set(15, 12),
        set(10, 10, { isDrop: true }),
        set(7.5, 8, { isDrop: true }),
        set(15, 11),
        set(15, 10),
      ]),
    ).toEqual([
      'working: 15 kg × 12',
      'drop: 10 kg × 10',
      'drop: 7.5 kg × 8',
      'working: 15 kg × 11, 10',
    ]);
  });

  it('writes bodyweight as a Set is written', () => {
    expect(lines('bodyweight', [set(null, 12), set(12.5, 8), set(12.5, 7), set(-10, 5)])).toEqual([
      'working: Bodyweight × 12',
      'working: Bodyweight + 12.5 kg × 8, 7',
      'working: Bodyweight − 10 kg × 5',
    ]);
  });

  it('goes by the weight shown, in its unit', () => {
    expect(lines('weighted', [set(60, 5), set(60, 5, { unit: 'lb' })])).toEqual([
      'working: 60 kg × 5',
      'working: 60 lb × 5',
    ]);
  });

  it('has no lines with no Sets', () => {
    expect(recordedLines('weighted', [])).toEqual([]);
  });
});

describe("A Workout's lines, to start it from", () => {
  type Entry = Parameters<typeof exerciseLines>[0][number];
  const entry = (
    name: string,
    { superset = null, block = null }: { superset?: string | null; block?: string | null } = {},
  ) =>
    ({
      id: name,
      supersetId: superset,
      intervalBlockId: block,
      inBlock: block ? { block: { id: block, settings: { format: 'emom' } } } : null,
      exercise: { name },
    }) as unknown as Entry;

  it('lists an Exercise by name, a Superset joined, and a block by its format', () => {
    expect(
      exerciseLines([
        entry('Bench Press'),
        entry('Lateral Raise', { superset: 's' }),
        entry('Triceps Pushdown', { superset: 's' }),
        entry('Kettlebell Swing', { block: 'b' }),
        entry('Box Jump', { block: 'b' }),
        entry('Dip'),
      ]),
    ).toEqual([
      'Bench Press',
      'Lateral Raise + Triceps Pushdown',
      'EMOM · Kettlebell Swing, Box Jump',
      'Dip',
    ]);
  });

  it('lists a line the Workout holds twice once', () => {
    expect(exerciseLines([entry('Bench Press'), entry('Dip'), entry('Bench Press')])).toEqual([
      'Bench Press',
      'Dip',
    ]);
  });

  it('keeps the first few, and says how many more, unless one more would say it', () => {
    const six = ['a', 'b', 'c', 'd', 'e', 'f'];
    expect(firstLines(six, 4)).toEqual({ lines: ['a', 'b', 'c', 'd'], more: 2 });
    expect(firstLines(six.slice(0, 5), 4)).toEqual({ lines: six.slice(0, 5), more: 0 });
    expect(firstLines(six.slice(0, 2), 4)).toEqual({ lines: ['a', 'b'], more: 0 });
  });
});
