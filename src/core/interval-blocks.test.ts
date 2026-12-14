import { createTestDatabase } from './test-database';
import {
  clockAt,
  createCategoryCalled,
  entriesOf,
  findExerciseByName,
  startWorkoutWith,
  startsWithOf,
} from './test-helpers';
import {
  createTracker,
  readClock,
  resultOf,
  type BlockSettings,
  type BlockSetup,
  type Tracker,
} from './tracker';

const tabata: BlockSettings = {
  format: 'tabata',
  workSeconds: 20,
  restSeconds: 10,
  intervals: 8,
  tabatas: 1,
  restBetweenSeconds: 60,
};
const hiit: BlockSettings = {
  format: 'hiit',
  workSeconds: 40,
  restSeconds: 20,
  rounds: 3,
  restBetweenSeconds: 60,
};
const emom: BlockSettings = { format: 'emom', lengthSeconds: 600, periodSeconds: 60 };
const amrap: BlockSettings = { format: 'amrap', lengthSeconds: 600 };

// A block of these Exercises, by name, Kettlebell Swing at 16 kg, each with
// `targetReps`.
async function setUp(
  tracker: Tracker,
  settings: BlockSettings,
  names: string[],
  targetReps: number | null = null,
): Promise<BlockSetup> {
  const exercises = [];
  for (const name of names) {
    const exercise = await findExerciseByName(tracker, name);
    const weight = exercise.trackingType === 'weighted' ? 16 : null;
    exercises.push({ exerciseId: exercise.id, weight, weightUnit: 'kg' as const, targetReps });
  }
  return { settings, exercises };
}

function fresh(time = '2026-12-12T18:00:00-05:00') {
  const clock = clockAt(time);
  const tracker = createTracker(createTestDatabase(), clock);
  return { tracker, clock };
}

// The Workout's Exercises by name, those of a block bracketed together.
async function shapeOf(tracker: Tracker, workoutId: string) {
  const shape: (string | string[])[] = [];
  let last: string | null = null;
  for (const entry of await entriesOf(tracker, workoutId)) {
    const blockId = entry.inBlock?.block.id ?? null;
    const group = shape[shape.length - 1];
    if (blockId !== null && blockId === last && Array.isArray(group)) {
      group.push(entry.exercise.name);
    }
    else shape.push(blockId === null ? entry.exercise.name : [entry.exercise.name]);
    last = blockId;
  }
  return shape;
}

// The block's first Exercise as the Workout reads it, with the block.
async function blockIn(tracker: Tracker, workoutId: string, blockId: string) {
  const entries = await entriesOf(tracker, workoutId);
  const entry = entries.find(each => each.inBlock?.block.id === blockId);
  if (!entry?.inBlock) throw new Error('No such block in the Workout');
  return { entry, block: entry.inBlock.block, entries };
}

// Where the block's clock stands now.
async function readingOf(tracker: Tracker, workoutId: string, blockId: string, now: Date) {
  const { block, entries } = await blockIn(tracker, workoutId, blockId);
  const count = entries.filter(entry => entry.inBlock?.block.id === blockId).length;
  return readClock(block.settings, count, block.clock, now);
}

// Starts the block and runs its clock to `seconds` into the block, past the
// get-ready.
async function runTo(tracker: Tracker, clock: ReturnType<typeof clockAt>, blockId: string) {
  await tracker.startIntervalBlock(blockId);
  return (seconds: number) =>
    clock.setTime(new Date(clock.now().getTime() + seconds * 1000).toISOString());
}

