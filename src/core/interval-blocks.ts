// Interval blocks: Exercises done against a clock, as HIIT, Tabata, EMOM or
// AMRAP. A block stands in a Workout's order as a Superset does, its
// Exercises together, one page among the Workout's. Adding one at the place
// reached, changing it until it's started, running its clock, and the results
// the lifter gives it, during the Workout or after. The clock itself is
// interval-clock.ts; finishing, repeating and a Category's start are the
// Workouts' (workouts.ts).

import { and, asc, eq, inArray } from 'drizzle-orm';

import { pageHolding } from './current-exercise';
import {
  blockEndsAt,
  endClock,
  isOver,
  pauseClock,
  periodsOf,
  readClock,
  resumeClock,
  skipPhase,
  startClock,
  takesTargets,
  type BlockClock,
  type BlockSettings,
} from './interval-clock';
import { notDeleted, softDelete } from './records';
import {
  exerciseEntries,
  exercises,
  intervalBlockPeriods,
  intervalBlocks,
  workouts,
  type IntervalFormat,
  type TrackingType,
  type WeightUnit,
} from './schema';
import type { SessionHistory, WorkoutPlace } from './session-history';
import type { TrackerDatabase } from './tracker';
import { displayWeightOf, type Weight } from './weights';

// A block as it's read: its numbers, its clock and when its time is up as
// the clock runs now (see blockEndsAt), and the results kept on it: AMRAP's
// rounds and the reps of the round time cut short, and the EMOM periods whose
// reps were changed from the target, by period from 0.
export type IntervalBlock = {
  id: string;
  settings: BlockSettings;
  clock: BlockClock;
  endsAt: Date | null;
  roundsDone: number;
  extraReps: number | null;
  changedPeriods: { period: number; reps: number }[];
};

// An Exercise's part in its block: its one weight, as entered and as shown,
// null for none; the reps it aims at each EMOM period or AMRAP round; and the
// reps typed for it after a HIIT or Tabata, null for none.
export type BlockPart = {
  weight: number | null;
  weightUnit: WeightUnit | null;
  displayWeight: Weight | null;
  targetReps: number | null;
  reps: number | null;
};

// An Exercise of a Workout that's done in a block: its part, and the block.
export type InBlock = BlockPart & { block: IntervalBlock };

// What the lifter sets up for an Exercise of a block on S46: the weight in
// `weightUnit`, and the target reps for EMOM and AMRAP, null otherwise.
export type BlockExercise = {
  exerciseId: string;
  weight: number | null;
  weightUnit: WeightUnit;
  targetReps: number | null;
};

// A block as S46 sets it up: its numbers and its Exercises, in order.
export type BlockSetup = { settings: BlockSettings; exercises: BlockExercise[] };

// What a block came to: HIIT and Tabata in work intervals done, work time,
// time in all and the reps typed for each Exercise (null for none); EMOM in
// periods done of all of them, reps in all, how many periods reached their
// target, reps by Exercise, and each period begun, by its place from 0, with
// the Exercise it was for and its reps, at the target unless changed; AMRAP
// in rounds and the reps over, time in all and reps by Exercise. Exercises
// are by their place in the block, and reps by Exercise in its order.
export type BlockResult =
  | {
      format: 'hiit' | 'tabata';
      intervalsDone: number;
      workMs: number;
      totalMs: number;
      repsByExercise: (number | null)[];
    }
  | {
      format: 'emom';
      periodsDone: number;
      periods: number;
      totalReps: number;
      onTarget: number;
      repsByExercise: number[];
      byPeriod: { exercise: number; reps: number }[];
    }
  | {
      format: 'amrap';
      rounds: number;
      extraReps: number | null;
      totalMs: number;
      repsByExercise: number[];
    };

// The block's last result, to beat: from the latest finished block of the
// same format with the same Exercises in the same order, in a Workout before
// this one, and the date of that Workout.
export type LastBlockResult = { localDate: string; result: BlockResult };

type BlockRow = typeof intervalBlocks.$inferSelect;

