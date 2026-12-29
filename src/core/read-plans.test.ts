import fs from 'node:fs';
import path from 'node:path';

import { createTestDatabase } from './test-database';
import {
  clockAt,
  createSplitWith,
  doCategoryWorkout,
  granola,
  doWorkoutWithEach,
  yogurt,
} from './test-helpers';
import { createTracker, type Tracker } from './tracker';

// The tables that grow with every Set logged and every Food item eaten. A
// read that goes through one of them from end to end gets slower with every
// month of use; the indexes in schema.ts are what let reads look rows up
// instead.
const growing = [
  'sets',
  'exercise_entries',
  'planned_sets',
  'interval_blocks',
  'interval_block_periods',
  'food_items',
  'meals',
];

// Where the reads that never go away are mounted: the five tabs, the Workout
// screen over them, the Workout in progress they share, and the rest-end
// notification at the root. Each runs again after every change to the
// database, whichever screen is showing.
const alwaysMounted = [
  'app/(tabs)',
  'app/workout/index.tsx',
  'use-workout-in-progress.ts',
  'components/rest-notification-sync.tsx',
];

const today = '2026-11-04';

// Each of those reads, with the growing tables it's allowed to go through
// from end to end: none, unless the read is about the whole History.
const reads: Record<string, { run(tracker: Tracker): Promise<unknown>; scans?: string[] }> = {
  getWorkoutInProgress: { run: tracker => tracker.getWorkoutInProgress() },
  getWorkoutsToRepeat: { run: tracker => tracker.getWorkoutsToRepeat() },
  getNextUp: { run: tracker => tracker.getNextUp() },
  getActiveSplit: { run: tracker => tracker.getActiveSplit() },
  // The Library's Splits tab.
  getSplits: { run: tracker => tracker.getSplits() },
  getBuiltInSplitsToPick: { run: tracker => tracker.getBuiltInSplitsToPick() },
  getDay: { run: tracker => tracker.getDay(today) },
  getDailyTotals: { run: tracker => tracker.getDailyTotals(today) },
  getMeals: { run: tracker => tracker.getMeals(today) },
  getWeighIn: { run: tracker => tracker.getWeighIn(today) },
  getDisplayUnit: { run: tracker => tracker.getDisplayUnit() },
  getRestTimerOn: { run: tracker => tracker.getRestTimerOn() },
  getTrainingDays: { run: tracker => tracker.getTrainingDays(today.slice(0, 7)) },
  getBodyWeightTrend: { run: tracker => tracker.getBodyWeightTrend() },
  // The Exercises with a Set in any finished Workout: every Set is looked at.
  getProgressExercises: { run: tracker => tracker.getProgressExercises(), scans: ['sets'] },
};

// A tracker with something for every read to find, so each runs all of its
// statements: a Split, a finished Workout in each of its Categories, a
// Workout in progress repeating one, with an Exercise added to it that has
// nothing planned and a warm-up started, a Meal and a Weigh-in today.
async function trackerInUse() {
  const db = createTestDatabase();
  const clock = clockAt('2026-11-02T16:00:00-05:00');
  const tracker = createTracker(db, clock);
  const { split, categories } = await createSplitWith(tracker, 'Push Pull', ['Push', 'Pull']);
  await tracker.setActiveSplit(split.id);
  clock.setTime('2026-11-02T17:00:00-05:00');
  await doCategoryWorkout(tracker, categories[1].id);
  clock.setTime('2026-11-02T18:00:00-05:00');
  const { workout } = await doCategoryWorkout(tracker, categories[0].id);
  // A block done before, and one in the Workout in progress, so its last
  // result is looked for.
  const [burpee] = await tracker.searchExercises({ query: 'Burpee' });
  const amrap = {
    settings: { format: 'amrap' as const, lengthSeconds: 600 },
    exercises: [{ exerciseId: burpee.id, weight: null, weightUnit: 'kg' as const, targetReps: 10 }],
  };
  clock.setTime('2026-11-03T18:00:00-05:00');
  const conditioning = await tracker.startWorkout();
  const done = await tracker.addIntervalBlock(conditioning.id, amrap);
  await tracker.startIntervalBlock(done.id);
  await tracker.finishWorkout(conditioning.id);
  clock.setTime(`${today}T18:00:00-05:00`);
  const inProgress = await tracker.startWorkout({ repeatOf: workout.id });
  await tracker.addIntervalBlock(inProgress.id, amrap);
  const [squat] = await tracker.searchExercises({ query: 'Squat' });
  const added = await tracker.addExerciseToWorkout(inProgress.id, squat.id);
  await tracker.startWarmUp(added.id);
  const meal = await tracker.createMeal();
  await tracker.addFoodItem(meal.id, yogurt);
  await tracker.addFoodItem(meal.id, granola);
  await tracker.setWeighIn(80, 'kg');
  return { db, tracker };
}

type TestDatabase = Awaited<ReturnType<typeof trackerInUse>>['db'];

// The SQL of every statement `read` runs.
async function statementsOf(db: TestDatabase, read: () => Promise<unknown>) {
  const client = db.$client;
  const prepare = client.prepare;
  const statements: string[] = [];
  client.prepare = ((source: string) => {
    statements.push(source);
    return prepare.call(client, source);
  }) as typeof client.prepare;
  try {
    await read();
  } finally {
    client.prepare = prepare;
  }
  return statements;
}

