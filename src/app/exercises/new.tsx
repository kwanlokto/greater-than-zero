import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef } from 'react';

import { alertPrompter } from '@/alert-prompter';
import { ExerciseForm } from '@/components/exercise-form';
import { Screen } from '@/components/screen';
import { muscleGroups, type MuscleGroup } from '@/core/tracker';
import { tracker } from '@/database';
import { addNewExercise, choiceFor, type ChoiceParams } from '@/exercise-choice';

// Opened from the library, it adds an Exercise there. Opened from the
// chooser, it's also told what the chooser was for, and does that with the
// Exercise it makes: adds it to the Workout or the Category, or swaps it in.
// The chooser hands over the muscle group its list is narrowed to, if one.
type Params = ChoiceParams & { name?: string; muscleGroup?: string };

function isMuscleGroup(value: string | undefined): value is MuscleGroup {
  return muscleGroups.some(group => group === value);
}

export default function NewExerciseScreen() {
  const router = useRouter();
  const { name, muscleGroup, ...openedFor } = useLocalSearchParams<Params>();
  // Undefined when it was opened from the library.
  const choice = choiceFor(openedFor);
  // One tap makes one Exercise, even if the lifter taps again while leaving.
  const leaving = useRef(false);

  return (
    <Screen>
      <ExerciseForm
        // What was typed in the chooser's search box, to save typing it twice.
        initial={{ name, muscleGroup: isMuscleGroup(muscleGroup) ? muscleGroup : undefined }}
        submitLabel="Add exercise"
        onSubmit={async values => {
          if (leaving.current) return;
          leaving.current = true;
          const outcome = await addNewExercise(tracker, alertPrompter, choice, values);
          // Stays on the form when it's refused, to fix and try again.
          if (outcome === 'refused') leaving.current = false;
          else if (outcome === 'in the library') router.back();
          // Back to the Workout or the Category, past the chooser. If it
          // couldn't be put there, only as far as the chooser, where it's now
          // listed to pick.
          else router.dismiss(outcome === 'placed' ? 2 : 1);
        }}
      />
    </Screen>
  );
}