// A block's numbers, from its row.
export function settingsOf(row: BlockRow): BlockSettings {
  const seconds = (value: number | null) => value ?? 0;
  switch (row.format) {
    case 'hiit':
      return {
        format: 'hiit',
        workSeconds: seconds(row.workSeconds),
        restSeconds: seconds(row.restSeconds),
        rounds: row.rounds ?? 1,
        restBetweenSeconds: seconds(row.restBetweenSeconds),
      };
    case 'tabata':
      return {
        format: 'tabata',
        workSeconds: seconds(row.workSeconds),
        restSeconds: seconds(row.restSeconds),
        intervals: row.rounds ?? 1,
        tabatas: row.tabatas ?? 1,
        restBetweenSeconds: seconds(row.restBetweenSeconds),
      };
    case 'emom':
      return {
        format: 'emom',
        lengthSeconds: seconds(row.lengthSeconds),
        periodSeconds: row.periodSeconds ?? 60,
      };
    case 'amrap':
      return { format: 'amrap', lengthSeconds: seconds(row.lengthSeconds) };
  }
}

// A block's row columns for its numbers, those its format doesn't use empty.
export function settingsColumns(settings: BlockSettings) {
  const none = {
    workSeconds: null,
    restSeconds: null,
    rounds: null,
    tabatas: null,
    restBetweenSeconds: null,
    lengthSeconds: null,
    periodSeconds: null,
  };
  switch (settings.format) {
    case 'hiit':
      return { ...none, format: settings.format, ...without(settings, 'format') };
    case 'tabata': {
      const { intervals, ...rest } = without(settings, 'format');
      return { ...none, format: settings.format, ...rest, rounds: intervals };
    }
    case 'emom':
    case 'amrap':
      return { ...none, format: settings.format, ...without(settings, 'format') };
  }
}

function without<T extends object, K extends keyof T>(object: T, key: K): Omit<T, K> {
  const { [key]: _, ...rest } = object;
  return rest;
}

// Makes a block with these numbers, not started, and gives its ID: for a
// Workout's block, or a Category's Starting Exercises'. Synchronous, for use
// in a transaction.
export function insertBlock(tx: TrackerDatabase, settings: BlockSettings): string {
  return tx
    .insert(intervalBlocks)
    .values(settingsColumns(settings))
    .returning({ id: intervalBlocks.id })
    .get().id;
}

// A block's clock, from its row.
export function clockOf(row: BlockRow): BlockClock {
  return {
    startedAt: row.startedAt,
    pausedAt: row.pausedAt,
    pausedMs: row.pausedMs,
    skippedMs: row.skippedMs,
    skippedWorkMs: row.skippedWorkMs,
    skippedIntervals: row.skippedIntervals,
    endedAt: row.endedAt,
  };
}

// A block as it's read, from its row, the periods changed on it and how many
// Exercises it has.
export function blockOf(
  row: BlockRow,
  periods: { period: number; reps: number }[],
  exerciseCount: number,
): IntervalBlock {
  const settings = settingsOf(row);
  const clock = clockOf(row);
  return {
    id: row.id,
    settings,
    clock,
    endsAt: blockEndsAt(settings, exerciseCount, clock),
    roundsDone: row.roundsDone,
    extraReps: row.extraReps,
    changedPeriods: [...periods].sort((a, b) => a.period - b.period),
  };
}

// An Exercise's part in its block, from its row, its weight as shown in
// `displayUnit`.
export function blockPartOf(
  row: {
    blockWeight: number | null;
    blockWeightUnit: WeightUnit | null;
    targetReps: number | null;
    blockReps: number | null;
  },
  displayUnit: WeightUnit,
): BlockPart {
  const { blockWeight: weight, blockWeightUnit: weightUnit } = row;
  return {
    weight,
    weightUnit,
    displayWeight:
      weight === null || weightUnit === null
        ? null
        : displayWeightOf(weight, weightUnit, displayUnit),
    targetReps: row.targetReps,
    reps: row.blockReps,
  };
}

// The most a block's times may be, and its counts: rounds, intervals, reps.
export const blockLimits = { seconds: 24 * 60 * 60, count: 999 };

function isWhole(value: number, least: number, most: number): boolean {
  return Number.isInteger(value) && value >= least && value <= most;
}

// What's wrong with one of a block's numbers, named and measured as its box
// on S46 is: seconds, lengths in minutes, and counts.
function problemWithSeconds(value: number, least: 0 | 1, what: string): string | undefined {
  if (!Number.isInteger(value)) return `${what} must be a whole number of seconds`;
  if (value < 0) return `${what} can't be negative`;
  if (value < least) return `${what} must be at least ${least} s`;
  if (value > blockLimits.seconds) return `${what} must be at most 24 hours`;
  return undefined;
}