describe('Adding an Interval block', () => {
  it('puts its Exercises in at the place reached, together, as one page, its first current', async () => {
    const { tracker } = fresh();
    const { workout, entry } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');

    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, tabata, ['Burpee', 'Kettlebell Swing']),
    );

    expect(await shapeOf(tracker, workout.id)).toEqual(['Squat', ['Burpee', 'Kettlebell Swing']]);
    const read = await tracker.getWorkout(workout.id);
    const first = read?.entries.find(each => each.inBlock?.block.id === block.id);
    expect(read?.currentEntryId).toBe(first?.id);
    expect(read?.latestEntryId).toBe(first?.id);
    expect(first?.inBlock).toMatchObject({
      weight: null,
      targetReps: null,
      block: { settings: tabata, clock: { startedAt: null } },
    });
    expect(read?.entries[2].inBlock).toMatchObject({ weight: 16, weightUnit: 'kg' });
  });

  it('goes before an Exercise reached but not begun, which comes next', async () => {
    const { tracker } = fresh();
    const { workout } = await startWorkoutWith(tracker, 'Squat');

    await tracker.addIntervalBlock(workout.id, await setUp(tracker, hiit, ['Burpee']));

    expect(await shapeOf(tracker, workout.id)).toEqual([['Burpee'], 'Squat']);
  });

  it('is refused without an Exercise, a weight for a weighted one, or EMOM and AMRAP targets', async () => {
    const { tracker } = fresh();
    const { workout } = await startWorkoutWith(tracker, 'Squat');
    const swing = await findExerciseByName(tracker, 'Kettlebell Swing');

    await expect(
      tracker.addIntervalBlock(workout.id, { settings: hiit, exercises: [] }),
    ).rejects.toThrow('An interval block needs at least one exercise');
    await expect(
      tracker.addIntervalBlock(workout.id, {
        settings: hiit,
        exercises: [{ exerciseId: swing.id, weight: null, weightUnit: 'kg', targetReps: null }],
      }),
    ).rejects.toThrow("Fill in each weighted exercise's weight");
    await expect(
      tracker.addIntervalBlock(workout.id, await setUp(tracker, emom, ['Burpee'])),
    ).rejects.toThrow("Fill in each exercise's target reps");
    // A target typed, but out of bounds, says the bounds.
    for (const target of [0, 1000, 2.5]) {
      await expect(
        tracker.addIntervalBlock(workout.id, await setUp(tracker, emom, ['Burpee'], target)),
      ).rejects.toThrow('Target reps must be a whole number from 1 to 999');
    }
    await expect(
      tracker.addIntervalBlock(
        workout.id,
        await setUp(tracker, { ...emom, periodSeconds: 90 }, ['Burpee'], 10),
      ),
    ).rejects.toThrow('Length must be a whole number of 90 s periods, such as 9 or 12 min');
    expect(await shapeOf(tracker, workout.id)).toEqual(['Squat']);
  });

  it("is refused for a number out of bounds, said in its box's words and unit", async () => {
    const { tracker } = fresh();
    const { workout } = await startWorkoutWith(tracker, 'Squat');
    const add = async (settings: BlockSettings) =>
      tracker.addIntervalBlock(workout.id, await setUp(tracker, settings, ['Burpee'], 10));

    await expect(add({ ...hiit, workSeconds: 0 })).rejects.toThrow('Work must be at least 1 s');
    await expect(add({ ...hiit, workSeconds: 2.5 })).rejects.toThrow(
      'Work must be a whole number of seconds',
    );
    await expect(add({ ...hiit, restSeconds: -5 })).rejects.toThrow("Rest can't be negative");
    await expect(add({ ...tabata, restBetweenSeconds: 90_000 })).rejects.toThrow(
      'Rest between Tabatas must be at most 24 hours',
    );
    await expect(add({ ...hiit, rounds: 0 })).rejects.toThrow(
      'Rounds must be a whole number, at least 1',
    );
    await expect(add({ ...hiit, rounds: 1000 })).rejects.toThrow('Rounds must be at most 999');
    await expect(add({ format: 'amrap', lengthSeconds: 0 })).rejects.toThrow(
      'Length must be more than 0 min',
    );
    await expect(add({ ...emom, periodSeconds: 0 })).rejects.toThrow('Every must be at least 1 s');
    await expect(add({ ...emom, periodSeconds: 120, lengthSeconds: 60 })).rejects.toThrow(
      'Length must be a whole number of 120 s periods, such as 2 min',
    );
    // Only lengths it would take: none past 24 hours.
    await expect(add({ ...emom, periodSeconds: 7, lengthSeconds: 1439 * 60 })).rejects.toThrow(
      'Length must be a whole number of 7 s periods, such as 1435 min',
    );
    expect(await shapeOf(tracker, workout.id)).toEqual(['Squat']);
  });

  it("takes no Sets for its Exercises: what's done is the block's", async () => {
    const { tracker } = fresh();
    const workout = await tracker.startWorkout();
    await tracker.addIntervalBlock(workout.id, await setUp(tracker, hiit, ['Burpee']));
    const [entry] = await entriesOf(tracker, workout.id);

    await expect(tracker.logSet(entry.id, { weight: null, reps: 10 }, 'kg')).rejects.toThrow(
      "An interval block's exercises take no sets",
    );
  });

  it('is refused for a finished Workout', async () => {
    const { tracker } = fresh();
    const { workout, entry } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
    await tracker.finishWorkout(workout.id);

    await expect(
      tracker.addIntervalBlock(workout.id, await setUp(tracker, hiit, ['Burpee'])),
    ).rejects.toThrow('An interval block goes in a workout in progress');
  });
});

