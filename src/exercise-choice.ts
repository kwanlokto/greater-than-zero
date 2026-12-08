import type { Exercise, ExerciseState, NewExercise, Tracker } from '@/core/tracker';
import { runOrTell, type Prompter } from '@/prompter';

// What the chooser was opened for: the Workout in progress to choose what to
// do next in (nextIn), a finished Workout to add an Exercise to (workoutId),
// or the Exercise entry to swap one into (swapEntryId); or the Category whose
// next Workout to start with another Exercise (categoryId), or with one in
// place of the Exercise there (categoryId and swapExerciseId).
export type ChoiceParams = {
  nextIn?: string;
  workoutId?: string;
  swapEntryId?: string;
  categoryId?: string;
  swapExerciseId?: string;
};

type Chosen = Pick<Exercise, 'id'>;

// What choosing an Exercise from the library does there: how the chooser is
// titled, how its rows are marked, what it's choosing for (whose Category
// narrows the list: see getNarrowingCategory), and the command that puts an
// Exercise in the Workout or the Category. New exercise, opened from the chooser, is
// handed `params` so it can do the same with the Exercise it makes. Undefined
// when the chooser was opened for none of them.
export function choiceFor({
  nextIn,
  workoutId,
  swapEntryId,
  categoryId,
  swapExerciseId,
}: ChoiceParams) {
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
  if (swapEntryId) {
    return {
      title: 'Swap exercise',
      icon: 'swap_horiz',
      failure: "Couldn't swap the exercise",
      params: { swapEntryId },
      choosingFor: { exerciseEntryId: swapEntryId },
      // Adding and swapping return different things; only whether it ran
      // matters.
      put: (tracker: Tracker, exercise: Chosen): Promise<unknown> =>
        tracker.swapExercise(swapEntryId, exercise.id),
    } as const;
  }
  if (nextIn) {
    // The Workout's own Exercises still to do, and skipped, come first (see
    // chooseFromWorkout). One from the library is added, and done now.
    return {
      title: 'Choose exercise',
      icon: 'add_circle',
      failure: "Couldn't add the exercise",
      params: { nextIn },
      choosingFor: { workoutId: nextIn },
      put: (tracker: Tracker, exercise: Chosen): Promise<unknown> =>
        tracker.addExerciseToWorkout(nextIn, exercise.id),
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

// Choosing an Exercise in the chooser: it's added to the Workout or the
// Category, or swapped in, as the chooser was opened for. Says whether it's
// there now. A refusal is told, and the chooser stays open to pick another.
export async function chooseExercise(
  tracker: Tracker,
  prompter: Prompter,
  choice: Choice,
  exercise: Chosen,
): Promise<'placed' | 'refused'> {
  const placed = await runOrTell(prompter, choice.failure, () => choice.put(tracker, exercise));
  return placed ? 'placed' : 'refused';
}

// What the chooser lists when choosing what's next, from the Workout's
// Exercises and what the library search found: the Workout's own still to do,
// then those skipped, each in the Workout's order and as the search finds
// them; then the rest of the library, so picking there adds another. The
// current Exercise is in none of them, as it's being done; a done one stays in
// the library, to do again. `searched` is what the search finds in every
// muscle group: a Category narrows only the library, so the Workout's own
// stay listed whatever they train.
export function chooserGroups<
  Entry extends { exercise: { id: string }; state: ExerciseState },
  Found extends { id: string },
>(entries: Entry[], found: Found[], searched: { id: string }[] = found) {
  const isFound = (entry: Entry) => searched.some(({ id }) => id === entry.exercise.id);
  const toDo = entries.filter(entry => entry.state === 'to do' && isFound(entry));
  const skipped = entries.filter(entry => entry.state === 'skipped' && isFound(entry));
  const listed = entries
    .filter(entry => entry.state !== 'done')
    .map(entry => entry.exercise.id);
  const library = found.filter(exercise => !listed.includes(exercise.id));
  return { toDo, skipped, library };
}

// What the chooser lists when choosing for a Category, from what the library
// search found: those its next Workout doesn't start with yet, as each is
// there once. When the search found only ones it starts with, those are named
// instead (alreadyThere), so the search isn't taken for a miss, with a new
// Exercise of the same name offered.
export function categoryChoices<Found extends { id: string }>(
  found: Found[],
  inCategory: { id: string }[],
): { library: Found[]; alreadyThere: Found[] } {
  const isThere = (exercise: Found) => inCategory.some(({ id }) => id === exercise.id);
  const library = found.filter(exercise => !isThere(exercise));
  return { library, alreadyThere: library.length === 0 ? found.filter(isThere) : [] };
}

// Choosing an Exercise already in a Workout in progress, still to do or
// skipped: it's done now. A refusal is told, and the chooser stays open to pick
// another.
export async function chooseFromWorkout(
  tracker: Tracker,
  prompter: Prompter,
  entry: { id: string },
): Promise<'placed' | 'refused'> {
  const chosen = await runOrTell(prompter, "Couldn't choose the exercise", () =>
    tracker.doExerciseNow(entry.id),
  );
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
