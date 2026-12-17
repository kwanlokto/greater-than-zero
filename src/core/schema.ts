import { relations, sql } from 'drizzle-orm';
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';

const nowMs = sql`(CAST(unixepoch('subsec') * 1000 AS INTEGER))`;

// Every table spreads these in. IDs and timestamps default inside SQLite, so rows
// inserted by hand-written SQL migrations get them too. Drizzle bumps updated_at
// on update; a hand-written SQL UPDATE must set it itself.
const rowColumns = {
  // Random (version 4) UUID.
  id: text('id')
    .primaryKey()
    .default(
      sql`(lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', 1 + (random() & 3), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))))`,
    ),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(nowMs),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(nowMs)
    .$onUpdate(() => new Date()),
  // Soft delete: set instead of removing the row.
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
};

// Indexes: a column that reads look rows up by gets one (a Set's Exercise
// entry, an entry's Workout, a Meal's date), since SQLite otherwise reads the
// whole table each time, and every read on show runs again after each change.
// read-plans.test.ts fails when one of those reads goes back to scanning.

export const weightUnits = ['lb', 'kg'] as const;
export type WeightUnit = (typeof weightUnits)[number];

// A single row, inserted by a migration.
export const settings = sqliteTable('settings', {
  ...rowColumns,
  displayUnit: text('display_unit', { enum: weightUnits }).notNull().default('kg'),
  // The rest after a Set, for Exercises without their own.
  defaultRestSeconds: integer('default_rest_seconds').notNull().default(120),
  // Whether a logged Set starts a rest: switched off, no rest runs, so
  // there's no countdown and no rest-end notification.
  restTimerOn: integer('rest_timer_on', { mode: 'boolean' }).notNull().default(true),
  // The Macro targets: how much to eat in a day, in calories and grams. Each
  // is empty until the lifter sets it.
  caloriesTarget: real('calories_target'),
  proteinTarget: real('protein_target'),
  carbsTarget: real('carbs_target'),
  fatTarget: real('fat_target'),
  // The built-in Split next up comes from, when it's one of those: switched
  // on as it is, never copied. At most one Split is active, this or one of
  // the lifter's (see splits.isActive), which the core enforces.
  activeBuiltInSplitId: text('active_built_in_split_id').references(() => builtInSplits.id),
});

// How an Exercise's Sets are recorded. Stored as plain text with no CHECK
// constraint, so a later type (e.g. timed, cardio) is a new value here plus new
// nullable Set columns, with no change to existing Sets.
export const trackingTypes = ['weighted', 'bodyweight'] as const;
export type TrackingType = (typeof trackingTypes)[number];

export const muscleGroups = [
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
  // The conditioning Exercises, which work the whole body.
  'full body',
] as const;
export type MuscleGroup = (typeof muscleGroups)[number];

// Built-in Exercises are inserted by migrations with fixed IDs, so they match
// across installs and Backup files. Later library migrations must UPDATE those
// rows, never delete and re-insert them, or the lifter's rest lengths are lost.
// An older Backup file goes through the same migrations as it's imported.
export const exercises = sqliteTable('exercises', {
  ...rowColumns,
  name: text('name').notNull(),
  trackingType: text('tracking_type', { enum: trackingTypes }).notNull(),
  muscleGroup: text('muscle_group', { enum: muscleGroups }).notNull(),
  // Defaults to built-in, so rows inserted by library migrations are protected.
  isCustom: integer('is_custom', { mode: 'boolean' }).notNull().default(false),
  // The lifter's own rest after a Set of this Exercise; empty uses Settings'.
  defaultRestSeconds: integer('default_rest_seconds'),
  // The rep range it's done in. Reaching its top on every working Set is the
  // sign to go heavier.
  minReps: integer('min_reps').notNull().default(8),
  maxReps: integer('max_reps').notNull().default(12),
  // The lifter's own reminder of how to do it, shown while it's being done.
  // Null for none. Migrations that update built-in Exercises leave it alone.
  note: text('note'),
});