function problemWithLength(value: number): string | undefined {
  if (!Number.isInteger(value)) return 'Length must come to a whole number of seconds';
  if (value < 1) return 'Length must be more than 0 min';
  if (value > blockLimits.seconds) return 'Length must be at most 24 hours';
  return undefined;
}

// An EMOM's length must be whole periods. Said with lengths that are, in
// whole minutes as Length is typed: those either side of the one typed.
function problemWithPeriods(lengthSeconds: number, periodSeconds: number): string | undefined {
  if (lengthSeconds % periodSeconds === 0 && lengthSeconds >= periodSeconds) return undefined;
  const step = lcm(periodSeconds, 60);
  const below = Math.floor(lengthSeconds / step) * step;
  const near = [below, below + step].filter(each => each > 0 && each <= blockLimits.seconds);
  const said = `Length must be a whole number of ${periodSeconds} s periods`;
  if (near.length === 0) return said;
  return `${said}, such as ${near.map(each => each / 60).join(' or ')} min`;
}

function lcm(a: number, b: number): number {
  const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y));
  return (a / gcd(a, b)) * b;
}

function problemWithCount(value: number, what: string): string | undefined {
  if (!Number.isInteger(value) || value < 1) return `${what} must be a whole number, at least 1`;
  if (value > blockLimits.count) return `${what} must be at most ${blockLimits.count}`;
  return undefined;
}

// Why a format's numbers can't be a block's, or undefined when they can:
// the first of problemWithBlock's checks, which S46 makes before its
// Exercises are filled in too.
export function problemWithSettings(settings: BlockSettings): string | undefined {
  switch (settings.format) {
    case 'hiit':
      return (
        problemWithSeconds(settings.workSeconds, 1, 'Work') ??
        problemWithSeconds(settings.restSeconds, 0, 'Rest') ??
        problemWithCount(settings.rounds, 'Rounds') ??
        problemWithSeconds(settings.restBetweenSeconds, 0, 'Rest between rounds')
      );
    case 'tabata':
      return (
        problemWithSeconds(settings.workSeconds, 1, 'Work') ??
        problemWithSeconds(settings.restSeconds, 0, 'Rest') ??
        problemWithCount(settings.intervals, 'Intervals') ??
        problemWithCount(settings.tabatas, 'Tabatas') ??
        problemWithSeconds(settings.restBetweenSeconds, 0, 'Rest between Tabatas')
      );
    case 'emom':
      return (
        problemWithSeconds(settings.periodSeconds, 1, 'Every') ??
        problemWithLength(settings.lengthSeconds) ??
        problemWithPeriods(settings.lengthSeconds, settings.periodSeconds)
      );
    case 'amrap':
      return problemWithLength(settings.lengthSeconds);
  }
}

// Why a block can't be set up so, or undefined when it can. The core
// refuses what this says; S46 shows it before Add block.
export function problemWithBlock(
  { settings, exercises: chosen }: { settings: BlockSettings; exercises: BlockExercise[] },
  trackingTypes: TrackingType[],
): string | undefined {
  const problem = problemWithSettings(settings);
  if (problem) return problem;
  if (chosen.length === 0) return 'An interval block needs at least one exercise';
  const targeted = takesTargets(settings.format);
  for (const [index, exercise] of chosen.entries()) {
    const { weight, targetReps } = exercise;
    if (weight === null && trackingTypes[index] === 'weighted') {
      return "Fill in each weighted exercise's weight";
    }
    if (weight !== null && !Number.isFinite(weight)) return 'Each weight must be a number';
    if (weight !== null && weight < 0 && trackingTypes[index] === 'weighted') {
      return 'Only a bodyweight exercise can have a negative weight';
    }
    if (!targeted) continue;
    if (targetReps === null) return "Fill in each exercise's target reps";
    if (!isWhole(targetReps, 1, blockLimits.count)) {
      return `Target reps must be a whole number from 1 to ${blockLimits.count}`;
    }
  }
  return undefined;
}


