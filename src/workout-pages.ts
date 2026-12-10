import type { EntryToLog, WorkoutToLog } from '@/core/tracker';
import { nextSetOf } from '@/next-set';
import { doneLabel } from '@/workout-labels';

// The Workout screen (S09) as pages the lifter swipes between: each Exercise
// reached, in the Workout's order, up to the latest, then the end once it's
// reached. Worked out here from the Workout as read, so the screen only
// draws it.

// One page: an Exercise, or the end, past the last. Each has a key that
// stays its own while the Workout changes around it.
export type WorkoutPage =
  | { kind: 'exercise'; key: string; entry: EntryToLog; done: DoneButton | null }
  | { kind: 'end'; key: 'end' };

// Done, under the latest Exercise: what it says, naming the Exercise it goes
// to; whether it can be pressed, once a Set is logged; and whether it's
// filled, once another Set would be a Set more and moving on is the thing to
// do.
export type DoneButton = { label: string; enabled: boolean; filled: boolean };

// Where each Exercise stands on the stepper: done once it has Sets, here when
// it's on screen, to do otherwise.
export type Step = 'done' | 'here' | 'to do';

export type WorkoutPages = {
  // The pages the lifter can reach, in order: a swipe goes from one to the
  // next. Forward goes only as far as the latest Exercise, or the end once
  // it's reached.
  pages: WorkoutPage[];
  // The page the Workout is on; -1 in an empty Workout, which has none.
  shown: number;
  // Switch exercise, on the latest Exercise only while it's on screen.
  showsSwitch: boolean;
  // One step for each of the Workout's Exercises, in its order, and the line
  // under them: "Exercise 3 of 6", or "All 6 exercises" at the end. Like
  // Switch exercise, they follow the page a swipe brings in.
  steps: Step[];
  stepLine: string;
};

// `swipedTo` is the key of the page a swipe has turned to, while the Workout
// is still moving there: the stepper follows the swipe at once, rather than
// a moment later, once the Workout has moved and been read again.
export function workoutPages(workout: WorkoutToLog, swipedTo?: string): WorkoutPages {
  const { entries, currentEntryId, latestEntryId, endReached } = workout;
  const latest = entries.findIndex(entry => entry.id === latestEntryId);
  const reached = endReached ? entries : entries.slice(0, latest + 1);
  const next = entries.find(entry => entry.id === workout.nextEntryId);
  const pages: WorkoutPage[] = [
    ...reached.map((entry): WorkoutPage => {
      // Drawn as the current Exercise, which a page on screen is, so one a
      // swipe brings in looks as it will once it's there.
      const drawn: EntryToLog = { ...entry, state: 'current' };
      return {
        kind: 'exercise',
        key: entry.id,
        entry: drawn,
        done:
          entry.id === latestEntryId
            ? {
                label: doneLabel(next),
                enabled: entry.sets.length > 0,
                filled: nextSetOf(drawn)?.isSetMore ?? false,
              }
            : null,
      };
    }),
    ...(endReached ? [{ kind: 'end' as const, key: 'end' as const }] : []),
  ];
  const current = entries.findIndex(entry => entry.id === currentEntryId);
  const shown = current !== -1 ? current : pages.length - 1;
  // The Exercise on screen, as the stepper has it; -1 at the end.
  const onScreen = pages.some(page => page.key === swipedTo)
    ? entries.findIndex(entry => entry.id === swipedTo)
    : current;
  const count = entries.length;

  return {
    pages,
    shown,
    showsSwitch: onScreen !== -1 && onScreen === latest,
    steps: entries.map((entry, index) =>
      index === onScreen ? 'here' : entry.sets.length > 0 ? 'done' : 'to do',
    ),
    stepLine:
      onScreen !== -1
        ? `Exercise ${onScreen + 1} of ${count}`
        : count === 1
          ? '1 exercise'
          : `All ${count} exercises`,
  };
}

// What the screen keeps of the latest Exercise while it's on screen, to tell
// the moment its plan becomes done: null on any other page.
export type PlanWatch = { entryId: string; planDone: boolean } | null;

export function planWatchOf(workout: WorkoutToLog): PlanWatch {
  const { currentEntryId, latestEntryId } = workout;
  if (currentEntryId === null || currentEntryId !== latestEntryId) return null;
  const entry = workout.entries.find(each => each.id === currentEntryId);
  if (!entry) return null;
  return { entryId: entry.id, planDone: nextSetOf(entry)?.planDone ?? false };
}

// Whether the Workout moves on by itself, as Done would: the moment the latest
// Exercise's plan becomes done, its last planned Set logged or skipped with a
// Set from the plan logged (see NextSet.planDone). Not for a Set more, nor for
// an Exercise with nothing planned, nor on an earlier Exercise, nor for every
// planned Set skipped with none logged.
export function movesOnByItself(before: PlanWatch, after: PlanWatch): boolean {
  return (
    before !== null &&
    after !== null &&
    before.entryId === after.entryId &&
    !before.planDone &&
    after.planDone
  );
}

// How long the screen waits after the plan becomes done before moving on, so
// the lifter sees the Set they logged land.
export const moveOnDelayMs = 1000;
