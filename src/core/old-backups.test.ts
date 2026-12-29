import { sql } from 'drizzle-orm';

import journal from '../../drizzle/meta/_journal.json';
import {
  backupFileOf,
  createTestDatabase,
  createTestDatabaseAt,
  createTestDatabaseBefore,
  migrateTo,
  migrateToLatest,
  openScratchDatabase,
  schemaVersionBefore,
} from './test-database';
import { doWorkout } from './test-helpers';
import { createTracker, type Tracker } from './tracker';

type OldDatabase = ReturnType<typeof createTestDatabaseAt>;
type Tables = Record<string, Record<string, unknown>[]>;

const damagedFile = "That file isn't a Notch backup, or it's damaged";

// The schema version of the first app that exported Backup files (#20), from
// before Meals: the oldest a Backup file can be.
const oldest = schemaVersionBefore('0014_create_meals');

// The format an app at each schema version wrote its Backup files in: 1, and
// one more for each migration that came with a step upgrading older files,
// before the migrations took that over (docs/adr/0002).
const formatBumps = [
  '0018_drop_exercise_entries_notes',
  '0020_add_exercises_rep_range',
  '0021_templates_become_categories',
  '0022_drop_workouts_rotation_id',
].map(schemaVersionBefore);
function formatVersionAt(schemaVersion: number) {
  return 1 + formatBumps.filter(before => before < schemaVersion).length;
}

// A phone at the oldest version that could export a Backup file, holding some
// of everything later migrations change:
// - Exercise notes, warm-ups, two of them for one Exercise and one after the
//   working Sets of another, a rest length, a hidden custom Exercise
// - Templates with Targets: Push, a later "push " that becomes one Category
//   with it, Pull, Legs never trained from, and Arms, deleted after a Workout
// - the active Rotation Push → Pull → "push " → Legs, with Workouts recorded
//   against it
// - a backfilled Workout with no Template, a discarded one, and Pull in
//   progress with its rest running and Sets still planned
function oldestPhone(): OldDatabase {
  const db = createTestDatabaseAt(oldest);
  db.run(sql`UPDATE settings SET display_unit = 'lb', default_rest_seconds = 90`);
  db.run(sql`UPDATE exercises SET default_rest_seconds = 180 WHERE name = 'Squat'`);
  db.run(sql`INSERT INTO exercises (id, name, tracking_type, muscle_group, is_custom, deleted_at)
             VALUES ('landmine', 'Landmine Press', 'weighted', 'shoulders', 1, 1000)`);
  db.run(sql`INSERT INTO templates (id, name, created_at, updated_at, deleted_at) VALUES
               ('push', 'Push', 1000, 1000, NULL),
               ('pull', 'Pull', 2000, 2000, NULL),
               ('push-again', 'push ', 3000, 3000, NULL),
               ('legs', 'Legs', 4000, 4000, NULL),
               ('arms', 'Arms', 5000, 9000, 9000)`);
  const target = (
    id: string,
    templateId: string,
    exercise: string,
    [minReps, maxReps]: [number, number],
    weight: number | null,
    updatedAt: number,
    deletedAt: number | null = null,
  ) =>
    db.run(sql`INSERT INTO template_exercises
                 (id, template_id, exercise_id, position, target_sets, min_reps, max_reps,
                  target_weight, target_weight_unit, updated_at, deleted_at)
               SELECT ${id}, ${templateId}, id, 0, 3, ${minReps}, ${maxReps}, ${weight}, 'kg',
                      ${updatedAt}, ${deletedAt}
               FROM exercises WHERE name = ${exercise}`);
  // Bench Press is in both Pushes, the later one changed last, and in Arms,
  // changed later still but deleted with it.
  target('target-push', 'push', 'Bench Press', [5, 8], 60, 1500);
  target('target-pull', 'pull', 'Pull-up', [6, 10], null, 2500);
  target('target-push-again', 'push-again', 'Bench Press', [6, 10], 55, 3500);
  target('target-legs', 'legs', 'Squat', [3, 5], 100, 4500);
  target('target-arms', 'arms', 'Bench Press', [12, 15], 30, 9000, 9000);
  db.run(sql`INSERT INTO rotations (id, name, is_active) VALUES ('ppl', 'PPL', 1)`);
  db.run(sql`INSERT INTO rotation_entries (id, rotation_id, template_id, position) VALUES
               ('place-push', 'ppl', 'push', 0),
               ('place-pull', 'ppl', 'pull', 1),
               ('place-push-again', 'ppl', 'push-again', 2),
               ('place-legs', 'ppl', 'legs', 3)`);

  // A Workout of one Exercise at 6 pm on `date`, finished an hour later unless
  // it's still in progress.
  const workout = (
    id: string,
    date: string,
    exercise: string,
    from: { templateId?: string; rotationId?: string; targetId?: string } = {},
    { inProgress = false, backfilled = false, discarded = false } = {},
  ) => {
    const startedAt = Date.parse(`${date}T18:00:00-04:00`);
    db.run(sql`INSERT INTO workouts
                 (id, local_date, started_at, finished_at, rest_ends_at, is_backfilled,
                  template_id, rotation_id, deleted_at)
               VALUES (${id}, ${date}, ${startedAt},
                       ${inProgress || discarded ? null : startedAt + 3_600_000},
                       ${inProgress ? startedAt + 120_000 : null}, ${backfilled ? 1 : 0},
                       ${from.templateId ?? null}, ${from.rotationId ?? null},
                       ${discarded ? startedAt + 60_000 : null})`);
    db.run(sql`INSERT INTO exercise_entries
                 (id, workout_id, exercise_id, position, notes, template_exercise_id)
               SELECT ${`entry-${id}`}, ${id}, id, 0, ${id === 'from-push' ? 'Pause at the bottom' : ''},
                      ${from.targetId ?? null}
               FROM exercises WHERE name = ${exercise}`);
    return `entry-${id}`;
  };
  const sets = (
    entryId: string,
    logged: [weight: number | null, unit: string, reps: number, warmUp?: boolean][],
  ) =>
    logged.forEach(([weight, unit, reps, warmUp = false], position) =>
      db.run(sql`INSERT INTO sets
                   (id, exercise_entry_id, position, weight, weight_unit, reps, is_warm_up, logged_at)
                 VALUES (${`${entryId}-set-${position}`}, ${entryId}, ${position}, ${weight},
                         ${unit}, ${reps}, ${warmUp ? 1 : 0}, ${1_789_000_000_000 + position})`),
    );

  const ppl = { rotationId: 'ppl' };
  const push = workout('from-push', '2026-09-01', 'Bench Press', {
    templateId: 'push',
    targetId: 'target-push',
    ...ppl,
  });
  sets(push, [
    [40, 'kg', 10, true],
    [50, 'kg', 5, true],
    [60, 'kg', 8],
    [60, 'kg', 8],
    [60, 'kg', 6],
  ]);
  db.run(sql`UPDATE sets SET deleted_at = 1789000001000 WHERE id = ${`${push}-set-4`}`);
  const pushAgain = workout('from-push-again', '2026-09-03', 'Bench Press', {
    templateId: 'push-again',
    targetId: 'target-push-again',
    ...ppl,
  });
  sets(pushAgain, [[55, 'kg', 10], [55, 'kg', 9]]);
  const arms = workout('from-arms', '2026-09-05', 'Bench Press', {
    templateId: 'arms',
    targetId: 'target-arms',
  });
  sets(arms, [[30, 'kg', 15]]);
  const backfilled = workout('backfilled', '2026-09-06', 'Squat', {}, { backfilled: true });
  sets(backfilled, [[225, 'lb', 5], [225, 'lb', 5], [135, 'lb', 10, true]]);
  workout('discarded', '2026-09-07', 'Deadlift', {}, { discarded: true });
  const pull = workout(
    'from-pull',
    '2026-09-08',
    'Pull-up',
    { templateId: 'pull', targetId: 'target-pull', ...ppl },
    { inProgress: true },
  );
  sets(pull, [[null, 'kg', 8]]);
  db.run(sql`INSERT INTO planned_sets (id, exercise_entry_id, position, weight, weight_unit, reps)
             VALUES ('planned-1', ${pull}, 0, NULL, 'kg', 8),
                    ('planned-2', ${pull}, 1, NULL, 'kg', 8)`);
  return db;
}

