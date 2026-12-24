import type { ExerciseEntry, Tracker } from '@/core/tracker';
import { confirmAndRun, runOrTell, type Prompter } from '@/prompter';
import { setCount } from '@/workout-labels';

// What an Exercise's ⋯ sheet can offer, by the name each goes by there. The
// Exercise's card gives each its icon, and where it goes.
export type ExerciseAction =
  | 'Add note'
  | 'Edit note'
  | 'Superset with…'
  | 'Take out of superset'
  | 'Progress'
  | 'Remove exercise';

// Where an Exercise's card is: on the latest page of the Workout in progress,
// on an earlier one, or in a finished Workout.
export type CardPlace = 'latest page' | 'earlier page' | 'finished';

// The actions the sheet offers for an Exercise in a Workout, in order. The
// Exercise's note comes first: "Edit note" once it has one, so the sheet says
// whether it has. Its rest length and rep range are a tap on its name instead
// (#78). While the Workout is in progress, Superset with… puts it in a
// Superset with another, on the latest page only, as Do another first is; and
// one in a Superset can be taken out of it. A finished Workout's Supersets are
// kept as they were done.
export function actionsFor(
  entry: Pick<ExerciseEntry, 'exercise' | 'supersetId'>,
  place: CardPlace,
): ExerciseAction[] {
  const note: ExerciseAction = entry.exercise.note === null ? 'Add note' : 'Edit note';
  return [
    note,
    ...(place === 'latest page' ? ['Superset with…' as const] : []),
    ...(place !== 'finished' && entry.supersetId !== null ? ['Take out of superset' as const] : []),
    'Progress',
    'Remove exercise',
  ];
}

// Taking an Exercise out of its Superset, from the sheet. A refusal is told.
export async function takeOutOfSuperset(
  tracker: Tracker,
  prompter: Prompter,
  entry: Pick<ExerciseEntry, 'id'>,
): Promise<void> {
  await runOrTell(prompter, "Couldn't take the exercise out", () =>
    tracker.takeOutOfSuperset(entry.id),
  );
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
