import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef } from 'react';

import { alertPrompter } from '@/alert-prompter';
import { ExerciseBrowser, ExerciseRow } from '@/components/exercise-browser';
import type { Exercise } from '@/core/tracker';
import { tracker } from '@/database';
import { choiceFor, chooseExercise, type ChoiceParams } from '@/exercise-choice';

export default function ChooseExerciseScreen() {
  const choice = choiceFor(useLocalSearchParams<ChoiceParams>());
  const router = useRouter();
  // One tap picks one Exercise, even if the lifter taps again while leaving.
  const choosing = useRef(false);

  if (!choice) return null;

  async function choose(exercise: Exercise) {
    if (!choice || choosing.current) return;
    choosing.current = true;
    const outcome = await chooseExercise(tracker, alertPrompter, choice, exercise);
    if (outcome === 'placed') router.back();
    else choosing.current = false;
  }

  return (
    <>
      <Stack.Screen options={{ title: choice.title }} />
      <ExerciseBrowser
        renderExercise={exercise => (
          <ExerciseRow exercise={exercise} icon={choice.icon} onPress={() => choose(exercise)} />
        )}
        // One the library lacks is made without leaving the Workout: New
        // exercise is told what this chooser was opened for, and does it.
        onNewExercise={name =>
          router.navigate({ pathname: '/exercises/new', params: { name, ...choice.params } })
        }
      />
    </>
  );
}