// Each EMOM period begun: the Exercise it was for, the Exercises in turn,
// and the reps it came to, its changed reps or that Exercise's target.
function periodRepsOf(
  block: Pick<IntervalBlock, 'changedPeriods'>,
  targets: number[],
  periodsDone: number,
) {
  return Array.from({ length: periodsDone }, (_, period) => {
    const exercise = period % targets.length;
    const changed = block.changedPeriods.find(each => each.period === period);
    return { exercise, reps: changed?.reps ?? targets[exercise] ?? 0 };
  });
}

// What a block came to at `now` (see BlockResult), from its clock and the
// results given it, with its Exercises' parts in order.
export function resultOf(
  block: Pick<IntervalBlock, 'settings' | 'clock' | 'roundsDone' | 'extraReps' | 'changedPeriods'>,
  parts: Pick<BlockPart, 'targetReps' | 'reps'>[],
  now: Date,
): BlockResult {
  const { settings } = block;
  const reading = readClock(settings, parts.length, block.clock, now);
  const targets = parts.map(part => part.targetReps ?? 0);
  switch (settings.format) {
    case 'hiit':
    case 'tabata':
      return {
        format: settings.format,
        intervalsDone: reading.intervalsDone,
        workMs: reading.workMs,
        totalMs: reading.totalMs,
        repsByExercise: parts.map(part => part.reps),
      };
    case 'emom': {
      const byPeriod = periodRepsOf(block, targets, reading.intervalsDone);
      const repsByExercise = targets.map((_, index) =>
        byPeriod
          .filter(({ exercise }) => exercise === index)
          .reduce((sum, { reps }) => sum + reps, 0),
      );
      return {
        format: 'emom',
        periodsDone: byPeriod.length,
        periods: periodsOf(settings),
        totalReps: byPeriod.reduce((sum, { reps }) => sum + reps, 0),
        onTarget: byPeriod.filter(({ exercise, reps }) => reps >= targets[exercise]).length,
        repsByExercise,
        byPeriod,
      };
    }
    case 'amrap': {
      // The round cut short goes through the Exercises in order.
      let over = block.extraReps ?? 0;
      const repsByExercise = targets.map(target => {
        const partOfRound = Math.min(target, over);
        over -= partOfRound;
        return block.roundsDone * target + partOfRound;
      });
      return {
        format: 'amrap',
        rounds: block.roundsDone,
        extraReps: block.extraReps,
        totalMs: reading.totalMs,
        repsByExercise,
      };
    }
  }
}

// Long after any block's time is up: a finished block reads as done then.
const afterEverything = new Date(8_640_000_000_000_000);

// Each of these blocks' last results (see LastBlockResult), by block ID, for
// the blocks of a Workout at `before` in the order Workouts go in. Read for
// them all at once; nothing is read for a Workout with none.
export async function lastResultsOf(
  db: TrackerDatabase,
  history: Pick<SessionHistory, 'blocksDoneBefore'>,
  before: WorkoutPlace,
  blocks: { id: string; format: IntervalFormat; exerciseIds: string[] }[],
): Promise<Map<string, LastBlockResult>> {
  const found = new Map<string, LastBlockResult>();
  if (blocks.length === 0) return found;
  const candidates = await history.blocksDoneBefore(
    blocks.map(block => block.exerciseIds[0]),
    blocks.map(block => block.format),
    before,
  );
  if (candidates.length === 0) return found;
  const ids = candidates.map(candidate => candidate.id);
  const rows = await db.select().from(intervalBlocks).where(inArray(intervalBlocks.id, ids));
  const parts = await db
    .select({
      intervalBlockId: exerciseEntries.intervalBlockId,
      exerciseId: exerciseEntries.exerciseId,
      targetReps: exerciseEntries.targetReps,
      reps: exerciseEntries.blockReps,
    })
    .from(exerciseEntries)
    .where(and(inArray(exerciseEntries.intervalBlockId, ids), notDeleted(exerciseEntries)))
    .orderBy(asc(exerciseEntries.position));
  const periods = await db
    .select({
      intervalBlockId: intervalBlockPeriods.intervalBlockId,
      period: intervalBlockPeriods.period,
      reps: intervalBlockPeriods.reps,
    })
    .from(intervalBlockPeriods)
    .where(
      and(inArray(intervalBlockPeriods.intervalBlockId, ids), notDeleted(intervalBlockPeriods)),
    );
  for (const block of blocks) {
    const match = candidates.find(candidate => {
      const row = rows.find(each => each.id === candidate.id);
      const exerciseIds = parts
        .filter(part => part.intervalBlockId === candidate.id)
        .map(part => part.exerciseId);
      return (
        row?.format === block.format && exerciseIds.join(' ') === block.exerciseIds.join(' ')
      );
    });
    if (!match) continue;
    const row = rows.find(each => each.id === match.id)!;
    const own = parts.filter(part => part.intervalBlockId === match.id);
    const changed = periods.filter(period => period.intervalBlockId === match.id);
    found.set(block.id, {
      localDate: match.localDate,
      result: resultOf(blockOf(row, changed, own.length), own, afterEverything),
    });
  }
  return found;
}

