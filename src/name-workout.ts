import type { Tracker, Workout } from '@/core/tracker';
import { confirmAndRun, runOrTell, type Prompter } from '@/prompter';

// Naming a Workout, on Category (S40): picking a Category puts the Workout in
// it, and null takes it out again. A finished Workout is named once, for good,
// so it asks first (D27); one in progress can be changed until it's finished.
// Once it's done, `leave` closes the screen. Refused, says why and stays.
// Says whether it left.
export async function nameWorkout(
  tracker: Tracker,
  prompter: Prompter,
  workout: Pick<Workout, 'id' | 'finishedAt'>,
  categoryId: string | null,
  leave: () => void,
): Promise<boolean> {
  const failure = "Couldn't change the category";
  const change = () =>
    tracker.setWorkoutCategory(workout.id, categoryId === null ? null : { id: categoryId });
  // None is there to ask about when it's gone, which the change then says.
  const forGood =
    workout.finishedAt !== null && categoryId !== null
      ? await tracker.getCategory(categoryId)
      : undefined;
  const changed = forGood
    ? await confirmAndRun(
        prompter,
        {
          title: `Name this workout ${forGood.name}?`,
          message: "You can't change it later.",
          decline: 'Cancel',
          accept: 'Name it',
        },
        failure,
        change,
      )
    : await runOrTell(prompter, failure, change);
  if (!changed) return false;
  leave();
  return true;
}
