// The tracker core: every command and query the app has, behind one
// interface, createTracker. Each area lives in its own module; this one puts
// them together and says what callers can use.

import { and, eq } from 'drizzle-orm';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

import { createBackup, type OpenScratchDatabase } from './backup';
import { createBodyWeight, type WeighIn } from './body-weight';
import { createBuiltInSplits } from './built-in-splits';
import { createCategories } from './categories';
import { createExercises } from './exercises';
import { createFood, type Meal } from './food';
import { createIntervalBlocks } from './interval-blocks';
import { createProgress } from './progress';
import { createSplits } from './splits';
import * as schema from './schema';
import { workouts } from './schema';
import { createSessionHistory, finished } from './session-history';
import { createSettings } from './settings';
import { createStartingExercises } from './starting-exercises';
import { createWorkoutReads } from './workout-reads';
import { createWorkouts, type Workout } from './workouts';

export { schema };
export type {
  BackupFile,
  BackupSummary,
  OpenScratchDatabase,
  ScratchDatabase,
} from './backup';
export {
  problemWithWeighIn,
  type BodyWeightPoint,
  type BodyWeightTrend,
  type WeighIn,
} from './body-weight';
export {
  type BuiltInCategory,
  type BuiltInSplit,
  type BuiltInSplitToPick,
} from './built-in-splits';
export {
  canChangeCategory,
  inLibraryOrder,
  type Category,
  type CategoryChoice,
  type ChoosingFor,
  type NewCategory,
} from './categories';
export { groupsOf, isDone, pageHolding, type ExerciseState } from './current-exercise';
export {
  blockLimits,
  problemWithBlock,
  problemWithSettings,
  resultOf,
  type BlockExercise,
  type BlockPart,
  type BlockResult,
  type BlockSetup,
  type InBlock,
  type IntervalBlock,
  type LastBlockResult,
} from './interval-blocks';
export {
  blockEndsAt,
  clockNotStarted,
  getReadyMs,
  readClock,
  takesTargets,
  type BlockClock,
  type BlockSettings,
  type ClockReading,
  type Count,
  type Phase,
} from './interval-clock';
export {
  exerciseNoteLimit,
  problemWithRepRange,
  type Exercise,
  type ExerciseChanges,
  type ExerciseSearch,
  type NewExercise,
  type RepRange,
} from './exercises';
export {
  caloriesFromMacros,
  portionOf,
  problemWithFoodItem,
  problemWithMacroTargets,
  problemWithPortion,
  problemWithSavedFood,
  type DailyTotals,
  type FoodItem,
  type FoodItemValues,
  type FoodValues,
  type Macro,
  type MacroProgress,
  type MacroTargets,
  type Macros,
  type Meal,
  type SavedFood,
  type SavedFoodValues,
  type TimeOfDay,
} from './food';
export {
  addDays,
  addMonths,
  calendarWeeks,
  dateOn,
  dayNumberOf,
  firstDayOf,
  isLocalDate,
  localDateOf,
  monthOf,
  partsOf,
  relativeToToday,
} from './local-dates';
export {
  progressMeasuresFor,
  type ProgressMeasure,
  type ProgressPoint,
  type ProgressSeries,
} from './progress';
export {
  canAddToSplit,
  type NextUp,
  type Split,
  type SplitChanges,
  type SplitEntry,
} from './splits';
export {
  type CategoryExercises,
  type StartingExercise,
  type StartsWith,
} from './starting-exercises';
export {
  intervalFormats,
  muscleGroups,
  trackingTypes,
  weightUnits,
  type IntervalFormat,
  type MuscleGroup,
  type TrackingType,
  type WeightUnit,
} from './schema';
export { type BestAndLast, type UsualLength } from './session-history';
export { problemOpeningData } from './schema-version';
export { describeLoad, describeSet, formatWeight, type Weight } from './weights';
export {
  canAddWarmUp,
  canAddWorkoutOn,
  canFinishWorkout,
  canWarmUp,
  problemWithSet,
  problemWithWarmUpMark,
  restSecondsLeft,
  type EntryToLog,
  type ExerciseEntry,
  type LastTime,
  type NewWorkout,
  type PlannedBlock,
  type PlannedSet,
  type SetValues,
  type Workout,
  type WorkoutSet,
  type WorkoutToLog,
} from './workouts';

// Drizzle over expo-sqlite in the app, over better-sqlite3 in tests.
export type TrackerDatabase = BaseSQLiteDatabase<'sync', unknown, typeof schema>;

export type Tracker = ReturnType<typeof createTracker>;

// What was recorded on one of the phone's local calendar dates.
export type Day = {
  // As YYYY-MM-DD.
  localDate: string;
  // Its finished Workouts, in the order Workouts go in.
  workouts: Workout[];
  // Its Meals, in the order eaten.
  meals: Meal[];
  // Null when none was entered that day.
  weighIn: WeighIn | null;
};

export type TrackerOptions = {
  // The clock; tests pass their own.
  now?: () => Date;
  // Where a Backup file is brought up to date before it's imported: the app
  // opens these in memory, and tests that import pass their own. Without it,
  // importing refuses.
  openScratchDatabase?: OpenScratchDatabase;
};

export function createTracker(
  db: TrackerDatabase,
  { now = () => new Date(), openScratchDatabase }: TrackerOptions = {},
) {
  const settings = createSettings(db);
  const { getDisplayUnit } = settings;
  // Each area is made after the ones it reads from.
  const history = createSessionHistory(db, { getDisplayUnit });
  const reads = createWorkoutReads(db, { getDisplayUnit });
  const categoryArea = createCategories({ db, now });
  const startingExerciseArea = createStartingExercises({
    db,
    history,
    categories: categoryArea,
  });
  const builtInSplitArea = createBuiltInSplits({ db, categories: categoryArea });
  const splitArea = createSplits({
    db,
    now,
    history,
    categories: categoryArea,
    builtInSplits: builtInSplitArea,
  });
  const workoutArea = createWorkouts({
    db,
    now,
    history,
    getFallbackRestSeconds: settings.getFallbackRestSeconds,
    getRestTimerOn: settings.getRestTimerOn,
    categories: categoryArea,
    reads,
  });
  const intervalBlockArea = createIntervalBlocks({
    db,
    now,
    workoutEntries: workoutArea.workoutEntries,
  });
  const foodArea = createFood({ db, now, getMacroTargets: settings.getMacroTargets });
  const bodyWeightArea = createBodyWeight({ db, now, getDisplayUnit });
  const { findWorkouts } = reads;
  const { mealsOn } = foodArea;
  const { getWeighIn } = bodyWeightArea;

  return {
    ...settings.commands,
    ...createExercises({ db, now }).commands,
    ...workoutArea.commands,
    ...intervalBlockArea.commands,
    ...categoryArea.commands,
    ...startingExerciseArea.commands,
    ...splitArea.commands,
    ...builtInSplitArea.commands,

    // A day as History shows it, from three areas at once.
    async getDay(localDate: string): Promise<Day> {
      return {
        localDate,
        workouts: await findWorkouts(and(eq(workouts.localDate, localDate), finished())),
        meals: await mealsOn(localDate),
        weighIn: await getWeighIn(localDate),
      };
    },

    ...createBackup({ db, now, openScratchDatabase }).commands,
    ...foodArea.commands,
    ...createProgress({ db, history, getDisplayUnit }).commands,
    ...bodyWeightArea.commands,
  };
}