// What the Workouts area does for blocks, inside a transaction (see
// createWorkouts): puts new Exercise entries in a Workout where adding puts
// them, and takes entries out of one, keeping where it stands.
export type WorkoutEntries = {
  addEntries(
    tx: TrackerDatabase,
    workoutId: string,
    rows: Omit<typeof exerciseEntries.$inferInsert, 'workoutId' | 'position'>[],
    after?: string,
  ): string[];
  removeEntries(tx: TrackerDatabase, entryIds: string[]): void;
};

type IntervalBlockDependencies = {
  db: TrackerDatabase;
  now: () => Date;
  workoutEntries: WorkoutEntries;
};

export function createIntervalBlocks({ db, now, workoutEntries }: IntervalBlockDependencies) {
  // The block with its Exercise entries in order and the Workout they're in.
  // Throws when it isn't in a Workout any more. Synchronous, for use in a
  // transaction.
  function requireBlock(tx: TrackerDatabase, blockId: string) {
    const row = tx
      .select()
      .from(intervalBlocks)
      .where(and(eq(intervalBlocks.id, blockId), notDeleted(intervalBlocks)))
      .get();
    const entries = tx
      .select({
        id: exerciseEntries.id,
        workoutId: exerciseEntries.workoutId,
        exerciseId: exerciseEntries.exerciseId,
        targetReps: exerciseEntries.targetReps,
        reps: exerciseEntries.blockReps,
      })
      .from(exerciseEntries)
      .where(and(eq(exerciseEntries.intervalBlockId, blockId), notDeleted(exerciseEntries)))
      .orderBy(asc(exerciseEntries.position))
      .all();
    const workout =
      entries.length > 0
        ? tx
            .select({
              id: workouts.id,
              finishedAt: workouts.finishedAt,
              currentEntryId: workouts.currentEntryId,
            })
            .from(workouts)
            .where(and(eq(workouts.id, entries[0].workoutId), notDeleted(workouts)))
            .get()
        : undefined;
    if (!row || !workout) throw new Error('No such interval block in a workout');
    const settings = settingsOf(row);
    return { row, settings, clock: clockOf(row), entries, workout };
  }

  type Found = ReturnType<typeof requireBlock>;

  // A block whose clock can change: in a Workout in progress, started and
  // not over yet.
  function requireRunning(found: Found, at: Date) {
    if (found.workout.finishedAt !== null) throw new Error('That workout is finished');
    if (!found.clock.startedAt) throw new Error("That block hasn't started");
    if (isOver(found.settings, found.entries.length, found.clock, at)) {
      throw new Error('That block is over');
    }
  }

  // A block whose results can be given: started, during the Workout or after.
  function requireStarted(found: Found) {
    if (!found.clock.startedAt) throw new Error("That block hasn't started");
  }

  function saveClock(tx: TrackerDatabase, blockId: string, clock: BlockClock) {
    tx.update(intervalBlocks).set(clock).where(eq(intervalBlocks.id, blockId)).run();
  }

  // Each Exercise's tracking type, in the order of `chosen`, refused for one
  // no longer in the library.
  function trackingTypesOf(tx: TrackerDatabase, chosen: BlockExercise[]): TrackingType[] {
    const found = tx
      .select({ id: exercises.id, trackingType: exercises.trackingType })
      .from(exercises)
      .where(
        and(
          inArray(
            exercises.id,
            chosen.map(exercise => exercise.exerciseId),
          ),
          notDeleted(exercises),
        ),
      )
      .all();
    return chosen.map(({ exerciseId }) => {
      const exercise = found.find(each => each.id === exerciseId);
      if (!exercise) throw new Error('No such Exercise in the library');
      return exercise.trackingType;
    });
  }

  function requireSetup(tx: TrackerDatabase, setup: BlockSetup) {
    const problem = problemWithBlock(setup, trackingTypesOf(tx, setup.exercises));
    if (problem) throw new Error(problem);
  }

  // An Exercise's part, for its entry's row.
  function partColumns({ weight, weightUnit, targetReps }: BlockExercise, format: IntervalFormat) {
    const targeted = takesTargets(format);
    return {
      blockWeight: weight,
      blockWeightUnit: weight === null ? null : weightUnit,
      targetReps: targeted ? targetReps : null,
    };
  }

  // Changes the block's clock, as one of `change` does, when it's running.
  async function changeClock(
    blockId: string,
    change: (settings: BlockSettings, count: number, clock: BlockClock, at: Date) => BlockClock,
  ) {
    const at = now();
    db.transaction(tx => {
      const found = requireBlock(tx, blockId);
      requireRunning(found, at);
      saveClock(tx, blockId, change(found.settings, found.entries.length, found.clock, at));
    });
  }

  const commands = {
    // A block as S46 sets it up, to change it: its numbers, and its
    // Exercises in order with their parts. Undefined once it's gone.
    async getIntervalBlockSetup(blockId: string): Promise<BlockSetup | undefined> {
      try {
        return db.transaction(tx => {
          const found = requireBlock(tx, blockId);
          const rows = tx
            .select({
              exerciseId: exerciseEntries.exerciseId,
              weight: exerciseEntries.blockWeight,
              weightUnit: exerciseEntries.blockWeightUnit,
              targetReps: exerciseEntries.targetReps,
            })
            .from(exerciseEntries)
            .where(and(eq(exerciseEntries.intervalBlockId, blockId), notDeleted(exerciseEntries)))
            .orderBy(asc(exerciseEntries.position))
            .all();
          return {
            settings: found.settings,
            exercises: rows.map(row => ({ ...row, weightUnit: row.weightUnit ?? 'kg' })),
          };
        });
      } catch {
        return undefined;
      }
    },

    // Adds a block to the Workout in progress as one of its pages, at the
    // place the lifter has reached, as an added Exercise goes in, its first
    // Exercise current and the latest. Gives back the block.
    async addIntervalBlock(workoutId: string, setup: BlockSetup): Promise<{ id: string }> {
      return db.transaction(tx => {
        const workout = tx
          .select({ finishedAt: workouts.finishedAt })
          .from(workouts)
          .where(and(eq(workouts.id, workoutId), notDeleted(workouts)))
          .get();
        if (!workout) throw new Error('No such Workout');
        if (workout.finishedAt !== null) {
          throw new Error('An interval block goes in a workout in progress');
        }
        requireSetup(tx, setup);
        const block = { id: insertBlock(tx, setup.settings) };
        workoutEntries.addEntries(
          tx,
          workoutId,
          setup.exercises.map(exercise => ({
            exerciseId: exercise.exerciseId,
            intervalBlockId: block.id,
            ...partColumns(exercise, setup.settings.format),
          })),
        );
        return block;
      });
    },

    // Change, until the block is started: its numbers and Exercises as S46
    // sets them up again. Its Exercises keep their place in the Workout,
    // those added going after the others.
    async changeIntervalBlock(blockId: string, setup: BlockSetup): Promise<void> {
      db.transaction(tx => {
        const found = requireBlock(tx, blockId);
        if (found.clock.startedAt) throw new Error('A block can only be changed before it starts');
        requireSetup(tx, setup);
        tx.update(intervalBlocks)
          .set(settingsColumns(setup.settings))
          .where(eq(intervalBlocks.id, blockId))
          .run();
        const kept = found.entries.slice(0, setup.exercises.length);
        kept.forEach((entry, index) => {
          const exercise = setup.exercises[index];
          tx.update(exerciseEntries)
            .set({
              exerciseId: exercise.exerciseId,
              ...partColumns(exercise, setup.settings.format),
            })
            .where(eq(exerciseEntries.id, entry.id))
            .run();
        });
        const gone = found.entries.slice(setup.exercises.length).map(entry => entry.id);
        if (gone.length > 0) workoutEntries.removeEntries(tx, gone);
        const more = setup.exercises.slice(found.entries.length);
        if (more.length > 0) {
          workoutEntries.addEntries(
            tx,
            found.workout.id,
            more.map(exercise => ({
              exerciseId: exercise.exerciseId,
              intervalBlockId: blockId,
              ...partColumns(exercise, setup.settings.format),
            })),
            found.entries[found.entries.length - 1].id,
          );
        }
      });
    },

    // Takes the block, all its Exercises, out of the Workout, as removing an
    // Exercise does.
    async removeIntervalBlock(blockId: string): Promise<void> {
      db.transaction(tx => {
        const found = requireBlock(tx, blockId);
        workoutEntries.removeEntries(
          tx,
          found.entries.map(entry => entry.id),
        );
        softDelete(tx, intervalBlocks, eq(intervalBlocks.id, blockId), now());
      });
    },

    // Start: the block's clock runs, from a 10 s get-ready. Only on its page,
    // the one on screen in the Workout in progress, once, and while no other
    // block runs. Any rest running ends: the block takes its place.
    async startIntervalBlock(blockId: string): Promise<void> {
      const at = now();
      db.transaction(tx => {
        const found = requireBlock(tx, blockId);
        if (found.workout.finishedAt !== null) throw new Error('That workout is finished');
        if (found.clock.startedAt) throw new Error('That block has started already');
        if (!found.entries.some(entry => entry.id === found.workout.currentEntryId)) {
          throw new Error("That block isn't on screen");
        }
        const others = tx
          .selectDistinct({ id: exerciseEntries.intervalBlockId })
          .from(exerciseEntries)
          .where(
            and(eq(exerciseEntries.workoutId, found.workout.id), notDeleted(exerciseEntries)),
          )
          .all()
          .flatMap(({ id }) => (id === null || id === blockId ? [] : [id]));
        for (const other of others) {
          const block = requireBlock(tx, other);
          const reading = readClock(block.settings, block.entries.length, block.clock, at);
          if (block.clock.startedAt && reading.phase !== 'done') {
            throw new Error('Another block is running: end it first');
          }
        }
        saveClock(tx, blockId, startClock(at));
        tx.update(workouts)
          .set({ restEndsAt: null })
          .where(eq(workouts.id, found.workout.id))
          .run();
      });
    },

    // Pause: the clock stops where it is, until Resume. Nothing changes when
    // it's paused already.
    async pauseIntervalBlock(blockId: string): Promise<void> {
      await changeClock(blockId, (_settings, _count, clock, at) => pauseClock(clock, at));
    },

    async resumeIntervalBlock(blockId: string): Promise<void> {
      await changeClock(blockId, (_settings, _count, clock, at) => resumeClock(clock, at));
    },

    // Skip: on to the next interval, rest or period, the time left in this
    // one skipped. An AMRAP has none to go on to: End block ends it.
    async skipInterval(blockId: string): Promise<void> {
      await changeClock(blockId, (settings, count, clock, at) => {
        if (settings.format === 'amrap') throw new Error('An AMRAP has nothing to skip to');
        return skipPhase(settings, count, clock, at);
      });
    },

    // End block: the block stops now, keeping what was done. One already
    // over is left as it is: the lifter is asked first (D25), and the clock
    // runs on meanwhile, so its time can be up by the answer.
    async endIntervalBlock(blockId: string): Promise<void> {
      const at = now();
      db.transaction(tx => {
        const found = requireBlock(tx, blockId);
        const { settings, entries, clock } = found;
        if (clock.startedAt && isOver(settings, entries.length, clock, at)) return;
        requireRunning(found, at);
        saveClock(tx, blockId, endClock(clock, at));
      });
    },

    // Round done, in an AMRAP while its clock runs: one more round counted.
    async finishAmrapRound(blockId: string): Promise<void> {
      const at = now();
      db.transaction(tx => {
        const found = requireBlock(tx, blockId);
        if (found.settings.format !== 'amrap') throw new Error('Only an AMRAP counts rounds');
        requireRunning(found, at);
        tx.update(intervalBlocks)
          .set({ roundsDone: found.row.roundsDone + 1 })
          .where(eq(intervalBlocks.id, blockId))
          .run();
      });
    },

    // An AMRAP's result, as the lifter gives or corrects it: its rounds, and
    // the reps of the round time cut short, null for none given.
    async setAmrapResult(
      blockId: string,
      { rounds, extraReps }: { rounds: number; extraReps: number | null },
    ): Promise<void> {
      if (!isWhole(rounds, 0, blockLimits.count)) {
        throw new Error(`Rounds must be a whole number from 0 to ${blockLimits.count}`);
      }
      if (extraReps !== null && !isWhole(extraReps, 0, blockLimits.count)) {
        throw new Error(`Reps must be a whole number from 0 to ${blockLimits.count}`);
      }
      db.transaction(tx => {
        const found = requireBlock(tx, blockId);
        if (found.settings.format !== 'amrap') throw new Error('Only an AMRAP counts rounds');
        requireStarted(found);
        tx.update(intervalBlocks)
          .set({ roundsDone: rounds, extraReps })
          .where(eq(intervalBlocks.id, blockId))
          .run();
      });
    },

    // An EMOM period's reps, by its place from 0, when they weren't its
    // target: one begun, during the Workout or after.
    async setPeriodReps(blockId: string, period: number, reps: number): Promise<void> {
      if (!isWhole(reps, 0, blockLimits.count)) {
        throw new Error(`Reps must be a whole number from 0 to ${blockLimits.count}`);
      }
      const at = now();
      db.transaction(tx => {
        const found = requireBlock(tx, blockId);
        if (found.settings.format !== 'emom') throw new Error('Only an EMOM has periods');
        requireStarted(found);
        const begun = readClock(found.settings, found.entries.length, found.clock, at);
        if (!Number.isInteger(period) || period < 0 || period >= begun.intervalsDone) {
          throw new Error("That period hasn't begun");
        }
        softDelete(
          tx,
          intervalBlockPeriods,
          and(
            eq(intervalBlockPeriods.intervalBlockId, blockId),
            eq(intervalBlockPeriods.period, period),
          ),
          at,
        );
        tx.insert(intervalBlockPeriods).values({ intervalBlockId: blockId, period, reps }).run();
      });
    },

    // The reps the lifter did of an Exercise in a HIIT or Tabata, typed
    // afterwards if they like; null to take them away.
    async setBlockReps(exerciseEntryId: string, reps: number | null): Promise<void> {
      if (reps !== null && !isWhole(reps, 0, blockLimits.count)) {
        throw new Error(`Reps must be a whole number from 0 to ${blockLimits.count}`);
      }
      db.transaction(tx => {
        const entry = tx
          .select({ intervalBlockId: exerciseEntries.intervalBlockId })
          .from(exerciseEntries)
          .where(and(eq(exerciseEntries.id, exerciseEntryId), notDeleted(exerciseEntries)))
          .get();
        if (!entry?.intervalBlockId) throw new Error('No such exercise in an interval block');
        const found = requireBlock(tx, entry.intervalBlockId);
        if (found.settings.format !== 'hiit' && found.settings.format !== 'tabata') {
          throw new Error('Reps are typed for a HIIT or Tabata');
        }
        requireStarted(found);
        tx.update(exerciseEntries)
          .set({ blockReps: reps })
          .where(eq(exerciseEntries.id, exerciseEntryId))
          .run();
      });
    },
  };

  return { commands };
}

// Whether the page holding `entryId` is a block not over yet at `now`, which
// Done can't move on from. Synchronous, for use in a transaction.
export function blockHoldsOn(
  tx: TrackerDatabase,
  entries: { id: string; supersetId: string | null; intervalBlockId: string | null }[],
  entryId: string,
  now: Date,
): 'not started' | 'running' | undefined {
  const blockId = pageHolding(entries, entryId).find(entry => entry.intervalBlockId)
    ?.intervalBlockId;
  if (!blockId) return undefined;
  const row = tx
    .select()
    .from(intervalBlocks)
    .where(and(eq(intervalBlocks.id, blockId), notDeleted(intervalBlocks)))
    .get();
  if (!row) return undefined;
  const count = entries.filter(entry => entry.intervalBlockId === blockId).length;
  const clock = clockOf(row);
  if (!clock.startedAt) return 'not started';
  return isOver(settingsOf(row), count, clock, now) ? undefined : 'running';
}