// Everything on a phone, as its Backup file holds it. When a row was deleted
// or last changed is left out: a migration stamps the moment it runs, which
// isn't the same for a phone updating and for a file being imported.
async function dataOn(tracker: Tracker) {
  const { tables } = JSON.parse(await tracker.exportBackup('1.0.0')) as { tables: Tables };
  return Object.fromEntries(
    Object.entries(tables).map(([name, rows]) => [
      name,
      rows.map(({ updated_at, ...row }) => ({ ...row, deleted_at: row.deleted_at !== null })),
    ]),
  );
}

// A phone of today's version with a Workout of its own on it.
async function phoneWithAWorkout() {
  const phone = createTracker(createTestDatabase(), { openScratchDatabase });
  await doWorkout(phone, 'Deadlift', [{ weight: 140, reps: 5 }]);
  return phone;
}

// Imports the phone's Backup file, at the schema version it's at, on a phone
// of today's version, and checks that gives just what the phone has once it
// updates itself.
async function importJustAsUpdated(phone: OldDatabase, schemaVersion: number) {
  const file = backupFileOf(phone, formatVersionAt(schemaVersion));
  migrateToLatest(phone);
  const newPhone = await phoneWithAWorkout();

  await newPhone.importBackup(file);

  expect(await dataOn(newPhone)).toEqual(await dataOn(createTracker(phone)));
  return newPhone;
}