// The steps SQLite would take to run a statement, as EXPLAIN QUERY PLAN words
// them: "SEARCH sets USING INDEX …", "SCAN meals", "CO-ROUTINE meals_items".
function planOf(db: TestDatabase, statement: string) {
  const explain = db.$client.prepare(`EXPLAIN QUERY PLAN ${statement}`);
  // The plan doesn't depend on the values, only on there being the right
  // number of them, which SQLite says only by refusing too few.
  for (let values = 0; values <= 100; values++) {
    try {
      const steps = explain.all(...Array(values).fill(null)) as { detail: string }[];
      return steps.map(step => step.detail);
    } catch (error) {
      if (!String(error).includes('Too few parameter values')) throw error;
    }
  }
  throw new Error(`Couldn't plan: ${statement}`);
}

// The growing tables a statement goes through from end to end.
function tablesScanned(db: TestDatabase, statement: string) {
  // What each name in the plan stands for: a table, or the name a statement
  // gives one (from "sets" "workouts_entries_sets").
  const named = /(?:from|join)\s+"(\w+)"(?:\s+(?:as\s+)?"(\w+)")?/gi;
  const tableOf = new Map<string, string>();
  for (const [, table, alias] of statement.matchAll(named)) tableOf.set(alias ?? table, table);
  // A subquery with a name of its own, ) "sessions", stands for no table.
  for (const [, name] of statement.matchAll(/\)\s+"(\w+)"/g)) {
    if (!tableOf.has(name)) tableOf.set(name, name);
  }
  // A subquery is planned as a co-routine with the name of its table, and
  // reading the rows it hands over is worded as a scan of that name too. So a
  // name is scanned for real when it has more scans than co-routines. SQLite
  // names the ones it makes up itself in brackets: (subquery-3).
  const scans = new Map<string, number>();
  for (const step of planOf(db, statement)) {
    const [, kind, name] = /^(SCAN|SEARCH|CO-ROUTINE|MATERIALIZE) (\S+)/.exec(step) ?? [];
    if (!kind || kind === 'SEARCH' || name.startsWith('(')) continue;
    if (!tableOf.has(name)) throw new Error(`The plan names ${name}, which isn't a table here.`);
    scans.set(name, (scans.get(name) ?? 0) + (kind === 'SCAN' ? 1 : -1));
  }
  return [...scans]
    .filter(([, count]) => count > 0)
    .map(([name]) => tableOf.get(name)!)
    .filter(table => growing.includes(table));
}

// Every file under the always-mounted places.
function mountedFiles() {
  const src = path.join(__dirname, '..');
  return alwaysMounted.flatMap(place => {
    const full = path.join(src, place);
    if (!fs.statSync(full).isDirectory()) return [full];
    return fs.readdirSync(full).map(file => path.join(full, file));
  });
}

describe('The reads that run after every change', () => {
  it('are all checked here', () => {
    const sources = mountedFiles().map(file => fs.readFileSync(file, 'utf8'));
    const mounted = sources.flatMap(source => [
      ...source.matchAll(/(?:useTrackerQuery|sharedTrackerQuery)\(\s*\(\) => tracker\.(\w+)\(/g),
    ]);
    const mounts = sources.flatMap(source => [
      ...source.matchAll(/(?:useTrackerQuery|sharedTrackerQuery)\(/g),
    ]);

    // Each mounted read names its tracker command where it's mounted, so none
    // is missed here.
    expect(mounted).toHaveLength(mounts.length);
    expect([...new Set(mounted.map(([, command]) => command))].sort()).toEqual(
      Object.keys(reads).sort(),
    );
  });

  it.each(Object.keys(reads))('%s reads no growing table whole, unless allowed', async name => {
    const { db, tracker } = await trackerInUse();
    const { run, scans = [] } = reads[name];

    const statements = await statementsOf(db, () => run(tracker));

    expect(statements.length).toBeGreaterThan(0);
    const scanned = statements.flatMap(statement => tablesScanned(db, statement));
    expect([...new Set(scanned)].sort()).toEqual(scans);
  });

  it('reads the Workout in progress in as many statements, however many Exercises', async () => {
    // A Workout in progress repeating one of these Exercises, each with a
    // Last time to find.
    const statementsFor = async (exerciseNames: string[]) => {
      const db = createTestDatabase();
      const clock = clockAt('2026-11-02T18:00:00-05:00');
      const tracker = createTracker(db, clock);
      const workout = await doWorkoutWithEach(tracker, exerciseNames);
      clock.setTime(`${today}T18:00:00-05:00`);
      await tracker.startWorkout({ repeatOf: workout.id });
      const read = await tracker.getWorkoutInProgress();
      expect(read?.entries.map(entry => entry.lastTime?.sets.length)).toEqual(
        exerciseNames.map(() => 1),
      );
      return (await statementsOf(db, () => tracker.getWorkoutInProgress())).length;
    };

    expect(await statementsFor(['Squat'])).toBe(6);
    expect(
      await statementsFor(['Squat', 'Bench Press', 'Deadlift', 'Dip', 'Pull-up', 'Overhead Press']),
    ).toBe(6);
  });

  it('would be caught reading a whole table', async () => {
    const { db, tracker } = await trackerInUse();
    db.$client.exec('DROP INDEX sets_exercise_entry_id');

    const statements = await statementsOf(db, () => tracker.getWorkoutInProgress());

    expect(statements.flatMap(statement => tablesScanned(db, statement))).toContain('sets');
  });
});
