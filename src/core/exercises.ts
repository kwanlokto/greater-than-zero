// The Exercise library: the built-in Exercises and the lifter's own.

import { and, eq, inArray, sql } from 'drizzle-orm';

import { notDeleted } from './records';
import { exercises, type MuscleGroup, type TrackingType } from './schema';
import type { TrackerDatabase } from './tracker';

export type NewExercise = {
  name: string;
  trackingType: TrackingType;
  muscleGroup: MuscleGroup;
};

// The reps an Exercise is done for, e.g. 8–12.
export type RepRange = {
  minReps: number;
  maxReps: number;
};

export type Exercise = NewExercise &
  RepRange & {
    id: string;
    isCustom: boolean;
    // The lifter's own rest after a Set of it, in seconds; null uses the default.
    defaultRestSeconds: number | null;
    // The lifter's own reminder of how to do it, the same in every Workout;
    // null for none.
    note: string | null;
  };

// Why a rep range can't be saved, or undefined when it can.
// setExerciseRepRange enforces it; screens use it to decide when to save.
export function problemWithRepRange({ minReps, maxReps }: RepRange): string | undefined {
  if (!Number.isInteger(minReps) || !Number.isInteger(maxReps) || minReps < 1) {
    return 'A rep range needs whole numbers of reps, at least 1';
  }
  if (minReps > maxReps) return "A rep range's minimum can't be more than its maximum";
  return undefined;
}

// The longest an Exercise note can be, in characters: a reminder, not a page.
export const exerciseNoteLimit = 500;

// The tracking type is fixed once an Exercise is created.
export type ExerciseChanges = Omit<NewExercise, 'trackingType'>;

export type ExerciseSearch = {
  // Text typed by the lifter: every word must appear somewhere in the name,
  // ignoring case and hyphens.
  query?: string;
  // Only Exercises of these muscle groups, any of them. Every group without.
  muscleGroups?: readonly MuscleGroup[];
};

export const exerciseColumns = {
  id: exercises.id,
  name: exercises.name,
  trackingType: exercises.trackingType,
  muscleGroup: exercises.muscleGroup,
  isCustom: exercises.isCustom,
  defaultRestSeconds: exercises.defaultRestSeconds,
  minReps: exercises.minReps,
  maxReps: exercises.maxReps,
  note: exercises.note,
};

// The same, for relational queries.
export const exerciseQueryColumns = {
  id: true,
  name: true,
  trackingType: true,
  muscleGroup: true,
  isCustom: true,
  defaultRestSeconds: true,
  minReps: true,
  maxReps: true,
  note: true,
} as const;

function requireExerciseName(typed: string): string {
  const name = typed.trim();
  if (!name) throw new Error('An Exercise needs a name');
  return name;
}

export function createExercises({ db, now }: { db: TrackerDatabase; now: () => Date }) {
  // Built-in Exercises are shared across installs and Backup files, and hidden
  // ones keep the name history shows, so only custom Exercises still in the
  // library may change.
  async function changeCustomExercise(id: string, values: Partial<typeof exercises.$inferInsert>) {
    const changed = await db
      .update(exercises)
      .set(values)
      .where(and(eq(exercises.id, id), eq(exercises.isCustom, true), notDeleted(exercises)))
      .returning({ id: exercises.id });
    if (changed.length === 0) {
      throw new Error('Only custom Exercises in the library can be changed');
    }
  }

  const commands = {
    async searchExercises({ query = '', muscleGroups }: ExerciseSearch): Promise<Exercise[]> {
      const words = query.toLowerCase().replace(/-/g, '').split(/\s+/).filter(Boolean);
      const searchableName = sql`replace(lower(${exercises.name}), '-', '')`;
      return db
        .select(exerciseColumns)
        .from(exercises)
        .where(
          and(
            notDeleted(exercises),
            ...words.map(word => sql`instr(${searchableName}, ${word}) > 0`),
            muscleGroups && inArray(exercises.muscleGroup, [...muscleGroups]),
          ),
        )
        .orderBy(sql`${exercises.name} COLLATE NOCASE`);
    },

    async createExercise(exercise: NewExercise): Promise<Exercise> {
      const [created] = await db
        .insert(exercises)
        .values({ ...exercise, name: requireExerciseName(exercise.name), isCustom: true })
        .returning(exerciseColumns);
      return created;
    },

    async editExercise(id: string, changes: ExerciseChanges): Promise<void> {
      await changeCustomExercise(id, {
        name: requireExerciseName(changes.name),
        muscleGroup: changes.muscleGroup,
      });
    },

    // Hidden Exercises leave the library but keep their rows for history.
    async hideExercise(id: string): Promise<void> {
      await changeCustomExercise(id, { deletedAt: now() });
    },

    // Any Exercise in the library, built-in ones included: a rest length is the
    // lifter's preference, not part of the Exercise. Null goes back to the default.
    async setExerciseDefaultRest(exerciseId: string, seconds: number | null): Promise<void> {
      if (seconds !== null && (!Number.isInteger(seconds) || seconds < 1)) {
        throw new Error('A rest length is a whole number of seconds, at least 1');
      }
      const changed = await db
        .update(exercises)
        .set({ defaultRestSeconds: seconds })
        .where(and(eq(exercises.id, exerciseId), notDeleted(exercises)))
        .returning({ id: exercises.id });
      if (changed.length === 0) throw new Error('No such Exercise in the library');
    },

    // Any Exercise in the library, built-in ones included: like its rest, the
    // range an Exercise is done in is the lifter's own.
    async setExerciseRepRange(exerciseId: string, repRange: RepRange): Promise<void> {
      const problem = problemWithRepRange(repRange);
      if (problem) throw new Error(problem);
      const changed = await db
        .update(exercises)
        .set({ minReps: repRange.minReps, maxReps: repRange.maxReps })
        .where(and(eq(exercises.id, exerciseId), notDeleted(exercises)))
        .returning({ id: exercises.id });
      if (changed.length === 0) throw new Error('No such Exercise in the library');
    },

    // Any Exercise in the library, built-in ones included: a note is the
    // lifter's own. Spaces at either end are dropped, and an empty note is
    // none.
    async setExerciseNote(exerciseId: string, note: string): Promise<void> {
      const trimmed = note.trim();
      if (trimmed.length > exerciseNoteLimit) {
        throw new Error(`A note can be at most ${exerciseNoteLimit} characters`);
      }
      const changed = await db
        .update(exercises)
        .set({ note: trimmed || null })
        .where(and(eq(exercises.id, exerciseId), notDeleted(exercises)))
        .returning({ id: exercises.id });
      if (changed.length === 0) throw new Error('No such Exercise in the library');
    },

    async getExercise(id: string): Promise<Exercise | undefined> {
      const [exercise] = await db
        .select(exerciseColumns)
        .from(exercises)
        .where(eq(exercises.id, id));
      return exercise;
    },
  };

  return { commands };
}