// The Splits Notch comes with, switched on and off as they are. Only migrations write the three
// built-in tables, with fixed IDs and timestamps, so they're the same on every
// install and in every Backup file. A later change updates their rows in
// place, never deletes and re-inserts them, so each ID always means the same
// Split or Category. They never grow, so they need no indexes.
export const builtInSplits = sqliteTable('built_in_splits', {
  ...rowColumns,
  name: text('name').notNull(),
  // Its place in the list "New split" shows.
  position: integer('position').notNull(),
});

// One Category of the built-in Splits, by name and the muscle groups it trains
// (see builtInCategoryMuscleGroups): it brings no Exercises. A name is one
// built-in Category, in whichever Splits it's in.
export const builtInCategories = sqliteTable('built_in_categories', {
  ...rowColumns,
  name: text('name').notNull(),
});

// A muscle group a built-in Category trains, which a Category made from it
// starts with (see categoryMuscleGroups).
export const builtInCategoryMuscleGroups = sqliteTable('built_in_category_muscle_groups', {
  ...rowColumns,
  builtInCategoryId: text('built_in_category_id')
    .notNull()
    .references(() => builtInCategories.id),
  muscleGroup: text('muscle_group', { enum: muscleGroups }).notNull(),
});

// A built-in Category in a built-in Split, at its place in the cycle.
export const builtInSplitEntries = sqliteTable('built_in_split_entries', {
  ...rowColumns,
  builtInSplitId: text('built_in_split_id')
    .notNull()
    .references(() => builtInSplits.id),
  builtInCategoryId: text('built_in_category_id')
    .notNull()
    .references(() => builtInCategories.id),
  position: integer('position').notNull(),
});

// A kind of Workout the lifter names, such as Push. Workouts belong to one or
// none, and Splits put them in order. Names are unique among those not
// deleted, which the core enforces.
export const categories = sqliteTable('categories', {
  ...rowColumns,
  name: text('name').notNull(),
  // When the lifter last set the Exercises its next Workout starts with (see
  // categoryExercises). Empty until they do.
  exercisesEditedAt: integer('exercises_edited_at', { mode: 'timestamp_ms' }),
});

// A muscle group a Category trains, one row each: Choose exercise starts
// narrowed to them. A Category has at least one, which the core enforces.
export const categoryMuscleGroups = sqliteTable(
  'category_muscle_groups',
  {
    ...rowColumns,
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id),
    muscleGroup: text('muscle_group', { enum: muscleGroups }).notNull(),
  },
  table => [index('category_muscle_groups_category_id').on(table.categoryId)],
);

// The Exercises the lifter set for a Category's next Workout to start with,
// in order, each once. They're its starting Exercises until a Workout in it
// that comes after categories.exercisesEditedAt is finished.
export const categoryExercises = sqliteTable(
  'category_exercises',
  {
    ...rowColumns,
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id),
    position: integer('position').notNull(),
    // The Superset it's in, done in turn with the others that share it, which
    // stand together in the order. Empty when it's done on its own.
    supersetId: text('superset_id'),
    // The Interval block it's in, with its weight and target reps there, as
    // for a Workout's Exercise entry. Empty for an Exercise done with Sets.
    intervalBlockId: text('interval_block_id').references(() => intervalBlocks.id),
    blockWeight: real('block_weight'),
    blockWeightUnit: text('block_weight_unit', { enum: weightUnits }),
    targetReps: integer('target_reps'),
  },
  table => [index('category_exercises_category_id').on(table.categoryId)],
);

// Categories done in turn, e.g. Push → Pull → Legs, deciding which is next up
// whatever the weekday. Names are unique among those not deleted, whatever
// their capitals, which the core enforces.
export const splits = sqliteTable('splits', {
  ...rowColumns,
  name: text('name').notNull(),
  // The one next up comes from. At most one Split is active.
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(false),
});

