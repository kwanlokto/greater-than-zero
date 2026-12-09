import { canSwapExercise, type ExerciseEntry, type Tracker } from '@/core/tracker';
import { confirmAndRun, runOrTell, type Prompter } from '@/prompter';
import { setCount } from '@/workout-labels';

// What an Exercise's ⋯ sheet can offer, by the name each goes by there. The
// Exercise's card gives each its icon, and where it goes.
export type ExerciseAction =
  | 'Swap exercise'
  | 'Add note'
  | 'Edit note'
  | 'Rest and rep range'
  | 'Progress'
  | 'Remove exercise';

// The actions the sheet offers for an Exercise in a Workout, in order. Swap
// comes first, and only before a Set is logged for the Exercise, as Sets
// belong to the Exercise they were done on. It's never offered in the Workout
// overview, where nothing changes what comes next. The Exercise's note comes
// next: "Edit note" once it has one, so the sheet says whether it has.
export function actionsFor(
  entry: Pick<ExerciseEntry, 'sets' | 'exercise'>,
  { inOverview }: { inOverview: boolean },
): ExerciseAction[] {
  const swap: ExerciseAction[] = canSwapExercise(entry) && !inOverview ? ['Swap exercise'] : [];
  const note: ExerciseAction = entry.exercise.note === null ? 'Add note' : 'Edit note';
  return [...swap, note, 'Rest and rep range', 'Progress', 'Remove exercise'];
}

// Removing an Exercise from its Workout, from the sheet. One with no Set goes
// at once. Its Sets go with it, so with any the lifter is asked first. A
// refusal is told. Says how it ended.
export async function removeExercise(
  tracker: Tracker,
  prompter: Prompter,
  entry: Pick<ExerciseEntry, 'id' | 'exercise' | 'sets'>,
): Promise<'removed' | 'kept'> {
  const failure = "Couldn't remove the exercise";
  const remove = () => tracker.removeExerciseFromWorkout(entry.id);
  const removed =
    entry.sets.length === 0
      ? await runOrTell(prompter, failure, remove)
      : await confirmAndRun(
          prompter,
          {
            title: `Remove ${entry.exercise.name} and its ${setCount(entry.sets.length)}?`,
            decline: 'Cancel',
            accept: 'Remove',
            destructive: true,
          },
          failure,
          remove,
        );
  return removed ? 'removed' : 'kept';
}