describe('A Backup file from an older version of Notch', () => {
  const versions = Array.from(
    { length: journal.entries.length - oldest + 1 },
    (_, index) => oldest + index,
  );

  it.each(versions)(
    'from schema version %i imports just as the phone itself updated',
    async schemaVersion => {
      const phone = oldestPhone();
      migrateTo(phone, schemaVersion);

      const newPhone = await importJustAsUpdated(phone, schemaVersion);

      expect(await newPhone.getWorkoutInProgress()).toMatchObject({
        categoryName: 'Pull',
        entries: [{ exercise: { name: 'Pull-up' }, state: 'current' }],
      });
      // Each Exercise's first warm-up, ahead of its working Sets (0048).
      const weightsIn = async (workoutId: string) =>
        (await newPhone.getWorkout(workoutId))?.entries[0].sets.map(set => set.weight);
      expect(await weightsIn('from-push')).toEqual([40, 60, 60]);
      expect(await weightsIn('backfilled')).toEqual([135, 225, 225]);
    },
  );

  it('from before Splits of one name were merged, holding copies, imports just as the phone updated', async () => {
    const phone = oldestPhone();
    const schemaVersion = schemaVersionBefore('0031_merge_split_copies');
    migrateTo(phone, schemaVersion);
    // Push / Pull / Legs three times, in two capitals, the first made active.
    phone.run(sql`INSERT INTO splits (id, name, is_active, created_at) VALUES
                    ('ppl-1', 'Push / Pull / Legs', 1, 1000),
                    ('ppl-2', 'push / pull / legs', 0, 2000),
                    ('ppl-3', 'Push / Pull / Legs', 0, 3000)`);
    phone.run(sql`INSERT INTO split_entries (id, split_id, category_id, position)
                  SELECT 'place-' || splits.id, splits.id, categories.id, 0
                  FROM splits, categories WHERE categories.name = 'Pull'`);

    const newPhone = await importJustAsUpdated(phone, schemaVersion);

    const splits = await newPhone.getSplits();
    expect(splits.map(({ id, entries }) => [id, entries.map(e => e.category.name)])).toEqual([
      ['ppl-1', ['Pull']],
    ]);
  });

  it('from before built-in Categories lost their Exercises, with Categories linked to them, imports just as the phone updated', async () => {
    const phone = oldestPhone();
    const schemaVersion = schemaVersionBefore('0032_drop_built_in_starting_exercises');
    migrateTo(phone, schemaVersion);
    // Pull, trained, and two new Categories never done, all made by a
    // built-in Split: Chest, which started with the built-in Chest's
    // Exercises, and Back, whose Exercises the lifter set to Deadlift, which
    // 0045 drops (#93).
    phone.run(sql`INSERT INTO categories (id, name, exercises_edited_at)
                  VALUES ('chest', 'Chest', NULL), ('back', 'Back', 1796600000000)`);
    phone.run(sql`UPDATE categories
                  SET built_in_category_id =
                    (SELECT id FROM built_in_categories WHERE built_in_categories.name = categories.name)
                  WHERE name IN ('Pull', 'Chest', 'Back')`);
    phone.run(sql`INSERT INTO category_exercises (id, category_id, exercise_id, position)
                  SELECT 'back-deadlift', 'back', id, 0 FROM exercises WHERE name = 'Deadlift'`);

    const newPhone = await importJustAsUpdated(phone, schemaVersion);

    const { tables } = JSON.parse(await newPhone.exportBackup('1.0.0')) as { tables: Tables };
    expect(Object.keys(tables)).not.toContain('starting_exercises');
    expect(Object.keys(tables)).not.toContain('category_exercises');
    expect(Object.keys(tables.categories[0])).not.toContain('built_in_category_id');
    expect(Object.keys(tables.categories[0])).not.toContain('exercises_edited_at');
  });

  it.each<[string, (tables: Tables) => void]>([
    [
      'leaves out a table its version had',
      tables => {
        delete tables.rotations;
      },
    ],
    [
      'leaves out a column its version had',
      tables => {
        for (const entry of tables.exercise_entries) delete entry.notes;
      },
    ],
    [
      'has a table its version never had',
      tables => {
        tables.meals = [];
      },
    ],
  ])('is refused when it %s, changing nothing', async (_, damage) => {
    const file = JSON.parse(backupFileOf(oldestPhone(), 1));
    damage(file.tables);
    const phone = await phoneWithAWorkout();
    const before = await dataOn(phone);

    await expect(phone.importBackup(JSON.stringify(file))).rejects.toThrow(damagedFile);

    expect(await dataOn(phone)).toEqual(before);
  });

  it("is refused when it can't be brought up to date, changing nothing", async () => {
    // From before the built-in Exercise library (0003), with an Exercise that
    // already has a built-in's ID, so adding the library fails.
    const old = createTestDatabaseBefore('0003_insert_built_in_exercises');
    old.run(sql`INSERT INTO exercises (id, name, tracking_type, muscle_group)
                VALUES ('727a98e3-704c-4027-8be1-9a2b89dec956', 'Bench Press', 'weighted', 'chest')`);
    const phone = await phoneWithAWorkout();
    const before = await dataOn(phone);

    await expect(phone.importBackup(backupFileOf(old, 1))).rejects.toThrow(
      `${damagedFile}: it couldn't be brought up to date.`,
    );

    expect(await dataOn(phone)).toEqual(before);
  });
});