// A Category in a Split, at its place in the order.
export const splitEntries = sqliteTable('split_entries', {
  ...rowColumns,
  splitId: text('split_id')
    .notNull()
    .references(() => splits.id),
  categoryId: text('category_id')
    .notNull()
    .references(() => categories.id),
  position: integer('position').notNull(),
});

export const workouts = sqliteTable(
  'workouts',
  {
    ...rowColumns,
    // The phone's local calendar date the Workout counts toward, as YYYY-MM-DD:
    // the date it started on, or the earlier one it was backfilled onto. All
    // grouping by day uses it.
    localDate: text('local_date').notNull(),
    startedAt: integer('started_at', { mode: 'timestamp_ms' }).notNull(),
    // Added afterwards onto an earlier date, so its times are only when it was
    // entered. Stored rather than worked out from the dates, which would change
    // with the phone's time zone.
    isBackfilled: integer('is_backfilled', { mode: 'boolean' }).notNull().default(false),
    // Empty while the Workout is in progress.
    finishedAt: integer('finished_at', { mode: 'timestamp_ms' }),
    // When the current rest ends. Set by logging a Set; the timer counts down to it.
    restEndsAt: integer('rest_ends_at', { mode: 'timestamp_ms' }),
    // The Category it's in, if the lifter gave it one: its own, or the one of the
    // Workout it repeats.
    categoryId: text('category_id').references(() => categories.id),
    // While it's in progress, the Exercise entry on screen: the only one a Set
    // can be logged for. Empty with none, and once it's finished.
    currentEntryId: text('current_entry_id').references((): AnySQLiteColumn => exerciseEntries.id),
    // While it's in progress, the latest Exercise entry: the furthest the
    // lifter has reached, up to which they move freely. Empty once they've
    // reached the end, past the last Exercise, and in an empty Workout.
    latestEntryId: text('latest_entry_id').references((): AnySQLiteColumn => exerciseEntries.id),
    // While a drop set is under way, the Set it drops from: the current
    // Exercise's last Set when Drop set was pressed. Empty with none. It's
    // under way only while that Set is still its Exercise's last, and that
    // Exercise current (see currentExercise.isDropUnderWay).
    dropFromSetId: text('drop_from_set_id').references((): AnySQLiteColumn => sets.id),
  },
  table => [
    index('workouts_local_date').on(table.localDate),
    index('workouts_category_id').on(table.categoryId),
  ],
);

// The formats an Interval block runs in.
export const intervalFormats = ['hiit', 'tabata', 'emom', 'amrap'] as const;
export type IntervalFormat = (typeof intervalFormats)[number];

// An Interval block: Exercises done against a clock, in one of its formats,
// with its numbers and, in a Workout, its clock and AMRAP's result (see
// interval-clock.ts). Its Exercises are a Workout's Exercise entries, or a
// Category's Starting Exercises, that point at it, standing together in the
// order. A block a Category starts with is never started: starting the
// Category copies it into the Workout.
export const intervalBlocks = sqliteTable('interval_blocks', {
  ...rowColumns,
  format: text('format', { enum: intervalFormats }).notNull(),
  // The numbers each format uses, empty for those it doesn't. HIIT and
  // Tabata: work and rest, in seconds.
  workSeconds: integer('work_seconds'),
  restSeconds: integer('rest_seconds'),
  // HIIT's rounds, or the intervals of each Tabata.
  rounds: integer('rounds'),
  // How many Tabatas run, one after another.
  tabatas: integer('tabatas'),
  // HIIT's rest between rounds, or Tabata's between Tabatas: 0 for none.
  restBetweenSeconds: integer('rest_between_seconds'),
  // EMOM's and AMRAP's length, and how often EMOM starts a period.
  lengthSeconds: integer('length_seconds'),
  periodSeconds: integer('period_seconds'),
  // Its clock: when it was started, and paused, each empty while it isn't;
  // the time paused before, and skipped, in all and of work, with the work
  // intervals skipped; and when it was ended early, empty unless it was.
  startedAt: integer('started_at', { mode: 'timestamp_ms' }),
  pausedAt: integer('paused_at', { mode: 'timestamp_ms' }),
  pausedMs: integer('paused_ms').notNull().default(0),
  skippedMs: integer('skipped_ms').notNull().default(0),
  skippedWorkMs: integer('skipped_work_ms').notNull().default(0),
  skippedIntervals: integer('skipped_intervals').notNull().default(0),
  endedAt: integer('ended_at', { mode: 'timestamp_ms' }),
  // AMRAP: the rounds done, and the reps of the round time cut short, empty
  // until the lifter types them.
  roundsDone: integer('rounds_done').notNull().default(0),
  extraReps: integer('extra_reps'),
});