describe('Changing a block', () => {
  it('sets it up again until it starts, its Exercises keeping their place', async () => {
    const { tracker } = fresh();
    const { workout, entry } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, tabata, ['Burpee', 'Jump Rope']),
    );
    await tracker.goToExercise(entry.id);
    const squat = await findExerciseByName(tracker, 'Front Squat');
    await tracker.addExerciseToWorkout(workout.id, squat.id);

    await tracker.changeIntervalBlock(
      block.id,
      await setUp(tracker, emom, ['Box Jump', 'Kettlebell Swing', 'Burpee'], 5),
    );

    expect(await shapeOf(tracker, workout.id)).toEqual([
      'Squat',
      'Front Squat',
      ['Box Jump', 'Kettlebell Swing', 'Burpee'],
    ]);
    const changed = await blockIn(tracker, workout.id, block.id);
    expect(changed.block.settings).toEqual(emom);
    expect(changed.entry.inBlock?.targetReps).toBe(5);
    expect(await tracker.getIntervalBlockSetup(block.id)).toEqual(
      await setUp(tracker, emom, ['Box Jump', 'Kettlebell Swing', 'Burpee'], 5),
    );

    await tracker.changeIntervalBlock(block.id, await setUp(tracker, amrap, ['Burpee'], 10));
    expect(await shapeOf(tracker, workout.id)).toEqual(['Squat', 'Front Squat', ['Burpee']]);
  });

  it('is refused once it has started', async () => {
    const { tracker } = fresh();
    const workout = await tracker.startWorkout();
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, hiit, ['Burpee']),
    );
    await tracker.startIntervalBlock(block.id);

    await expect(
      tracker.changeIntervalBlock(block.id, await setUp(tracker, tabata, ['Burpee'])),
    ).rejects.toThrow('A block can only be changed before it starts');
  });
});

