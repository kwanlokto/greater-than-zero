import { sql } from 'drizzle-orm';

import { createTestDatabase, createTestDatabaseBefore, migrateToLatest } from './test-database';
import { findExerciseByName, namesStartingWith } from './test-helpers';
import { createTracker } from './tracker';

type OldDatabase = ReturnType<typeof createTestDatabaseBefore>;

// Migrations run at launch on a phone that already has data, so each one that
// changes existing tables is tried on a database from before it. The data from
// before goes in as SQL, since the tracker only knows today's tables; what the
// lifter has afterwards is read through the tracker.

// A finished Workout of Bench Press on 2026-09-28, two Sets, as a database
// before `0018` held it.
function addBenchWorkout(db: OldDatabase) {
  db.run(sql`INSERT INTO workouts (id, local_date, started_at, finished_at)
             VALUES ('workout-1', '2026-09-28', 1790636400000, 1790640000000)`);
  db.run(sql`INSERT INTO exercise_entries (id, workout_id, exercise_id, position)
             SELECT 'entry-1', 'workout-1', id, 0 FROM exercises WHERE name = 'Bench Press'`);
  db.run(sql`INSERT INTO sets (id, exercise_entry_id, position, weight, weight_unit, reps, logged_at)
             VALUES ('set-1', 'entry-1', 0, 60, 'kg', 10, 1790636500000),
                    ('set-2', 'entry-1', 1, 60, 'kg', 8, 1790636700000)`);
}

// The lifter's own Categories among `categories`, leaving out the built-in
// Splits' ones every phone is given by `0044`, whose IDs are the built-in
// Categories' own.
function theirs<T extends { id: string }>(db: OldDatabase, categories: T[]) {
  const builtIn = new Set(
    db.all<{ id: string }>(sql`SELECT id FROM built_in_categories`).map(({ id }) => id),
  );
  return categories.filter(({ id }) => !builtIn.has(id));
}

function columnsOf(db: OldDatabase, table: string) {
  return db
    .all<{ name: string }>(sql`SELECT name FROM pragma_table_info(${table})`)
    .map(({ name }) => name);
}

