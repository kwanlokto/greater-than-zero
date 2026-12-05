import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { ExerciseForm } from '@/components/exercise-form';
import { RepRangePicker } from '@/components/rep-range-picker';
import { RestLengthPicker } from '@/components/rest-length-picker';
import { Screen } from '@/components/screen';
import { tracker } from '@/database';
import { exerciseDetails } from '@/exercise-labels';
import { confirmThenRun, runOrAlert } from '@/run-or-alert';
import { useTrackerQuery } from '@/use-tracker-query';

// One Exercise in the library. Every Exercise has a rest length and a rep
// range to choose; only custom ones can be edited or hidden.
export default function ExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const exercise = useTrackerQuery(() => tracker.getExercise(id), [id]);
  const defaultRestSeconds = useTrackerQuery(() => tracker.getFallbackRestSeconds(), []);

  if (!exercise || defaultRestSeconds === undefined) return null;

  const confirmHide = async () => {
    const done = await confirmThenRun(
      {
        title: `Hide ${exercise.name}?`,
        message: 'It will no longer appear in the library. Workouts that used it keep its name.',
        decline: 'Cancel',
        accept: 'Hide',
        destructive: true,
      },
      "Couldn't hide the exercise",
      () => tracker.hideExercise(id),
    );
    if (done) router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: exercise.name }} />
      {exercise.isCustom ? (
        <ExerciseForm
          initial={exercise}
          trackingTypeFixed
          submitLabel="Save"
          onSubmit={async ({ name, muscleGroup }) => {
            if (
              await runOrAlert("Couldn't save the exercise", () =>
                tracker.editExercise(id, { name, muscleGroup }),
              )
            ) {
              router.back();
            }
          }}
        />
      ) : (
        <Card>
          <AppText variant="titleMedium">{exerciseDetails(exercise)}</AppText>
          <AppText variant="bodyMedium" tone="muted">
            Built in, so only its rest and rep range can be changed.
          </AppText>
        </Card>
      )}
      <RestLengthPicker exercise={exercise} defaultSeconds={defaultRestSeconds} />
      <RepRangePicker exercise={exercise} />
      {exercise.isCustom && (
        <Button variant="text" destructive label="Hide exercise" onPress={confirmHide} />
      )}
    </Screen>
  );
}