describe("A block's clock", () => {
  it('starts on its page, ending any rest, and runs from a 10 s get-ready', async () => {
    const { tracker, clock } = fresh();
    const { workout, entry } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, hiit, ['Burpee']),
    );

    await tracker.startIntervalBlock(block.id);

    expect((await tracker.getWorkout(workout.id))?.restEndsAt).toBeNull();
    const at = new Date(clock.now().getTime() + 3000);
    expect(await readingOf(tracker, workout.id, block.id, at)).toMatchObject({
      phase: 'get ready',
      phaseMsLeft: 7000,
    });
  });

  it('is refused off its page, twice, and while another block runs', async () => {
    const { tracker } = fresh();
    const workout = await tracker.startWorkout();
    const first = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, hiit, ['Burpee']),
    );
    const second = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, amrap, ['Jump Rope'], 50),
    );

    await expect(tracker.startIntervalBlock(first.id)).rejects.toThrow(
      "That block isn't on screen",
    );
    await tracker.startIntervalBlock(second.id);
    await expect(tracker.startIntervalBlock(second.id)).rejects.toThrow(
      'That block has started already',
    );
    await tracker.doExerciseNow((await blockIn(tracker, workout.id, first.id)).entry.id);
    await expect(tracker.startIntervalBlock(first.id)).rejects.toThrow(
      'Another block is running: end it first',
    );
  });

  it('pauses, resumes, skips and ends as the lifter says', async () => {
    const { tracker, clock } = fresh();
    const workout = await tracker.startWorkout();
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, hiit, ['Burpee']),
    );
    const pass = await runTo(tracker, clock, block.id);

    pass(10 + 30);
    await tracker.pauseIntervalBlock(block.id);
    pass(100);
    expect(await readingOf(tracker, workout.id, block.id, clock.now())).toMatchObject({
      phase: 'work',
      paused: true,
      phaseMsLeft: 10000,
    });
    await tracker.resumeIntervalBlock(block.id);
    await tracker.skipInterval(block.id);
    expect(await readingOf(tracker, workout.id, block.id, clock.now())).toMatchObject({
      phase: 'round rest',
      paused: false,
    });
    await tracker.endIntervalBlock(block.id);
    expect(await readingOf(tracker, workout.id, block.id, clock.now())).toMatchObject({
      phase: 'done',
      intervalsDone: 0,
    });
    await expect(tracker.pauseIntervalBlock(block.id)).rejects.toThrow('That block is over');
  });

  it('leaves a block whose time is up as it is at End block, asked before it was up', async () => {
    const { tracker, clock } = fresh();
    const workout = await tracker.startWorkout();
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, amrap, ['Burpee'], 10),
    );
    const pass = await runTo(tracker, clock, block.id);
    pass(10 + 600 + 5);
    const before = (await blockIn(tracker, workout.id, block.id)).block;

    await tracker.endIntervalBlock(block.id);

    expect((await blockIn(tracker, workout.id, block.id)).block).toEqual(before);
  });

  it('gives when its time is up, for the end notification', async () => {
    const { tracker, clock } = fresh();
    const workout = await tracker.startWorkout();
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, amrap, ['Burpee'], 10),
    );
    const startedAt = clock.now().getTime();
    await tracker.startIntervalBlock(block.id);

    expect((await blockIn(tracker, workout.id, block.id)).block.endsAt).toEqual(
      new Date(startedAt + 610_000),
    );
    await tracker.pauseIntervalBlock(block.id);
    expect((await blockIn(tracker, workout.id, block.id)).block.endsAt).toBeNull();
  });

  it('has nothing to skip in an AMRAP', async () => {
    const { tracker } = fresh();
    const workout = await tracker.startWorkout();
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, amrap, ['Burpee'], 10),
    );
    await tracker.startIntervalBlock(block.id);

    await expect(tracker.skipInterval(block.id)).rejects.toThrow('An AMRAP has nothing to skip to');
  });
});

describe("Moving on from a block's page", () => {
  it('waits for the block to end, then goes on as Done does', async () => {
    const { tracker } = fresh();
    const workout = await tracker.startWorkout();
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, hiit, ['Burpee']),
    );
    const { entry } = await blockIn(tracker, workout.id, block.id);

    await expect(tracker.endExercise(entry.id)).rejects.toThrow('Start the block before moving on');
    await tracker.startIntervalBlock(block.id);
    await expect(tracker.endExercise(entry.id)).rejects.toThrow('End the block before moving on');
    await tracker.endIntervalBlock(block.id);
    await tracker.endExercise(entry.id);

    expect((await tracker.getWorkout(workout.id))?.endReached).toBe(true);
  });
});

