import type { Exercise, NewExercise, Tracker } from '@/core/tracker';
import { runOrTell, type Prompter } from '@/prompter';

// What a Workout's chooser was opened for: the Workout to add an Exercise to
// (workoutId), or the Exercise entry to swap one into (swapEntryId).
export type ChoiceParams = { workoutId?: string; swapEntryId?: string };

type Chosen = Pick<Exercise, 'id'>;

// What choosing an Exercise does there: how the chooser is titled, how its
// rows are marked, and the command that puts an Exercise in the Workout. New
// exercise, opened from the chooser, is handed `params` so it can do the same
// with the Exercise it makes. Undefined when the chooser was opened for
// neither.
export function choiceFor({ workoutId, swapEntryId }: ChoiceParams) {
  if (swapEntryId) {
    return {
      title: 'Swap exercise',
      icon: 'swap-horizontal',
      failure: "Couldn't swap the exercise",
      params: { swapEntryId },
      // Adding and swapping return different things; only whether it ran
      // matters.
      put: (tracker: Tracker, exercise: Chosen): Promise<unknown> =>
        tracker.swapExercise(swapEntryId, exercise.id),
    } as const;
  }
  if (workoutId) {
    return {
      title: 'Add exercise',
      icon: 'add-circle-outline',
      failure: "Couldn't add the exercise",
      params: { workoutId },
      put: (tracker: Tracker, exercise: Chosen): Promise<unknown> =>
        tracker.addExerciseToWorkout(workoutId, exercise.id),
    } as const;
  }
  return undefined;
}

export type Choice = NonNullable<ReturnType<typeof choiceFor>>;

// Choosing an Exercise in a Workout's chooser: it's added to the Workout or
// swapped in, as the chooser was opened for. Says whether it's in the Workout
// now. A refusal is told, and the chooser stays open to pick another.
export async function chooseExercise(
  tracker: Tracker,
  prompter: Prompter,
  choice: Choice,
  exercise: Chosen,
): Promise<'placed' | 'refused'> {
  const placed = await runOrTell(prompter, choice.failure, () => choice.put(tracker, exercise));
  return placed ? 'placed' : 'refused';
}

// How adding a new Exercise ended, for its form to leave by:
// - 'refused': it wasn't made, and the form stays to fix it and try again
// - 'in the library': made, with no Workout to put it in
// - 'placed': made, and put in the Workout
// - 'not placed': made, but the Workout refused it, so it's only in the
//   chooser, there to pick
export type NewExerciseOutcome = 'refused' | 'in the library' | 'placed' | 'not placed';

// Adding a new Exercise from its form. It's made in the library, and when the
// form was opened from a Workout's chooser, `choice` then does with it what
// the chooser was opened for. Either refusal is told.
export async function addNewExercise(
  tracker: Tracker,
  prompter: Prompter,
  choice: Choice | undefined,
  values: NewExercise,
): Promise<NewExerciseOutcome> {
  const created = await runOrTell(prompter, "Couldn't add the exercise", () =>
    tracker.createExercise(values),
  );
  if (!created) return 'refused';
  if (!choice) return 'in the library';
  const placed = await chooseExercise(tracker, prompter, choice, created.result);
  return placed === 'placed' ? 'placed' : 'not placed';
}