// An EMOM period whose reps the lifter changed from its Exercise's target,
// by its place in the block from 0. A period with none counts at the target.
export const intervalBlockPeriods = sqliteTable(
  'interval_block_periods',
  {
    ...rowColumns,
    intervalBlockId: text('interval_block_id')
      .notNull()
      .references(() => intervalBlocks.id),
    period: integer('period').notNull(),
    reps: integer('reps').notNull(),
  },
  table => [index('interval_block_periods_interval_block_id').on(table.intervalBlockId)],
);

// An Exercise within a Workout.
export const exerciseEntries = sqliteTable(
  'exercise_entries',
  {
    ...rowColumns,
    workoutId: text('workout_id')
      .notNull()
      .references(() => workouts.id),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id),
    // Its place in the Workout's order, which a repeat follows. Doing an
    // Exercise out of order moves it, so it's the order they were done in.
    position: integer('position').notNull(),
    // Once marked when an Exercise was ended with no Set logged. Nothing
    // writes or reads it since there's no skipping one (#78); it stays, as
    // dropping it would rebuild the table.
    isSkipped: integer('is_skipped', { mode: 'boolean' }).notNull().default(false),
    // The Superset it's in: the entries that share it are done in turn, one
    // Set of each a round, and stand together in the Workout's order. A fresh
    // ID with no table of its own; empty for an Exercise done on its own.
    supersetId: text('superset_id'),
    // The Interval block it's done in, with the others that share it, which
    // stand together in the Workout's order. It takes no Sets: what's done
    // is the block's. Empty for an Exercise done with Sets.
    intervalBlockId: text('interval_block_id').references(() => intervalBlocks.id),
    // In a block: its one weight, as entered, in its unit, empty for none;
    // the reps it aims at each period or round, for EMOM and AMRAP; and the
    // reps the lifter typed afterwards for HIIT or Tabata, empty for none.
    blockWeight: real('block_weight'),
    blockWeightUnit: text('block_weight_unit', { enum: weightUnits }),
    targetReps: integer('target_reps'),
    blockReps: integer('block_reps'),
  },
  table => [
    index('exercise_entries_workout_id').on(table.workoutId),
    index('exercise_entries_exercise_id').on(table.exerciseId),
    index('exercise_entries_interval_block_id').on(table.intervalBlockId),
  ],
);

export const sets = sqliteTable(
  'sets',
  {
    ...rowColumns,
    exerciseEntryId: text('exercise_entry_id')
      .notNull()
      .references(() => exerciseEntries.id),
    position: integer('position').notNull(),
    // Exactly as entered, in the unit it was entered in; never converted.
    // Empty for a bodyweight Set with no added weight.
    weight: real('weight'),
    weightUnit: text('weight_unit', { enum: weightUnits }).notNull(),
    reps: integer('reps').notNull(),
    // Warm-ups are left out of charts, the go-heavier hint and "last time".
    isWarmUp: integer('is_warm_up', { mode: 'boolean' }).notNull().default(false),
    // A drop set: logged straight after the Set it drops from, the nearest
    // one before it that isn't a drop, lighter and with no rest between.
    isDrop: integer('is_drop', { mode: 'boolean' }).notNull().default(false),
    loggedAt: integer('logged_at', { mode: 'timestamp_ms' }).notNull(),
    // The planned Set it was logged from, when the lifter confirmed one. Empty
    // for a Set logged any other way.
    plannedSetId: text('planned_set_id').references(() => plannedSets.id),
  },
  table => [
    index('sets_exercise_entry_id').on(table.exerciseEntryId),
    // So SQLite checks the reference without reading every Set, as when a
    // Backup file's Sets go in before its planned Sets.
    index('sets_planned_set_id').on(table.plannedSetId),
  ],
);