describe("A block's results", () => {
  it('counts each EMOM period begun at its target, unless the lifter changes it', async () => {
    const { tracker, clock } = fresh();
    const workout = await tracker.startWorkout();
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, emom, ['Burpee', 'Box Jump'], 10),
    );
    const pass = await runTo(tracker, clock, block.id);
    pass(10 + 150);

    await tracker.setPeriodReps(block.id, 1, 7);
    await expect(tracker.setPeriodReps(block.id, 3, 7)).rejects.toThrow(
      "That period hasn't begun",
    );
    await tracker.endIntervalBlock(block.id);

    const { block: read, entries } = await blockIn(tracker, workout.id, block.id);
    const parts = entries.flatMap(entry => (entry.inBlock ? [entry.inBlock] : []));
    expect(resultOf(read, parts, clock.now())).toEqual({
      format: 'emom',
      periodsDone: 3,
      periods: 10,
      totalReps: 27,
      onTarget: 2,
      repsByExercise: [20, 7],
      byPeriod: [
        { exercise: 0, reps: 10 },
        { exercise: 1, reps: 7 },
        { exercise: 0, reps: 10 },
      ],
    });
  });

  it("counts an AMRAP's rounds, and the reps of the round time cut short", async () => {
    const { tracker, clock } = fresh();
    const workout = await tracker.startWorkout();
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, amrap, ['Burpee', 'Box Jump'], 10),
    );
    await runTo(tracker, clock, block.id);

    await tracker.finishAmrapRound(block.id);
    await tracker.finishAmrapRound(block.id);
    await tracker.endIntervalBlock(block.id);
    await expect(tracker.finishAmrapRound(block.id)).rejects.toThrow('That block is over');
    await expect(tracker.setAmrapResult(block.id, { rounds: 1000, extraReps: 14 })).rejects.toThrow(
      'Rounds must be a whole number from 0 to 999',
    );
    await expect(tracker.setAmrapResult(block.id, { rounds: 2, extraReps: -1 })).rejects.toThrow(
      'Reps must be a whole number from 0 to 999',
    );
    await tracker.setAmrapResult(block.id, { rounds: 2, extraReps: 14 });

    const { block: read, entries } = await blockIn(tracker, workout.id, block.id);
    const parts = entries.flatMap(entry => (entry.inBlock ? [entry.inBlock] : []));
    expect(resultOf(read, parts, clock.now())).toMatchObject({
      format: 'amrap',
      rounds: 2,
      extraReps: 14,
      repsByExercise: [30, 24],
    });
  });

  it('keeps reps typed for each Exercise of a HIIT', async () => {
    const { tracker } = fresh();
    const workout = await tracker.startWorkout();
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, hiit, ['Burpee', 'Jumping Jack']),
    );
    const { entry } = await blockIn(tracker, workout.id, block.id);
    await expect(tracker.setBlockReps(entry.id, 30)).rejects.toThrow("That block hasn't started");
    await tracker.startIntervalBlock(block.id);

    await tracker.setBlockReps(entry.id, 30);

    expect((await blockIn(tracker, workout.id, block.id)).entry.inBlock?.reps).toBe(30);
  });

  it('can be corrected once the Workout is finished', async () => {
    const { tracker } = fresh();
    const workout = await tracker.startWorkout();
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, amrap, ['Burpee'], 10),
    );
    await tracker.startIntervalBlock(block.id);
    await tracker.finishWorkout(workout.id);

    await tracker.setAmrapResult(block.id, { rounds: 6, extraReps: 4 });

    expect((await blockIn(tracker, workout.id, block.id)).block).toMatchObject({
      roundsDone: 6,
      extraReps: 4,
    });
  });
});

