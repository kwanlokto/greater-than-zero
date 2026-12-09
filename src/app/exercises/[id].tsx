import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { ExerciseForm } from '@/components/exercise-form';
import { ExerciseNoteField } from '@/components/exercise-note-field';
import { RepRangePicker } from '@/components/rep-range-picker';
import { RestLengthPicker } from '@/components/rest-length-picker';
import { Screen } from '@/components/screen';
import { tracker } from '@/database';
import { exerciseDetails } from '@/exercise-labels';
import { confirmThenRun, runOrAlert } from '@/run-or-alert';
import { useAllLoaded, useTrackerQuery } from '@/use-tracker-query';

// One Exercise in the library. Every Exercise has a note to write and a rest
// length and a rep range to choose; only custom ones can be edited or hidden.
// Opened with focus=note, from an Exercise's ⋮ sheet, the note's box starts
// focused.
export default function ExerciseScreen() {
  const { id, focus } = useLocalSearchParams<{ id: string; focus?: string }>();
  const router = useRouter();
  // Null once there's no such Exercise.
  const exercise = useTrackerQuery(async () => (await tracker.getExercise(id)) ?? null, [id]);
  const defaultRestSeconds = useTrackerQuery(() => tracker.getFallbackRestSeconds(), []);
  // Drawn once both have loaded: the Default chip names the default rest, and
  // growing to fit it late would move the chips after it to another row.
  const ready = useAllLoaded([exercise, defaultRestSeconds]);

  if (!ready || exercise === undefined) return null;
  if (exercise === null) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Edit exercise' }} />
        <EmptyState icon="help" title="No such exercise." />
      </Screen>
    );
  }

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
            Built in, so only its note, rest and rep range can be changed.
          </AppText>
        </Card>
      )}
      <ExerciseNoteField exercise={exercise} focus={focus === 'note'} />
      <RestLengthPicker exercise={exercise} defaultSeconds={defaultRestSeconds} />
      <RepRangePicker exercise={exercise} />
      {exercise.isCustom && (
        <Button variant="text" destructive label="Hide exercise" onPress={confirmHide} />
      )}
    </Screen>
  );
}