// A Set a Workout plans to do, pre-filled from what was logged in the finished
// Workout it repeats. Confirming one logs a Set and deletes it; finishing the
// Workout deletes the rest, so only logged Sets are ever recorded.
export const plannedSets = sqliteTable(
  'planned_sets',
  {
    ...rowColumns,
    exerciseEntryId: text('exercise_entry_id')
      .notNull()
      .references(() => exerciseEntries.id),
    position: integer('position').notNull(),
    // In the unit of the Set it repeats. Empty for plain bodyweight.
    weight: real('weight'),
    weightUnit: text('weight_unit', { enum: weightUnits }).notNull(),
    reps: integer('reps').notNull(),
    // A repeated warm-up is planned as one.
    isWarmUp: integer('is_warm_up', { mode: 'boolean' }).notNull().default(false),
    // A repeated drop set is planned as one, after the planned Set it drops
    // from.
    isDrop: integer('is_drop', { mode: 'boolean' }).notNull().default(false),
  },
  table => [index('planned_sets_exercise_entry_id').on(table.exerciseEntryId)],
);

// A food the lifter keeps to add to Meals again, with the macros of a Serving
// of it.
export const savedFoods = sqliteTable('saved_foods', {
  ...rowColumns,
  name: text('name').notNull(),
  // The Serving its macros are for, e.g. 100 g or 1 scoop.
  servingAmount: real('serving_amount').notNull(),
  servingUnit: text('serving_unit').notNull(),
  // As typed, e.g. from a nutrition label. Empty to work them out from the
  // macros whenever they're read, as for a Food item.
  calories: real('calories'),
  // In grams.
  protein: real('protein').notNull(),
  carbs: real('carbs').notNull(),
  fat: real('fat').notNull(),
});

// Something eaten at one time, made of Food items.
export const meals = sqliteTable(
  'meals',
  {
    ...rowColumns,
    // The phone's local calendar date it was added on, as YYYY-MM-DD. All
    // grouping by day uses it.
    localDate: text('local_date').notNull(),
    eatenAt: integer('eaten_at', { mode: 'timestamp_ms' }).notNull(),
    name: text('name').notNull(),
  },
  table => [index('meals_local_date').on(table.localDate)],
);

// A food in a Meal, keeping its own name, amount and macros.
export const foodItems = sqliteTable(
  'food_items',
  {
    ...rowColumns,
    mealId: text('meal_id')
      .notNull()
      .references(() => meals.id),
    position: integer('position').notNull(),
    name: text('name').notNull(),
    // How much, in `unit` (e.g. 150 g, 1 scoop).
    quantity: real('quantity').notNull(),
    unit: text('unit').notNull(),
    // As typed, e.g. from a nutrition label. Empty to work them out from the
    // macros whenever they're read, so they follow any change to them.
    calories: real('calories'),
    // In grams.
    protein: real('protein').notNull(),
    carbs: real('carbs').notNull(),
    fat: real('fat').notNull(),
    // The Saved food it was added from, if any. Only a record of where it came
    // from: its copies of the name and macros stay as they were logged.
    savedFoodId: text('saved_food_id').references(() => savedFoods.id),
  },
  table => [
    index('food_items_meal_id').on(table.mealId),
    index('food_items_saved_food_id').on(table.savedFoodId),
  ],
);