describe('Finishing a Workout with blocks', () => {
  it('keeps a started block and leaves out one never started, as an Exercise with no Set', async () => {
    const { tracker } = fresh();
    const workout = await tracker.startWorkout();
    const started = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, hiit, ['Burpee']),
    );
    await tracker.startIntervalBlock(started.id);
    await tracker.addIntervalBlock(workout.id, await setUp(tracker, tabata, ['Jump Rope']));

    await tracker.finishWorkout(workout.id);

    expect(await shapeOf(tracker, workout.id)).toEqual([['Burpee']]);
    expect((await entriesOf(tracker, workout.id))[0].state).toBe('done');
  });

  it('ends a block still running', async () => {
    const { tracker, clock } = fresh();
    const workout = await tracker.startWorkout();
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, hiit, ['Burpee']),
    );
    const pass = await runTo(tracker, clock, block.id);
    pass(10 + 50);

    await tracker.finishWorkout(workout.id);
    pass(600);

    expect(await readingOf(tracker, workout.id, block.id, clock.now())).toMatchObject({
      phase: 'done',
      totalMs: 50000,
    });
  });

  it('needs a Set or a started block', async () => {
    const { tracker } = fresh();
    const workout = await tracker.startWorkout();
    await tracker.addIntervalBlock(workout.id, await setUp(tracker, hiit, ['Burpee']));

    await expect(tracker.finishWorkout(workout.id)).rejects.toThrow(
      'A Workout needs a Set, or an Interval block started, to be finished',
    );
  });
});

describe('Removing a block', () => {
  it('takes all its Exercises out, not one of them', async () => {
    const { tracker } = fresh();
    const { workout, entry } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, hiit, ['Burpee', 'Jump Rope']),
    );
    const blockEntry = (await blockIn(tracker, workout.id, block.id)).entry;

    await expect(tracker.removeExerciseFromWorkout(blockEntry.id)).rejects.toThrow(
      'Remove the whole interval block instead',
    );
    await tracker.removeIntervalBlock(block.id);

    expect(await shapeOf(tracker, workout.id)).toEqual(['Squat']);
    expect((await tracker.getWorkout(workout.id))?.currentEntryId).toBe(null);
  });
});

describe('Repeating a Workout with a block', () => {
  it('brings the block back with its numbers, Exercises, weights and targets, not its results', async () => {
    const { tracker, clock } = fresh();
    const workout = await tracker.startWorkout();
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, amrap, ['Kettlebell Swing', 'Burpee'], 12),
    );
    await tracker.startIntervalBlock(block.id);
    await tracker.finishAmrapRound(block.id);
    await tracker.finishWorkout(workout.id);
    clock.setTime('2026-12-14T18:00:00-05:00');

    const repeat = await tracker.startWorkout({ repeatOf: workout.id });

    const entries = await entriesOf(tracker, repeat.id);
    expect(await shapeOf(tracker, repeat.id)).toEqual([['Kettlebell Swing', 'Burpee']]);
    expect(entries[0].inBlock).toMatchObject({
      weight: 16,
      targetReps: 12,
      block: { settings: amrap, roundsDone: 0, clock: { startedAt: null } },
    });
    expect(entries[0].inBlock?.block.id).not.toBe(block.id);
    expect(entries[0].plannedSets).toEqual([]);
  });
});

describe("A Category's start with a block", () => {
  it('brings the latest Workout\'s block, and S43 moves and removes it as one', async () => {
    const { tracker } = fresh();
    const category = await createCategoryCalled(tracker, 'Conditioning');
    const { workout, entry } = await startWorkoutWith(tracker, 'Squat', {
      categoryId: category.id,
    });
    await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, tabata, ['Burpee', 'Jump Rope']),
    );
    await tracker.startIntervalBlock(block.id);
    await tracker.finishWorkout(workout.id);

    expect((await startsWithOf(tracker, category.id))?.names).toEqual([
      'Squat',
      'Burpee',
      'Jump Rope',
    ]);
    await tracker.moveIntervalBlockInCategory(category.id, block.id, 0);
    expect((await startsWithOf(tracker, category.id))?.names).toEqual([
      'Burpee',
      'Jump Rope',
      'Squat',
    ]);

    const started = await tracker.startCategory(category.id);
    expect(await shapeOf(tracker, started.id)).toEqual([['Burpee', 'Jump Rope'], 'Squat']);
    const [first] = await entriesOf(tracker, started.id);
    expect(first.inBlock?.block.settings).toEqual(tabata);
    await tracker.discardWorkout(started.id);

    const listed = (await tracker.getCategoryExercises(category.id))?.startsWith.exercises ?? [];
    await tracker.removeIntervalBlockFromCategory(category.id, listed[0].intervalBlockId!);
    expect((await startsWithOf(tracker, category.id))?.names).toEqual(['Squat']);
  });

  it('counts an Exercise in a block apart from the same one on its own', async () => {
    const { tracker } = fresh();
    const category = await createCategoryCalled(tracker, 'Mixed');
    const { workout, entry } = await startWorkoutWith(tracker, 'Burpee', {
      categoryId: category.id,
    });
    await tracker.logSet(entry.id, { weight: null, reps: 15 }, 'kg');
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, hiit, ['Burpee']),
    );
    await tracker.startIntervalBlock(block.id);
    await tracker.finishWorkout(workout.id);

    expect((await startsWithOf(tracker, category.id))?.names).toEqual(['Burpee', 'Burpee']);
  });
});