describe('Migrations', () => {
  it('drop Exercise notes, keeping every Exercise entry and its Sets', async () => {
    const db = createTestDatabaseBefore('0018_drop_exercise_entries_notes');
    addBenchWorkout(db);
    db.run(sql`UPDATE exercise_entries SET notes = 'Pause at the bottom'`);

    migrateToLatest(db);

    expect(columnsOf(db, 'exercise_entries')).not.toContain('notes');
    expect(db.all(sql`PRAGMA foreign_key_check`)).toEqual([]);
    const { workouts } = await createTracker(db).getDay('2026-09-28');
    expect(workouts.map(workout => workout.entries.map(entry => entry.exercise.name))).toEqual([
      ['Bench Press'],
    ]);
    expect(workouts[0].entries[0].sets.map(set => [set.weight, set.reps])).toEqual([
      [60, 10],
      [60, 8],
    ]);
  });

  it('give planned Sets a warm-up mark, leaving those already planned as working Sets', async () => {
    const db = createTestDatabaseBefore('0019_add_planned_sets_is_warm_up');
    db.run(sql`INSERT INTO workouts (id, local_date, started_at)
               VALUES ('workout-1', '2026-11-16', 1794870000000)`);
    db.run(sql`INSERT INTO exercise_entries (id, workout_id, exercise_id, position)
               SELECT 'entry-1', 'workout-1', id, 0 FROM exercises WHERE name = 'Bench Press'`);
    db.run(sql`INSERT INTO planned_sets (id, exercise_entry_id, position, weight, weight_unit, reps)
               VALUES ('planned-1', 'entry-1', 0, 60, 'kg', 8)`);

    migrateToLatest(db);

    const inProgress = await createTracker(db).getWorkoutInProgress();
    expect(inProgress?.entries[0].plannedSets).toEqual([
      { id: 'planned-1', weight: 60, weightUnit: 'kg', reps: 8, isWarmUp: false, isDrop: false },
    ]);
  });

  it('give each Exercise a rep range, from its most recently changed Target', async () => {
    const db = createTestDatabaseBefore('0020_add_exercises_rep_range');
    db.run(sql`INSERT INTO templates (id, name) VALUES ('push', 'Push'), ('heavy', 'Heavy')`);
    // Bench Press has two Targets, the one in Heavy changed later; Squat's only
    // Target was removed from its Template; Dip never had one.
    const target = (id: string, template: string, exercise: string, range: number[], at: number) =>
      db.run(sql`INSERT INTO template_exercises
                   (id, template_id, exercise_id, position, target_sets, min_reps, max_reps,
                    target_weight, target_weight_unit, updated_at)
                 SELECT ${id}, ${template}, id, 0, 3, ${range[0]}, ${range[1]}, 60, 'kg', ${at}
                 FROM exercises WHERE name = ${exercise}`);
    target('target-1', 'push', 'Bench Press', [10, 15], 1790000000000);
    target('target-2', 'heavy', 'Bench Press', [4, 6], 1791000000000);
    target('target-3', 'heavy', 'Squat', [3, 5], 1791000000000);
    db.run(sql`UPDATE template_exercises SET deleted_at = 1792000000000 WHERE id = 'target-3'`);

    migrateToLatest(db);

    const tracker = createTracker(db);
    const rangeOf = async (name: string) => {
      const { minReps, maxReps } = await findExerciseByName(tracker, name);
      return [minReps, maxReps];
    };
    expect(await rangeOf('Bench Press')).toEqual([4, 6]);
    expect(await rangeOf('Squat')).toEqual([8, 12]);
    expect(await rangeOf('Dip')).toEqual([8, 12]);
  });

  describe('dropping the Rotation a Workout counted toward', () => {
    // A phone from before then: a Workout in Push, recorded against PPL.
    function phoneWithARotation() {
      const db = createTestDatabaseBefore('0022_drop_workouts_rotation_id');
      db.run(sql`INSERT INTO categories (id, name) VALUES ('push', 'Push'), ('pull', 'Pull')`);
      db.run(sql`INSERT INTO rotations (id, name, is_active) VALUES ('ppl', 'PPL', 1)`);
      db.run(sql`INSERT INTO rotation_entries (id, rotation_id, category_id, position)
                 VALUES ('place-1', 'ppl', 'push', 0), ('place-2', 'ppl', 'pull', 1)`);
      addBenchWorkout(db);
      db.run(sql`UPDATE workouts SET category_id = 'push', rotation_id = 'ppl'`);
      return db;
    }

    it('keeps every Workout in its Category', async () => {
      const db = phoneWithARotation();

      migrateToLatest(db);

      expect(columnsOf(db, 'workouts')).not.toContain('rotation_id');
      expect(db.all(sql`PRAGMA foreign_key_check`)).toEqual([]);
      const tracker = createTracker(db);
      const { workouts } = await tracker.getDay('2026-09-28');
      expect(workouts.map(workout => [workout.categoryName, workout.entries[0].sets.length])).toEqual(
        [['Push', 2]],
      );
    });
  });

  describe('showing one Exercise at a time', () => {
    // A phone from before then with a Workout of Bench Press, Dip and Cable
    // Fly in progress, and these Sets logged: [entry, minutes in].
    function phoneMidWorkout(logged: [entry: string, minute: number][]) {
      const db = createTestDatabaseBefore('0024_one_exercise_at_a_time');
      const startedAt = Date.parse('2026-12-01T18:00:00-05:00');
      db.run(sql`INSERT INTO workouts (id, local_date, started_at)
                 VALUES ('workout-1', '2026-12-01', ${startedAt})`);
      ['Bench Press', 'Dip', 'Cable Fly'].forEach((name, position) =>
        db.run(sql`INSERT INTO exercise_entries (id, workout_id, exercise_id, position)
                   SELECT ${`entry-${position}`}, 'workout-1', id, ${position}
                   FROM exercises WHERE name = ${name}`),
      );
      logged.forEach(([entry, minute], position) =>
        db.run(sql`INSERT INTO sets
                     (id, exercise_entry_id, position, weight, weight_unit, reps, logged_at)
                   VALUES (${`set-${position}`}, ${entry}, ${position}, 20, 'kg', 10,
                           ${startedAt + minute * 60_000})`),
      );
      return db;
    }

    async function statesAfterUpdating(db: OldDatabase) {
      migrateToLatest(db);
      expect(db.all(sql`PRAGMA foreign_key_check`)).toEqual([]);
      const workout = await createTracker(db).getWorkoutInProgress();
      return workout?.entries.map(entry => [entry.exercise.name, entry.state]);
    }

    it('carries a Workout in progress on from the Exercise with its latest Set', async () => {
      const db = phoneMidWorkout([
        ['entry-1', 5],
        ['entry-0', 20],
      ]);

      expect(await statesAfterUpdating(db)).toEqual([
        ['Bench Press', 'current'],
        ['Dip', 'done'],
        ['Cable Fly', 'to do'],
      ]);
    });

    it('opens one with nothing logged on its first Exercise', async () => {
      const db = phoneMidWorkout([]);

      expect(await statesAfterUpdating(db)).toEqual([
        ['Bench Press', 'current'],
        ['Dip', 'to do'],
        ['Cable Fly', 'to do'],
      ]);
    });
  });

  it('link the Sets confirmed from a plan to their planned Sets, not those skipped or logged otherwise', async () => {
    const db = createTestDatabaseBefore('0025_set_logged_from_plan');
    const at = (minute: number) => Date.parse('2026-12-05T18:00:00-05:00') + minute * 60_000;
    db.run(sql`INSERT INTO workouts (id, local_date, started_at)
               VALUES ('workout-1', '2026-12-05', ${at(0)})`);
    db.run(sql`INSERT INTO exercise_entries (id, workout_id, exercise_id, position)
               SELECT 'entry-1', 'workout-1', id, 0 FROM exercises WHERE name = 'Bench Press'`);
    db.run(sql`UPDATE workouts SET current_entry_id = 'entry-1'`);
    // Confirming a planned Set took it off the plan as the Set's logged time;
    // skipping one logged nothing.
    db.run(sql`INSERT INTO planned_sets (id, exercise_entry_id, position, weight, weight_unit, reps, deleted_at)
               VALUES ('planned-1', 'entry-1', 0, 60, 'kg', 8, ${at(5)}),
                      ('planned-2', 'entry-1', 1, 60, 'kg', 8, ${at(8)}),
                      ('planned-3', 'entry-1', 2, 60, 'kg', 8, ${at(11)})`);
    db.run(sql`INSERT INTO sets (id, exercise_entry_id, position, weight, weight_unit, reps, logged_at)
               VALUES ('set-1', 'entry-1', 0, 60, 'kg', 8, ${at(5)}),
                      ('set-2', 'entry-1', 1, 60, 'kg', 8, ${at(11)}),
                      ('set-3', 'entry-1', 2, 50, 'kg', 12, ${at(14)})`);

    migrateToLatest(db);

    expect(db.all(sql`PRAGMA foreign_key_check`)).toEqual([]);
    expect(db.all(sql`SELECT id, planned_set_id FROM sets ORDER BY position`)).toEqual([
      { id: 'set-1', planned_set_id: 'planned-1' },
      { id: 'set-2', planned_set_id: 'planned-3' },
      { id: 'set-3', planned_set_id: null },
    ]);
    const inProgress = await createTracker(db).getWorkoutInProgress();
    expect(inProgress?.entries[0].sets.map(set => set.fromPlan)).toEqual([true, true, false]);
  });

  describe('replacing Rotations with Splits', () => {
    // A phone from before then: Push → Pull, the active Rotation, and Upper →
    // Lower beside it; a finished Workout of Bench Press in Push, and one in
    // Pull in progress with a Set planned.
    function phoneWithRotations() {
      const db = createTestDatabaseBefore('0026_splits_replace_rotations');
      db.run(sql`INSERT INTO categories (id, name)
                 VALUES ('push', 'Push'), ('pull', 'Pull'), ('upper', 'Upper'), ('lower', 'Lower')`);
      db.run(sql`INSERT INTO rotations (id, name, is_active)
                 VALUES ('ppl', 'PPL', 1), ('ul', 'Upper Lower', 0)`);
      db.run(sql`INSERT INTO rotation_entries (id, rotation_id, category_id, position)
                 VALUES ('place-1', 'ppl', 'push', 0), ('place-2', 'ppl', 'pull', 1),
                        ('place-3', 'ul', 'upper', 0), ('place-4', 'ul', 'lower', 1)`);
      addBenchWorkout(db);
      db.run(sql`UPDATE workouts SET category_id = 'push'`);
      db.run(sql`INSERT INTO workouts (id, local_date, started_at, category_id)
                 VALUES ('workout-2', '2026-09-30', 1790809200000, 'pull')`);
      db.run(sql`INSERT INTO exercise_entries (id, workout_id, exercise_id, position)
                 SELECT 'entry-2', 'workout-2', id, 0 FROM exercises WHERE name = 'Pull-up'`);
      db.run(sql`UPDATE workouts SET current_entry_id = 'entry-2' WHERE id = 'workout-2'`);
      db.run(sql`INSERT INTO planned_sets (id, exercise_entry_id, position, weight, weight_unit, reps)
                 VALUES ('planned-1', 'entry-2', 0, NULL, 'kg', 8)`);
      return db;
    }

    it('drops every Rotation, so there are no Splits and nothing is next up', async () => {
      const db = phoneWithRotations();

      migrateToLatest(db);

      expect(db.all(sql`PRAGMA foreign_key_check`)).toEqual([]);
      const tracker = createTracker(db);
      expect(await tracker.getSplits()).toEqual([]);
      expect(await tracker.getNextUp()).toBeNull();
    });

    it('keeps every Category, finished Workout and Workout in progress, with its plan', async () => {
      const db = phoneWithRotations();

      migrateToLatest(db);

      const tracker = createTracker(db);
      expect(theirs(db, await tracker.getCategories()).map(({ name }) => name)).toEqual([
        'Lower',
        'Pull',
        'Push',
        'Upper',
      ]);
      const { workouts } = await tracker.getDay('2026-09-28');
      expect(workouts.map(workout => [workout.categoryName, workout.entries[0].sets.length])).toEqual(
        [['Push', 2]],
      );
      expect(await tracker.getWorkoutInProgress()).toMatchObject({
        categoryName: 'Pull',
        entries: [{ exercise: { name: 'Pull-up' }, state: 'current', plannedSets: [{ reps: 8 }] }],
      });
    });
  });

  describe('merging Splits of one name', () => {
    // A phone from before then, when a name could be more than one Split:
    // Push / Pull / Legs three times, the active one made neither first nor
    // last; Arnold twice, none active, and once more deleted; Upper / Lower
    // in two capitals, made at the same moment; and Full Body once. A
    // finished Workout of Bench Press in Push.
    function phoneWithCopies() {
      const db = createTestDatabaseBefore('0031_merge_split_copies');
      db.run(sql`INSERT INTO categories (id, name)
                 VALUES ('push', 'Push'), ('pull', 'Pull'), ('legs', 'Legs'),
                        ('chest-back', 'Chest & Back'), ('upper', 'Upper'), ('lower', 'Lower')`);
      db.run(sql`INSERT INTO splits (id, name, is_active, created_at, deleted_at)
                 VALUES ('ppl-1', 'Push / Pull / Legs', 0, 1796000000000, NULL),
                        ('ppl-2', 'Push / Pull / Legs', 1, 1796100000000, NULL),
                        ('ppl-3', 'Push / Pull / Legs', 0, 1796200000000, NULL),
                        ('arnold-1', 'Arnold', 0, 1796000000000, NULL),
                        ('arnold-2', 'Arnold', 0, 1796100000000, NULL),
                        ('arnold-gone', 'Arnold', 0, 1796200000000, 1796300000000),
                        ('ul-a', 'upper / lower', 0, 1796000000000, NULL),
                        ('ul-b', 'Upper / Lower', 0, 1796000000000, NULL),
                        ('full', 'Full Body', 0, 1796000000000, NULL)`);
      db.run(sql`INSERT INTO split_entries (id, split_id, category_id, position)
                 VALUES ('p1-push', 'ppl-1', 'push', 0), ('p1-pull', 'ppl-1', 'pull', 1),
                        ('p1-legs', 'ppl-1', 'legs', 2),
                        ('p2-legs', 'ppl-2', 'legs', 0), ('p2-push', 'ppl-2', 'push', 1),
                        ('p2-pull', 'ppl-2', 'pull', 2),
                        ('p3-push', 'ppl-3', 'push', 0), ('p3-pull', 'ppl-3', 'pull', 1),
                        ('a1-chest-back', 'arnold-1', 'chest-back', 0),
                        ('a1-legs', 'arnold-1', 'legs', 1),
                        ('a2-chest-back', 'arnold-2', 'chest-back', 0),
                        ('ua-upper', 'ul-a', 'upper', 0), ('ua-lower', 'ul-a', 'lower', 1),
                        ('ub-lower', 'ul-b', 'lower', 0), ('ub-upper', 'ul-b', 'upper', 1),
                        ('full-legs', 'full', 'legs', 0)`);
      db.run(sql`UPDATE split_entries SET deleted_at = 1796300000000
                 WHERE split_id = 'arnold-gone'`);
      addBenchWorkout(db);
      db.run(sql`UPDATE workouts SET category_id = 'push'`);
      return db;
    }

    it('keeps one Split of each name: the active one, else the one made last, a tie going by ID', async () => {
      const db = phoneWithCopies();

      migrateToLatest(db);

      expect(db.all(sql`PRAGMA foreign_key_check`)).toEqual([]);
      const splits = await createTracker(db).getSplits();
      expect(
        splits.map(({ id, name, isActive, entries }) => [
          id,
          name,
          isActive,
          entries.map(({ category }) => category.name),
        ]),
      ).toEqual([
        ['arnold-2', 'Arnold', false, ['Chest & Back']],
        ['full', 'Full Body', false, ['Legs']],
        ['ppl-2', 'Push / Pull / Legs', true, ['Legs', 'Push', 'Pull']],
        ['ul-b', 'Upper / Lower', false, ['Lower', 'Upper']],
      ]);
    });

    it('deletes the others with their places, as deleting a Split does', () => {
      const db = phoneWithCopies();

      migrateToLatest(db);

      // Each row the merge deleted was last changed when it was deleted.
      const deleted = (table: 'splits' | 'split_entries') =>
        db
          .all<{ id: string; changedThen: number }>(
            sql`SELECT id, updated_at = deleted_at AS changedThen
                FROM ${sql.identifier(table)} WHERE deleted_at IS NOT NULL ORDER BY id`,
          )
          .map(({ id, changedThen }) => [id, changedThen === 1]);
      expect(deleted('splits')).toEqual([
        ['arnold-1', true],
        // Deleted before, so left as it was.
        ['arnold-gone', false],
        ['ppl-1', true],
        ['ppl-3', true],
        ['ul-a', true],
      ]);
      expect(deleted('split_entries')).toEqual([
        ['a1-chest-back', true],
        ['a1-legs', true],
        ['p1-legs', true],
        ['p1-pull', true],
        ['p1-push', true],
        ['p3-pull', true],
        ['p3-push', true],
        ['ua-lower', true],
        ['ua-upper', true],
      ]);
      // Each place went at the moment its Split did.
      expect(
        db.all(sql`SELECT split_entries.id FROM split_entries JOIN splits ON splits.id = split_id
                   WHERE split_entries.deleted_at IS NOT splits.deleted_at`),
      ).toEqual([]);
    });

    it('keeps every Category and Workout, and what is next up', async () => {
      const db = phoneWithCopies();

      migrateToLatest(db);

      const tracker = createTracker(db);
      // As before: the Workout done last was in Push, and Pull is done empty.
      expect(await tracker.getNextUp()).toMatchObject({
        id: 'pull',
        name: 'Pull',
        startsWith: { from: 'nothing', exercises: [] },
      });
      expect(theirs(db, await tracker.getCategories()).map(({ name }) => name)).toEqual([
        'Chest & Back',
        'Legs',
        'Lower',
        'Pull',
        'Push',
        'Upper',
      ]);
      const { workouts } = await tracker.getDay('2026-09-28');
      expect(workouts.map(workout => [workout.categoryName, workout.entries[0].sets.length])).toEqual(
        [['Push', 2]],
      );
    });

    it('changes nothing on a phone with no two Splits of one name', () => {
      const db = createTestDatabaseBefore('0031_merge_split_copies');
      db.run(sql`INSERT INTO categories (id, name) VALUES ('push', 'Push'), ('legs', 'Legs')`);
      db.run(sql`INSERT INTO splits (id, name, is_active)
                 VALUES ('ppl', 'Push / Pull / Legs', 1),
                        ('ppl-ul', 'Push / Pull / Legs + Upper / Lower', 0),
                        ('pushpull', 'PushPull', 0), ('push-pull', 'Push Pull', 0)`);
      db.run(sql`INSERT INTO split_entries (id, split_id, category_id, position)
                 VALUES ('e1', 'ppl', 'push', 0), ('e2', 'ppl-ul', 'legs', 0),
                        ('e3', 'pushpull', 'push', 0), ('e4', 'push-pull', 'legs', 0)`);
      const rows = () => [
        db.all(sql`SELECT * FROM splits ORDER BY id`),
        db.all(sql`SELECT * FROM split_entries ORDER BY id`),
      ];
      const before = rows();

      migrateToLatest(db);

      expect(rows()).toEqual(before);
    });
  });

  describe('removing what built-in Categories brought', () => {
    // A phone from before then. Push and Pull came from built-in Push / Pull
    // / Legs, linked to its built-in Categories: Push never done, so starting
    // with the built-in Exercises; Pull done once, with Bench Press. Legs,
    // linked too, has Squat set by the lifter.
    function phoneWithBuiltInCategories() {
      const db = createTestDatabaseBefore('0032_drop_built_in_starting_exercises');
      for (const [id, name] of [
        ['push', 'Push'],
        ['pull', 'Pull'],
        ['legs', 'Legs'],
      ]) {
        db.run(sql`INSERT INTO categories (id, name, built_in_category_id)
                   SELECT ${id}, ${name}, id FROM built_in_categories WHERE name = ${name}`);
      }
      db.run(sql`UPDATE categories SET exercises_edited_at = 1796600000000 WHERE id = 'legs'`);
      db.run(sql`INSERT INTO category_exercises (id, category_id, exercise_id, position)
                 SELECT 'legs-squat', 'legs', id, 0 FROM exercises WHERE name = 'Squat'`);
      addBenchWorkout(db);
      db.run(sql`UPDATE workouts SET category_id = 'pull'`);
      return db;
    }

    it("drops the built-in Categories' Exercises and each Category's link to its built-in Category", () => {
      const db = phoneWithBuiltInCategories();

      migrateToLatest(db);

      expect(db.all(sql`PRAGMA foreign_key_check`)).toEqual([]);
      expect(
        db.all(sql`SELECT name FROM sqlite_master WHERE name = 'starting_exercises'`),
      ).toEqual([]);
      expect(columnsOf(db, 'categories')).not.toContain('built_in_category_id');
    });

    it('starts a Category never done empty, keeping every Workout and the library', async () => {
      const db = phoneWithBuiltInCategories();
      const library = () => db.all(sql`SELECT * FROM exercises ORDER BY rowid`);
      const libraryBefore = library();

      migrateToLatest(db);

      const tracker = createTracker(db);
      expect(await namesStartingWith(tracker, 'push')).toEqual([]);
      expect(await namesStartingWith(tracker, 'pull')).toEqual(['Bench Press']);
      // What the lifter set for Legs went with 0045 (#93).
      expect(await namesStartingWith(tracker, 'legs')).toEqual([]);
      // Every Exercise as it was, in every column it had: later migrations
      // add columns of their own, such as its note.
      expect(library()).toMatchObject(libraryBefore);
      const { workouts } = await tracker.getDay('2026-09-28');
      expect(workouts.map(workout => [workout.categoryName, workout.entries[0].sets.length])).toEqual(
        [['Pull', 2]],
      );
    });

    it('keeps the built-in Splits and their Categories, by name', async () => {
      const db = phoneWithBuiltInCategories();

      migrateToLatest(db);

      const builtIn = await createTracker(db).getBuiltInSplitsToPick();
      expect(
        Object.fromEntries(builtIn.map(({ name, categories }) => [name, categories.length])),
      ).toMatchObject({
        'Push / Pull / Legs': 3,
        Arnold: 3,
        'Body Part': 5,
      });
    });
  });
  describe('giving each Category muscle groups', () => {
    // A phone from before Categories had muscle groups, with one of each
    // kind the update tells apart.
    function phoneWithCategories() {
      const db = createTestDatabaseBefore('0033_category_muscle_groups');
      db.run(sql`INSERT INTO categories (id, name) VALUES
                 ('pull', 'pull'), ('done', 'Bench Day'), ('set', 'Leg Day'), ('unused', 'Someday')`);
      // Done in, with Bench Press and Barbell Curl.
      addBenchWorkout(db);
      db.run(sql`INSERT INTO exercise_entries (id, workout_id, exercise_id, position)
                 SELECT 'entry-2', 'workout-1', id, 1 FROM exercises WHERE name = 'Barbell Curl'`);
      db.run(sql`UPDATE workouts SET category_id = 'done'`);
      // Hidden from the library since, which still counts.
      db.run(sql`UPDATE exercises SET deleted_at = 1790700000000 WHERE name = 'Barbell Curl'`);
      // A built-in name done with Bench Press too, which the name outranks.
      db.run(sql`INSERT INTO workouts (id, local_date, started_at, finished_at, category_id)
                 VALUES ('workout-2', '2026-09-29', 1790722800000, 1790726400000, 'pull')`);
      db.run(sql`INSERT INTO exercise_entries (id, workout_id, exercise_id, position)
                 SELECT 'entry-3', 'workout-2', id, 0 FROM exercises WHERE name = 'Bench Press'`);
      // Set to start with Squat, never done.
      db.run(sql`INSERT INTO category_exercises (id, category_id, exercise_id, position)
                 SELECT 'set-squat', 'set', id, 0 FROM exercises WHERE name = 'Squat'`);
      // Only a Workout still in progress, which doesn't count.
      db.run(sql`INSERT INTO workouts (id, local_date, started_at, category_id)
                 VALUES ('workout-3', '2026-09-30', 1790809200000, 'unused')`);
      db.run(sql`INSERT INTO exercise_entries (id, workout_id, exercise_id, position)
                 SELECT 'entry-4', 'workout-3', id, 0 FROM exercises WHERE name = 'Squat'`);
      return db;
    }

    it("goes by a built-in Category's name, then the Exercises used, then gives every group", async () => {
      const db = phoneWithCategories();

      migrateToLatest(db);

      const categories = theirs(db, await createTracker(db).getCategories());
      expect(categories.map(({ name, muscleGroups }) => [name, muscleGroups])).toEqual([
        ['Bench Day', ['chest', 'biceps']],
        ['Leg Day', ['quads']],
        ['pull', ['back', 'biceps']],
        [
          'Someday',
          [
            'chest',
            'back',
            'shoulders',
            'biceps',
            'triceps',
            'quads',
            'hamstrings',
            'glutes',
            'calves',
            'core',
          ],
        ],
      ]);
      expect(db.all(sql`PRAGMA foreign_key_check`)).toEqual([]);
    });
  });

  describe('keeping the latest Exercise in place of the one left', () => {
    // A phone from before then with a Workout in progress of Bench Press,
    // done, then Dip, current, and Cable Fly to do: Bench Press is the
    // Exercise left. `currentEntryId` is the entry the row says is current.
    function phoneWithWorkoutInProgress(currentEntryId: string | null) {
      const db = createTestDatabaseBefore('0036_latest_exercise');
      db.run(sql`INSERT INTO workouts (id, local_date, started_at, current_entry_id)
                 VALUES ('workout-1', '2026-12-10', 1796940000000, NULL)`);
      for (const [id, name, position] of [
        ['bench', 'Bench Press', 0],
        ['dip', 'Dip', 1],
        ['fly', 'Cable Fly', 2],
      ] as const) {
        db.run(sql`INSERT INTO exercise_entries (id, workout_id, exercise_id, position)
                   SELECT ${id}, 'workout-1', id, ${position} FROM exercises WHERE name = ${name}`);
      }
      db.run(sql`INSERT INTO sets (id, exercise_entry_id, position, weight, weight_unit, reps, logged_at)
                 VALUES ('set-1', 'bench', 0, 60, 'kg', 10, 1796940100000)`);
      db.run(sql`UPDATE workouts SET current_entry_id = ${currentEntryId},
                   came_from_entry_id = 'bench', updated_at = 1790000000000`);
      return db;
    }

    it('has a Workout in progress reach its current Exercise', async () => {
      const db = phoneWithWorkoutInProgress('dip');

      migrateToLatest(db);

      expect(columnsOf(db, 'workouts')).not.toContain('came_from_entry_id');
      const workout = await createTracker(db).getWorkoutInProgress();
      expect(workout).toMatchObject({
        currentEntryId: 'dip',
        latestEntryId: 'dip',
        endReached: false,
        nextEntryId: 'fly',
      });
      expect(
        db.get<{ updatedAt: number }>(sql`SELECT updated_at AS updatedAt FROM workouts`)?.updatedAt,
      ).toBeGreaterThan(1790000000000);
      expect(db.all(sql`PRAGMA foreign_key_check`)).toEqual([]);
    });

    it('has one with none current reach its end', async () => {
      const db = phoneWithWorkoutInProgress(null);

      migrateToLatest(db);

      expect(await createTracker(db).getWorkoutInProgress()).toMatchObject({
        currentEntryId: null,
        latestEntryId: null,
        endReached: true,
      });
    });

    it('leaves a finished Workout with no latest Exercise', async () => {
      const db = createTestDatabaseBefore('0036_latest_exercise');
      addBenchWorkout(db);

      migrateToLatest(db);

      expect(await createTracker(db).getWorkout('workout-1')).toMatchObject({
        latestEntryId: null,
        endReached: false,
      });
    });
  });

  it('offer five built-in Splits, keeping a Split the lifter made from one no longer offered', async () => {
    const db = createTestDatabaseBefore('0038_fewer_built_in_splits');
    // Torso / Limbs, used: the lifter's own Split, active, of their own
    // Categories.
    db.run(sql`INSERT INTO categories (id, name) VALUES ('torso', 'Torso'), ('limbs', 'Limbs')`);
    db.run(sql`INSERT INTO splits (id, name, is_active) VALUES ('split-1', 'Torso / Limbs', 1)`);
    db.run(sql`INSERT INTO split_entries (id, split_id, category_id, position)
               VALUES ('entry-1', 'split-1', 'torso', 0), ('entry-2', 'split-1', 'limbs', 1)`);

    migrateToLatest(db);

    const tracker = createTracker(db);
    expect((await tracker.getBuiltInSplitsToPick()).map(({ name }) => name)).toEqual([
      'Full Body',
      'Upper / Lower',
      'Push / Pull / Legs',
      'Arnold',
      'Body Part',
    ]);
    const theirs = await tracker.getSplit('split-1');
    expect(theirs).toMatchObject({ name: 'Torso / Limbs', isActive: true });
    expect(theirs?.entries.map(({ category }) => category.name)).toEqual(['Torso', 'Limbs']);
    expect(await tracker.getNextUp()).toMatchObject({ name: 'Torso' });
  });

  it('leave out of finished Workouts the Exercises with no Set, keeping those of one in progress', async () => {
    const db = createTestDatabaseBefore('0037_leave_out_exercises_with_no_sets');
    addBenchWorkout(db);
    // Dip skipped, a planned Set left under it; Squat's only Set deleted.
    db.run(sql`INSERT INTO exercise_entries (id, workout_id, exercise_id, position)
               SELECT 'entry-2', 'workout-1', id, 1 FROM exercises WHERE name = 'Dip'`);
    db.run(sql`INSERT INTO planned_sets (id, exercise_entry_id, position, weight_unit, reps)
               VALUES ('planned-1', 'entry-2', 0, 'kg', 12)`);
    db.run(sql`INSERT INTO exercise_entries (id, workout_id, exercise_id, position)
               SELECT 'entry-3', 'workout-1', id, 2 FROM exercises WHERE name = 'Squat'`);
    db.run(sql`INSERT INTO sets (id, exercise_entry_id, position, weight, weight_unit, reps,
                                 logged_at, deleted_at)
               VALUES ('set-3', 'entry-3', 0, 100, 'kg', 5, 1790637000000, 1790638000000)`);
    // A Workout in progress, nothing logged yet.
    db.run(sql`INSERT INTO workouts (id, local_date, started_at)
               VALUES ('workout-2', '2026-09-30', 1790809200000)`);
    db.run(sql`INSERT INTO exercise_entries (id, workout_id, exercise_id, position)
               SELECT 'entry-4', 'workout-2', id, 0 FROM exercises WHERE name = 'Lunge'`);

    migrateToLatest(db);

    const tracker = createTracker(db);
    type Read = { entries: { exercise: { name: string } }[] } | null | undefined;
    const exercisesIn = (workout: Read) => workout?.entries.map(({ exercise }) => exercise.name);
    expect(exercisesIn(await tracker.getWorkout('workout-1'))).toEqual(['Bench Press']);
    expect((await tracker.getWorkout('workout-1'))?.entries[0].sets).toHaveLength(2);
    expect(exercisesIn(await tracker.getWorkoutInProgress())).toEqual(['Lunge']);
    expect(db.all(sql`SELECT id FROM planned_sets WHERE deleted_at IS NULL`)).toEqual([]);
    expect(
      db.all(sql`SELECT id FROM exercise_entries
                 WHERE deleted_at IS NOT NULL AND updated_at = deleted_at ORDER BY id`),
    ).toEqual([{ id: 'entry-2' }, { id: 'entry-3' }]);
  });

  it("give every phone the built-in Splits' Categories, keeping the lifter's of a name", async () => {
    const db = createTestDatabaseBefore('0044_built_in_categories');
    // The lifter's own Push, in their capitals and with their muscle groups,
    // and a Legs an older app deleted.
    db.run(sql`INSERT INTO categories (id, name) VALUES ('theirs', 'push')`);
    db.run(sql`INSERT INTO category_muscle_groups (id, category_id, muscle_group)
               VALUES ('theirs-chest', 'theirs', 'chest')`);
    db.run(sql`INSERT INTO categories (id, name, deleted_at)
               VALUES ('gone', 'Legs', 1790637000000)`);

    migrateToLatest(db);

    const categories = await createTracker(db).getCategories();
    expect(categories.map(({ name }) => name).sort()).toEqual(
      [
        'Arms',
        'Back',
        'Chest',
        'Chest & Back',
        'Full Body',
        'Legs',
        'Lower',
        'Pull',
        'push',
        'Shoulders',
        'Shoulders & Arms',
        'Upper',
      ].sort(),
    );
    const called = (name: string) => categories.find(category => category.name === name);
    expect(called('push')).toEqual({ id: 'theirs', name: 'push', muscleGroups: ['chest'] });
    expect(called('Legs')?.id).not.toBe('gone');
    expect(called('Legs')?.muscleGroups).toEqual(['quads', 'hamstrings', 'glutes', 'calves', 'core']);
    expect(called('Chest & Back')?.muscleGroups).toEqual(['chest', 'back']);
  });

  it("drop the Exercises set for a Category, and the blocks only they held, starting it from its latest Workout", async () => {
    const db = createTestDatabaseBefore('0045_retire_starting_exercises');
    // Pull, done once with Bench Press, then set to start with a Tabata of
    // Burpee and Squat on its own.
    db.run(sql`INSERT INTO categories (id, name, exercises_edited_at)
               VALUES ('mine', 'Bench Day', 1790700000000)`);
    addBenchWorkout(db);
    db.run(sql`UPDATE workouts SET category_id = 'mine'`);
    db.run(sql`INSERT INTO interval_blocks (id, format, work_seconds, rest_seconds, rounds, tabatas)
               VALUES ('set-block', 'tabata', 20, 10, 8, 1)`);
    db.run(sql`INSERT INTO category_exercises (id, category_id, exercise_id, position, interval_block_id)
               SELECT 'set-burpee', 'mine', id, 0, 'set-block' FROM exercises WHERE name = 'Burpee'`);
    db.run(sql`INSERT INTO category_exercises (id, category_id, exercise_id, position)
               SELECT 'set-squat', 'mine', id, 1 FROM exercises WHERE name = 'Squat'`);

    migrateToLatest(db);

    expect(db.all(sql`SELECT name FROM sqlite_master WHERE name = 'category_exercises'`)).toEqual(
      [],
    );
    expect(columnsOf(db, 'categories')).not.toContain('exercises_edited_at');
    expect(db.all(sql`SELECT id FROM interval_blocks WHERE id = 'set-block'`)).toEqual([]);
    expect(db.all(sql`PRAGMA foreign_key_check`)).toEqual([]);
    expect(await namesStartingWith(createTracker(db), 'mine')).toEqual(['Bench Press']);
  });

  it('keep the Category of a finished Workout, and let one in progress change its own until it is finished', async () => {
    const db = createTestDatabaseBefore('0046_started_in_category');
    db.run(sql`INSERT INTO categories (id, name) VALUES ('mine', 'Bench Day')`);
    addBenchWorkout(db);
    db.run(sql`UPDATE workouts SET category_id = 'mine'`);
    db.run(sql`INSERT INTO workouts (id, local_date, started_at, category_id)
               VALUES ('workout-2', '2026-09-30', 1790809200000, 'mine')`);

    migrateToLatest(db);

    const tracker = createTracker(db);
    await expect(tracker.setWorkoutCategory('workout-1', null)).rejects.toThrow(
      'A finished Workout keeps its Category',
    );
    await tracker.setWorkoutCategory('workout-2', null);
    expect(await tracker.getWorkout('workout-1')).toMatchObject({ categoryName: 'Bench Day' });
    expect(await tracker.getWorkoutInProgress()).toMatchObject({ categoryName: null });
  });

  describe('leaving each Exercise one warm-up, ahead of its working Sets', () => {
    const startedAt = 1798400000000;

    // A phone from before then with one Workout of these Exercises, finished
    // unless it's in progress, which has its first current. Each Set, logged or
    // planned, is written as "80×8", "W 40×10" for a warm-up or "D 60×8" for a
    // drop, in kg, and in brackets once deleted.
    function phoneWith(
      exercises: Record<string, { logged?: string[]; planned?: string[] }>,
      { inProgress = false } = {},
    ) {
      const db = createTestDatabaseBefore('0048_one_warm_up');
      db.run(sql`INSERT INTO workouts (id, local_date, started_at, finished_at)
                 VALUES ('workout', '2026-12-27', ${startedAt},
                         ${inProgress ? null : startedAt + 3_600_000})`);
      Object.entries(exercises).forEach(([name, { logged = [], planned = [] }], index) => {
        db.run(sql`INSERT INTO exercise_entries (id, workout_id, exercise_id, position)
                   SELECT ${name}, 'workout', id, ${index} FROM exercises WHERE name = ${name}`);
        logged.map(read).forEach(({ kg, reps, warmUp, drop, deletedAt }, position) =>
          db.run(sql`INSERT INTO sets
                       (id, exercise_entry_id, position, weight, weight_unit, reps, is_warm_up,
                        is_drop, logged_at, updated_at, deleted_at)
                     VALUES (${`${name} ${position}`}, ${name}, ${position}, ${kg}, 'kg', ${reps},
                             ${warmUp}, ${drop}, ${startedAt + position}, ${startedAt}, ${deletedAt})`),
        );
        planned.map(read).forEach(({ kg, reps, warmUp, drop, deletedAt }, position) =>
          db.run(sql`INSERT INTO planned_sets
                       (id, exercise_entry_id, position, weight, weight_unit, reps, is_warm_up,
                        is_drop, updated_at, deleted_at)
                     VALUES (${`planned ${name} ${position}`}, ${name}, ${position}, ${kg}, 'kg',
                             ${reps}, ${warmUp}, ${drop}, ${startedAt}, ${deletedAt})`),
        );
      });
      if (inProgress) {
        const [first] = Object.keys(exercises);
        db.run(sql`UPDATE workouts SET current_entry_id = ${first}, latest_entry_id = ${first}`);
      }
      return db;
    }

    function read(written: string) {
      const [, gone, kind, kg, reps] = /^(\()?(?:([WD]) )?([\d.]+)×(\d+)\)?$/.exec(written)!;
      return {
        kg: Number(kg),
        reps: Number(reps),
        warmUp: kind === 'W' ? 1 : 0,
        drop: kind === 'D' ? 1 : 0,
        deletedAt: gone ? startedAt + 60_000 : null,
      };
    }

    type Shown = { weight: number | null; reps: number; isWarmUp: boolean; isDrop: boolean };
    const written = (sets: Shown[]) =>
      sets.map(set => `${set.isWarmUp ? 'W ' : set.isDrop ? 'D ' : ''}${set.weight}×${set.reps}`);

    it.each<[string, string[], string[]]>([
      [
        'keeps the first of several, not the heaviest',
        ['W 40×10', 'W 55×5', 'W 67.5×3', '80×8', '80×7'],
        ['W 40×10', '80×8', '80×7'],
      ],
      [
        'moves one logged after the working Sets ahead of them',
        ['80×8', '80×7', 'W 40×10'],
        ['W 40×10', '80×8', '80×7'],
      ],
      [
        'keeps the first of those between the working Sets, a drop staying with its Set',
        ['100×5', 'D 80×6', 'W 40×10', '90×5', 'W 50×5'],
        ['W 40×10', '100×5', 'D 80×6', '90×5'],
      ],
      [
        'keeps one where there were only warm-ups, so no Workout is left empty',
        ['W 40×10', 'W 55×5'],
        ['W 40×10'],
      ],
      [
        "keeps the first that wasn't deleted already",
        ['(W 30×10)', 'W 40×10', 'W 50×5', '80×8'],
        ['W 40×10', '80×8'],
      ],
    ])('%s', async (_, logged, left) => {
      const db = phoneWith({ 'Bench Press': { logged } });

      migrateToLatest(db);

      const workout = await createTracker(db).getWorkout('workout');
      expect(written(workout!.entries[0].sets)).toEqual(left);
    });

    it('moves it ahead of one that shares its position, logged or planned', async () => {
      const db = phoneWith(
        {
          'Bench Press': { logged: ['80×8', 'W 40×10', '80×7'] },
          Squat: { planned: ['100×8', 'W 50×10', '100×7'] },
        },
        { inProgress: true },
      );
      db.run(sql`UPDATE sets SET position = 0 WHERE position = 1`);
      db.run(sql`UPDATE planned_sets SET position = 0 WHERE position = 1`);

      migrateToLatest(db);

      const [bench, squat] = (await createTracker(db).getWorkoutInProgress())!.entries;
      expect(written(bench.sets)).toEqual(['W 40×10', '80×8', '80×7']);
      expect(written(squat.plannedSets)).toEqual(['W 50×10', '100×8', '100×7']);
    });

    it('deletes the others as deleting a Set does, and changes no other row', () => {
      const db = phoneWith({
        'Bench Press': { logged: ['W 40×10', 'W 55×5', '80×8'] },
        Squat: { logged: ['(W 50×10)', 'W 60×10', '100×8', 'D 80×8', '(100×7)'] },
        Dip: { logged: ['80×8', '80×7'] },
        Lunge: { logged: ['W 20×10'] },
      });
      const rows = () => db.all<{ id: string }>(sql`SELECT * FROM sets ORDER BY id`);
      const earlier = rows();

      migrateToLatest(db);

      const changed = rows().filter((row, index) => {
        return JSON.stringify(row) !== JSON.stringify(earlier[index]);
      });
      expect(changed).toEqual([
        {
          ...earlier.find(({ id }) => id === 'Bench Press 1'),
          deleted_at: expect.any(Number),
          updated_at: expect.any(Number),
        },
      ]);
      expect(
        db.all(sql`SELECT id FROM sets WHERE deleted_at = updated_at AND updated_at > ${startedAt}`),
      ).toEqual([{ id: 'Bench Press 1' }]);
    });

    it("goes for each Exercise's own, so the max warm-up is the heaviest of those kept", async () => {
      const db = phoneWith({
        'Bench Press': { logged: ['W 40×10', 'W 67.5×3', '80×8'] },
        Squat: { logged: ['W 60×8', 'W 90×2', '120×6'] },
      });

      migrateToLatest(db);

      const tracker = createTracker(db);
      const { id } = await tracker.startWorkout({ repeatOf: 'workout' });
      const repeat = await tracker.getWorkout(id);
      expect(repeat?.entries.map(entry => written(entry.plannedSets))).toEqual([
        ['W 40×10', '80×8'],
        ['W 60×8', '120×6'],
      ]);
    });

    it('leaves one it moved to go back where it was logged, corrected to a working Set', async () => {
      const db = phoneWith({ 'Bench Press': { logged: ['100×5', 'W 90×5', 'D 80×6', '95×5'] } });

      migrateToLatest(db);

      const tracker = createTracker(db);
      const setsNow = async () => (await tracker.getWorkout('workout'))!.entries[0].sets;
      expect(written(await setsNow())).toEqual(['W 90×5', '100×5', 'D 80×6', '95×5']);
      const [moved] = await setsNow();
      await tracker.editSet(moved.id, { weight: 90, reps: 5, isWarmUp: false });
      expect(written(await setsNow())).toEqual(['100×5', 'D 80×6', '90×5', '95×5']);
    });

    it('puts a Workout in progress right too, with what it plans and a second warm-up started', async () => {
      const db = phoneWith(
        {
          // Two done, a third planned and another started.
          'Bench Press': { logged: ['W 40×10', 'W 55×5'], planned: ['(W 40×10)', 'W 60×3', '80×8'] },
          // Planned as an older app did, in the order it was done.
          Squat: { planned: ['100×8', 'W 50×10', 'W 70×5', '100×8'] },
          Dip: { logged: ['20×8'], planned: ['W 10×10', '20×8'] },
          Lunge: { planned: ['W 20×10', '40×8'] },
        },
        { inProgress: true },
      );
      db.run(sql`UPDATE workouts SET warm_up_under_way = 1`);

      migrateToLatest(db);

      const tracker = createTracker(db);
      const workout = await tracker.getWorkoutInProgress();
      expect(
        workout?.entries.map(entry => [written(entry.sets), written(entry.plannedSets)]),
      ).toEqual([
        [['W 40×10'], ['80×8']],
        [[], ['W 50×10', '100×8', '100×8']],
        [['20×8'], ['20×8']],
        [[], ['W 20×10', '40×8']],
      ]);
      const [bench] = workout!.entries;
      expect(bench).toMatchObject({ state: 'current', warmUpUnderWay: false });
      // The lifter carries on with the first working Set.
      await tracker.confirmPlannedSet(bench.plannedSets[0].id, { weight: 80, reps: 8 });
      const [logged] = (await tracker.getWorkoutInProgress())!.entries;
      expect(written(logged.sets)).toEqual(['W 40×10', '80×8']);
    });

    it('leaves a first warm-up the lifter has started under way', async () => {
      const db = phoneWith({ 'Bench Press': { planned: ['80×8'] } }, { inProgress: true });
      db.run(sql`UPDATE workouts SET warm_up_under_way = 1`);

      migrateToLatest(db);

      const tracker = createTracker(db);
      const [bench] = (await tracker.getWorkoutInProgress())!.entries;
      expect(bench.warmUpUnderWay).toBe(true);
      await tracker.logSet(bench.id, { weight: 40, reps: 10, isWarmUp: true }, 'kg');
    });
  });

  it('make the same built-in Categories on every phone', () => {
    const rowsOf = (db: ReturnType<typeof createTestDatabase>) =>
      db.all(sql`SELECT id, name, created_at, updated_at FROM categories ORDER BY id`);

    expect(rowsOf(createTestDatabase())).toEqual(rowsOf(createTestDatabase()));
    expect(rowsOf(createTestDatabase())).toHaveLength(12);
  });
});