// The lifter's body weight on a day.
export const weighIns = sqliteTable(
  'weigh_ins',
  {
    ...rowColumns,
    // The phone's local calendar date it's for, as YYYY-MM-DD. There's one
    // per date: entering another the same day replaces it.
    localDate: text('local_date').notNull(),
    // When it was entered, or last replaced.
    weighedAt: integer('weighed_at', { mode: 'timestamp_ms' }).notNull(),
    // Exactly as entered, in the unit it was entered in.
    weight: real('weight').notNull(),
    weightUnit: text('weight_unit', { enum: weightUnits }).notNull(),
  },
  table => [uniqueIndex('weigh_ins_local_date').on(table.localDate)],
);

export const builtInSplitsRelations = relations(builtInSplits, ({ many }) => ({
  entries: many(builtInSplitEntries),
}));

export const builtInCategoriesRelations = relations(builtInCategories, ({ many }) => ({
  muscleGroups: many(builtInCategoryMuscleGroups),
}));

export const builtInCategoryMuscleGroupsRelations = relations(
  builtInCategoryMuscleGroups,
  ({ one }) => ({
    builtInCategory: one(builtInCategories, {
      fields: [builtInCategoryMuscleGroups.builtInCategoryId],
      references: [builtInCategories.id],
    }),
  }),
);

export const builtInSplitEntriesRelations = relations(builtInSplitEntries, ({ one }) => ({
  builtInSplit: one(builtInSplits, {
    fields: [builtInSplitEntries.builtInSplitId],
    references: [builtInSplits.id],
  }),
  builtInCategory: one(builtInCategories, {
    fields: [builtInSplitEntries.builtInCategoryId],
    references: [builtInCategories.id],
  }),
}));

export const splitsRelations = relations(splits, ({ many }) => ({
  entries: many(splitEntries),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  muscleGroups: many(categoryMuscleGroups),
}));

export const categoryMuscleGroupsRelations = relations(categoryMuscleGroups, ({ one }) => ({
  category: one(categories, {
    fields: [categoryMuscleGroups.categoryId],
    references: [categories.id],
  }),
}));

export const splitEntriesRelations = relations(splitEntries, ({ one }) => ({
  split: one(splits, { fields: [splitEntries.splitId], references: [splits.id] }),
  category: one(categories, { fields: [splitEntries.categoryId], references: [categories.id] }),
}));

export const workoutsRelations = relations(workouts, ({ one, many }) => ({
  category: one(categories, { fields: [workouts.categoryId], references: [categories.id] }),
  entries: many(exerciseEntries),
}));

export const intervalBlocksRelations = relations(intervalBlocks, ({ many }) => ({
  periods: many(intervalBlockPeriods),
}));

export const intervalBlockPeriodsRelations = relations(intervalBlockPeriods, ({ one }) => ({
  intervalBlock: one(intervalBlocks, {
    fields: [intervalBlockPeriods.intervalBlockId],
    references: [intervalBlocks.id],
  }),
}));

export const exerciseEntriesRelations = relations(exerciseEntries, ({ one, many }) => ({
  workout: one(workouts, { fields: [exerciseEntries.workoutId], references: [workouts.id] }),
  exercise: one(exercises, { fields: [exerciseEntries.exerciseId], references: [exercises.id] }),
  intervalBlock: one(intervalBlocks, {
    fields: [exerciseEntries.intervalBlockId],
    references: [intervalBlocks.id],
  }),
  sets: many(sets),
  plannedSets: many(plannedSets),
}));

export const plannedSetsRelations = relations(plannedSets, ({ one }) => ({
  exerciseEntry: one(exerciseEntries, {
    fields: [plannedSets.exerciseEntryId],
    references: [exerciseEntries.id],
  }),
}));

export const mealsRelations = relations(meals, ({ many }) => ({
  items: many(foodItems),
}));

export const foodItemsRelations = relations(foodItems, ({ one }) => ({
  meal: one(meals, { fields: [foodItems.mealId], references: [meals.id] }),
}));

export const setsRelations = relations(sets, ({ one }) => ({
  exerciseEntry: one(exerciseEntries, {
    fields: [sets.exerciseEntryId],
    references: [exerciseEntries.id],
  }),
}));