describe("A block's last result", () => {
  it('is the latest finished block of its format with the same Exercises in order', async () => {
    const { tracker, clock } = fresh('2026-12-01T18:00:00-05:00');
    const doAmrap = async (names: string[], rounds: number, settings: BlockSettings = amrap) => {
      const workout = await tracker.startWorkout();
      const block = await tracker.addIntervalBlock(
        workout.id,
        await setUp(tracker, settings, names, 10),
      );
      await tracker.startIntervalBlock(block.id);
      await tracker.setAmrapResult(block.id, { rounds, extraReps: 4 });
      await tracker.finishWorkout(workout.id);
      clock.setTime(new Date(clock.now().getTime() + 86_400_000).toISOString());
      return workout;
    };
    await doAmrap(['Burpee', 'Box Jump'], 5);
    await doAmrap(['Burpee', 'Box Jump'], 6);
    await doAmrap(['Box Jump', 'Burpee'], 9);
    await doAmrap(['Burpee', 'Box Jump'], 8, { format: 'amrap', lengthSeconds: 1200 });

    const workout = await tracker.startWorkout();
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, amrap, ['Burpee', 'Box Jump'], 10),
    );

    const [entry] = (await tracker.getWorkout(workout.id))?.entries ?? [];
    expect(entry.inBlock?.block.id).toBe(block.id);
    expect(entry.lastBlockResult).toMatchObject({
      localDate: '2026-12-04',
      result: { format: 'amrap', rounds: 8, extraReps: 4 },
    });
  });

  it('is none for a block never done before', async () => {
    const { tracker } = fresh();
    const workout = await tracker.startWorkout();
    await tracker.addIntervalBlock(workout.id, await setUp(tracker, hiit, ['Burpee']));

    const [entry] = (await tracker.getWorkout(workout.id))?.entries ?? [];
    expect(entry.lastBlockResult).toBeNull();
  });
});

describe('Reps done in a block', () => {
  it("stay out of the Exercise's Last time, the hint and Progress", async () => {
    const { tracker, clock } = fresh();
    const workout = await tracker.startWorkout();
    const block = await tracker.addIntervalBlock(
      workout.id,
      await setUp(tracker, hiit, ['Kettlebell Swing']),
    );
    await tracker.startIntervalBlock(block.id);
    const { entry } = await blockIn(tracker, workout.id, block.id);
    await tracker.setBlockReps(entry.id, 60);
    await tracker.finishWorkout(workout.id);
    clock.setTime('2026-12-14T18:00:00-05:00');

    const { workout: next, entry: swing } = await startWorkoutWith(tracker, 'Kettlebell Swing');

    const read = (await entriesOf(tracker, next.id)).find(each => each.id === swing.id);
    expect(read?.lastTime).toBeNull();
    expect(read?.readyToGoHeavier).toBe(false);
    expect((await tracker.getProgressExercises()).map(exercise => exercise.name)).not.toContain(
      'Kettlebell Swing',
    );
  });
});
