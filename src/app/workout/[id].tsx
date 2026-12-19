import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { ExerciseEntryCard } from '@/components/exercise-entry-card';
import { IntervalBlockResult, LastTimeLine } from '@/components/interval-block-result';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { ExercisesInGroups } from '@/components/superset-group';
import { WorkoutTitle } from '@/components/workout-title';
import type { EntryToLog } from '@/core/tracker';
import { tracker } from '@/database';
import { blockTitle } from '@/interval-block-labels';
import { confirmThenRun, runOrAlert } from '@/run-or-alert';
import { showToday } from '@/show-today';
import { space } from '@/theme';
import { useAllLoaded, useTrackerQuery } from '@/use-tracker-query';
import { useWorkoutInProgress } from '@/use-workout-in-progress';
import { finishedWorkoutWhen, usuallyTakes, workoutName } from '@/workout-labels';

// A finished Workout, opened from History or from Today's Done card. Repeating
// it comes first: started again today, with what was logged planned. It can
// also be corrected with the same tools as during a Workout; it keeps its date
// and stays finished, and there's no rest.
export default function PastWorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  // Null once there's no such Workout, e.g. after it's deleted.
  const workout = useTrackerQuery(async () => (await tracker.getWorkout(id)) ?? null, [id]);
  const displayUnit = useTrackerQuery(() => tracker.getDisplayUnit(), []);
  const workoutInProgress = useWorkoutInProgress();
  // About how long repeating it takes (see getUsualLengths).
  const usualLengths = useTrackerQuery(() => tracker.getUsualLengths([id]), [id]);
  // Drawn once all of it has loaded: what's under the title depends on
  // whether a Workout is in progress and how long repeating it takes, and
  // arriving late it would push the Exercises down.
  const ready = useAllLoaded([workout, displayUnit, workoutInProgress, usualLengths]);

  if (!ready || workout === undefined || displayUnit === undefined) return null;
  if (workout === null) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Workout' }} />
        <EmptyState icon="delete" title="This workout was deleted." />
      </Screen>
    );
  }

  const confirmDelete = async () => {
    const done = await confirmThenRun(
      {
        title: 'Delete this workout?',
        message: 'Its exercises and sets will be removed from History.',
        decline: 'Cancel',
        accept: 'Delete',
        destructive: true,
      },
      "Couldn't delete the workout",
      () => tracker.deleteWorkout(workout.id),
    );
    if (done) router.back();
  };

  // Guarded by the button, and by the core: a double tap starts one Workout.
  const repeat = async () => {
    const started = await runOrAlert("Couldn't start the workout", () =>
      tracker.startWorkout({ repeatOf: workout.id }),
    );
    if (!started) return;
    // The new Workout sits on Today, not on this old one: History's screens
    // close first, so hiding it never lands back here.
    showToday(router);
    router.push('/workout');
  };

  // Under Repeat, unless there's nothing to go by.
  const usually = usuallyTakes(usualLengths?.[workout.id], workout.categoryName);

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: workoutName(workout),
          // Tapping the title chooses the Workout's Category.
          headerTitle: () => <WorkoutTitle workoutId={workout.id} title={workoutName(workout)} />,
        }}
      />
      <Note>{finishedWorkoutWhen(workout)}</Note>
      {workoutInProgress === null && (
        <Button size="large" icon="repeat" label="Repeat this workout" onPress={repeat} />
      )}
      {workoutInProgress === null && usually && (
        <Note small centred>
          {usually}
        </Note>
      )}
      {/* One Workout at a time, so repeating waits for the one in progress.
          The Workout bar is on the tabs, so this is the way back to it. */}
      {workoutInProgress && (
        <Card>
          <AppText variant="bodyMedium" tone="muted">
            Finish the workout in progress to repeat this one.
          </AppText>
          <Button
            variant="tonal"
            size="small"
            icon="fitness_center"
            label="Go to the workout in progress"
            onPress={() => router.navigate('/workout')}
          />
        </Card>
      )}
      <ExercisesInGroups
        entries={workout.entries}
        gap={space.lg}
        renderEntry={entry => (
          <ExerciseEntryCard
            entry={entry}
            workoutId={workout.id}
            displayUnit={displayUnit}
            place="finished"
          />
        )}
        renderBlock={entries => <PastBlock entries={entries} />}
      />
      <Button
        variant="outlined"
        size="large"
        icon="add"
        label="Add exercise"
        onPress={() =>
          router.push({ pathname: '/workout/choose-exercise', params: { workoutId: workout.id } })
        }
      />
      <Button variant="text" destructive label="Delete workout" onPress={confirmDelete} />
    </Screen>
  );
}

// An Interval block of the Workout: what it was, and what it came to, to
// correct as Sets are corrected here.
function PastBlock({ entries }: { entries: EntryToLog[] }) {
  const { block } = entries[0].inBlock!;

  return (
    <Card>
      <AppText variant="titleLarge">{blockTitle(block.settings, entries.length)}</AppText>
      <AppText variant="bodyMedium" tone="muted">
        {entries.map(entry => entry.exercise.name).join(', ')}
      </AppText>
      <IntervalBlockResult block={block} entries={entries} now={new Date()} />
      <LastTimeLine entries={entries} />
    </Card>
  );
}
