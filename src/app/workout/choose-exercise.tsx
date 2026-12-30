import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef } from 'react';

import { alertPrompter } from '@/alert-prompter';
import { ExerciseBrowser, ExerciseRow } from '@/components/exercise-browser';
import { ListRow } from '@/components/list-row';
import { pageHolding, type Exercise, type MuscleGroup } from '@/core/tracker';
import { tracker } from '@/database';
import { choiceFor, chooseExercise, chooseFromWorkout, type ChoiceParams } from '@/exercise-choice';
import type { ListFor } from '@/exercise-list';
import { useAllLoaded, useTrackerQuery } from '@/use-tracker-query';
import { useWorkoutInProgress } from '@/use-workout-in-progress';

export default function ChooseExerciseScreen() {
  const params = useLocalSearchParams<ChoiceParams>();
  const choice = choiceFor(params);
  const router = useRouter();
  const workout = useWorkoutInProgress();
  // The Category whose muscle groups the list starts narrowed to: the one
  // chosen for, or the Workout's. Null for a Workout in no Category.
  const choosingFor = choice?.choosingFor;
  const narrowTo = useTrackerQuery(
    async () => (choosingFor ? tracker.getNarrowingCategory(choosingFor) : null),
    [JSON.stringify(choosingFor)],
  );
  // What each was done at, to choose by.
  const bestAndLast = useTrackerQuery(() => tracker.getBestAndLast(), []);
  // Listed once they're known, so none is listed and then taken away or grows
  // a line, and the chips are the Category's from the start.
  const ready = useAllLoaded([narrowTo, bestAndLast]);
  // One tap picks one Exercise, even if the lifter taps again while leaving.
  const choosing = useRef(false);

  if (!choice) return null;

  async function pick(run: () => Promise<'placed' | 'refused'>) {
    if (choosing.current) return;
    choosing.current = true;
    if ((await run()) === 'placed') router.back();
    else choosing.current = false;
  }

  const choose = (exercise: Exercise) =>
    pick(() => chooseExercise(tracker, alertPrompter, choice, exercise));
  const chooseEntry = (entry: { id: string }) =>
    pick(() => chooseFromWorkout(tracker, alertPrompter, choice, entry));

  // What the list holds besides the library (see exerciseList): choosing
  // what's next, the Workout's own Exercises; choosing one to superset with,
  // those too, but for the Superset's own.
  const { supersetWith } = params;
  const listFor: ListFor<Exercise> =
    params.nextIn !== undefined && workout?.id === params.nextIn
      ? { kind: 'next', entries: workout.entries }
      : supersetWith !== undefined && workout && workout.id === params.workoutId
        ? {
            kind: 'next',
            entries: workout.entries,
            inSuperset: pageHolding(workout.entries, supersetWith).map(entry => entry.id),
          }
        : { kind: 'library' };

  return (
    <>
      <Stack.Screen options={{ title: choice.title }} />
      {ready && (
        <ExerciseBrowser
          renderExercise={exercise => (
            <ExerciseRow
              exercise={exercise}
              done={bestAndLast?.get(exercise.id)}
              icon={choice.icon}
              onPress={() => choose(exercise)}
            />
          )}
          narrowTo={narrowTo}
          // One the library lacks is made without leaving the Workout: New
          // exercise is told what this chooser was opened for, and does it,
          // starting with the muscle group the list is narrowed to, if one.
          onNewExercise={(name, muscleGroup?: MuscleGroup) =>
            router.navigate({
              pathname: '/exercises/new',
              params: { name, ...(muscleGroup && { muscleGroup }), ...choice.params },
            })
          }
          listFor={listFor}
          onChooseEntry={chooseEntry}
          bestAndLast={bestAndLast}
          entryIcon={choice.entryIcon}
          header={
            // What's next in the Workout in progress can be an Interval
            // block, set up on its own screen.
            params.nextIn !== undefined && (
              <ListRow
                title="Interval block"
                subtitle="HIIT, Tabata, EMOM or AMRAP"
                icon="timer"
                trailingIcon="chevron_right"
                onPress={() =>
                  router.navigate({
                    pathname: '/workout/interval-block',
                    params: { workoutId: params.nextIn },
                  })
                }
              />
            )
          }
        />
      )}
    </>
  );
}
