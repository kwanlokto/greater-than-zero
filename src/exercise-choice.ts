import type { Exercise, NewExercise, Tracker } from '@/core/tracker';
import { blockDrafts, withExerciseAdded } from '@/interval-block-draft';
import { runOrTell, type Prompter } from '@/prompter';

// What the chooser was opened for: the Workout in progress to choose what to
// do next in (nextIn), or a finished Workout to add an Exercise to
// (workoutId); an Exercise of the Workout in progress to superset with
// another (supersetWith, its entry, and workoutId); or the Category whose
// next Workout to start with another Exercise (categoryId), or with one in
// place of the Exercise there (categoryId and swapExerciseId); or an Interval
// block being set up on S46, by its draft's key, for a Workout (blockDraft
// and workoutId).
export type ChoiceParams = {
  nextIn?: string;
  workoutId?: string;
  supersetWith?: string;
  categoryId?: string;
  swapExerciseId?: string;
  blockDraft?: string;
};

type Chosen = Pick<Exercise, 'id'>;

// One of the Workout's own Exercises, chosen from above the library.
type ChosenEntry = { id: string };

// What choosing an Exercise from the library does there: how the chooser is
// titled, how its rows are marked (and the Workout's own, when it lists them), what it's choosing for (whose Category
// narrows the list: see getNarrowingCategory), and the command that puts an
// Exercise in the Workout or the Category. New exercise, opened from the chooser, is
// handed `params` so it can do the same with the Exercise it makes. Undefined
// when the chooser was opened for none of them.
export function choiceFor({
  nextIn,
  workoutId,
  supersetWith,
  categoryId,
  swapExerciseId,
  blockDraft,
}: ChoiceParams) {
  if (blockDraft && workoutId) {
    // Added to the block's draft, its weight typed in the display unit, until
    // S46 adds the block or saves it.
    return {
      title: 'Add to block',
      icon: 'add_circle',
      failure: "Couldn't add the exercise",
      params: { blockDraft, workoutId },
      choosingFor: { workoutId },
      put: async (tracker: Tracker, exercise: Chosen): Promise<unknown> => {
        const [found, displayUnit] = await Promise.all([
          tracker.getExercise(exercise.id),
          tracker.getDisplayUnit(),
        ]);
        if (!found) throw new Error('No such Exercise');
        return blockDrafts.change(blockDraft, draft =>
          withExerciseAdded(draft, found, displayUnit),
        );
      },
    } as const;
  }
  if (supersetWith && workoutId) {
    // The Workout's own Exercises still to do come first, those of the
    // Superset left out: one chosen moves beside it. One from the library is
    // added into it.
    return {
      title: 'Superset with',
      icon: 'link',
      failure: "Couldn't make the superset",
      params: { supersetWith, workoutId },
      choosingFor: { workoutId },
      put: (tracker: Tracker, exercise: Chosen): Promise<unknown> =>
        tracker.supersetWith(supersetWith, { exerciseId: exercise.id }),
      putEntry: (tracker: Tracker, entry: ChosenEntry): Promise<unknown> =>
        tracker.supersetWith(supersetWith, { entryId: entry.id }),
      entryFailure: "Couldn't make the superset",
      entryIcon: 'link',
    } as const;
  }
  if (categoryId && swapExerciseId) {
    return {
      title: 'Swap exercise',
      icon: 'swap_horiz',
      failure: "Couldn't swap the exercise",
      params: { categoryId, swapExerciseId },
      choosingFor: { categoryId },
      put: (tracker: Tracker, exercise: Chosen): Promise<unknown> =>
        tracker.swapExerciseInCategory(categoryId, swapExerciseId, exercise.id),
    } as const;
  }
  if (categoryId) {
    return {
      title: 'Add exercise',
      icon: 'add_circle',
      failure: "Couldn't add the exercise",
      params: { categoryId },
      choosingFor: { categoryId },
      put: (tracker: Tracker, exercise: Chosen): Promise<unknown> =>
        tracker.addExerciseToCategory(categoryId, exercise.id),
    } as const;
  }
  if (nextIn) {
    // The Workout's own Exercises still to do come first: one chosen is
    // brought to the place reached and done now. One from the library is
    // added there, and done now.
    return {
      title: 'Choose exercise',
      icon: 'add_circle',
      failure: "Couldn't add the exercise",
      params: { nextIn },
      choosingFor: { workoutId: nextIn },
      put: (tracker: Tracker, exercise: Chosen): Promise<unknown> =>
        tracker.addExerciseToWorkout(nextIn, exercise.id),
      putEntry: (tracker: Tracker, entry: ChosenEntry): Promise<unknown> =>
        tracker.doExerciseNow(entry.id),
      entryFailure: "Couldn't choose the exercise",
      entryIcon: 'arrow_circle_right',
    } as const;
  }
  if (workoutId) {
    return {
      title: 'Add exercise',
      icon: 'add_circle',
      failure: "Couldn't add the exercise",
      params: { workoutId },
      choosingFor: { workoutId },
      put: (tracker: Tracker, exercise: Chosen): Promise<unknown> =>
        tracker.addExerciseToWorkout(workoutId, exercise.id),
    } as const;
  }
  return undefined;
}

export type Choice = NonNullable<ReturnType<typeof choiceFor>>;

// Choosing an Exercise in the chooser: it's added to the Workout, the
// Category or the Interval block being set up, or swapped into the Category,
// as the chooser was opened for. Says whether it's there now. A refusal is
// told, and the chooser stays open to pick another.
export async function chooseExercise(
  tracker: Tracker,
  prompter: Prompter,
  choice: Choice,
  exercise: Chosen,
): Promise<'placed' | 'refused'> {
  const placed = await runOrTell(prompter, choice.failure, () => choice.put(tracker, exercise));
  return placed ? 'placed' : 'refused';
}

// Choosing an Exercise already in a Workout in progress and still to do,
// listed above the library: it's done now, or put in the Superset, as the
// chooser was opened for. A refusal is told, and the chooser stays open to
// pick another.
export async function chooseFromWorkout(
  tracker: Tracker,
  prompter: Prompter,
  choice: Choice,
  entry: ChosenEntry,
): Promise<'placed' | 'refused'> {
  const { putEntry, entryFailure } = choice;
  if (!putEntry || !entryFailure) return 'refused';
  const chosen = await runOrTell(prompter, entryFailure, () => putEntry(tracker, entry));
  return chosen ? 'placed' : 'refused';
}

// How adding a new Exercise ended, for its form to leave by:
// - 'refused': it wasn't made, and the form stays to fix it and try again
// - 'in the library': made, with no Workout or Category to put it in
// - 'placed': made, and put in the Workout or the Category
// - 'not placed': made, but the Workout or the Category refused it, so it's
//   only in the chooser, there to pick
export type NewExerciseOutcome = 'refused' | 'in the library' | 'placed' | 'not placed';

// Adding a new Exercise from its form. It's made in the library, and when the
// form was opened from the chooser, `choice` then does with it what the
// chooser was opened for. Either refusal is told.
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
