import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { ExerciseEntryCard } from '@/components/exercise-entry-card';
import { FirstLineIcon } from '@/components/first-line-icon';
import { IntervalBlockResult, LastTimeLine } from '@/components/interval-block-result';
import { Note } from '@/components/note';
import { RecordedBlock, RecordedExercise } from '@/components/recorded-exercise';
import { Screen } from '@/components/screen';
import { ExercisesInGroups } from '@/components/superset-group';
import { WorkoutTitle } from '@/components/workout-title';
import { canChangeCategory, type EntryToLog } from '@/core/tracker';
import { tracker } from '@/database';
import { blockTitle } from '@/interval-block-labels';
import { confirmThenRun, runOrAlert } from '@/run-or-alert';
import { showToday } from '@/show-today';
import { radius, ripple, rippleRoom, space, useAppTheme } from '@/theme';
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
  // The Exercise, or the Interval block, opened to be corrected: one at a
  // time, the rest read as recorded.
  const [opened, setOpened] = useState<string>();
  // One shown with no Set has nothing to read, so it's open to add one, and
  // it stays open as its Sets are logged, until its Done.
  const shownEmpty = useRef(new Set<string>()).current;
  const [closedByDone, setClosedByDone] = useState<ReadonlySet<string>>(new Set());
  const isOpen = (entry: { id: string; sets: readonly unknown[] }) => {
    if (entry.sets.length === 0) shownEmpty.add(entry.id);
    return (
      opened === entry.id ||
      entry.sets.length === 0 ||
      (shownEmpty.has(entry.id) && !closedByDone.has(entry.id))
    );
  };
  const close = (id: string) => {
    setOpened(undefined);
    setClosedByDone(closed => new Set(closed).add(id));
  };
  const { colors } = useAppTheme();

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
          // Tapping the title chooses the Workout's Category, once: from then
          // on it keeps it.
          headerTitle: canChangeCategory(workout)
            ? () => <WorkoutTitle workoutId={workout.id} title={workoutName(workout)} />
            : undefined,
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
      {workout.entries.length > 0 && <Note>Tap an exercise to correct its sets.</Note>}
      {workout.entries.length > 0 && (
        // Read as one list, a line between each Exercise; one at a time opens
        // to be corrected in the list's place.
        <Card style={styles.list}>
          <ExercisesInGroups
            entries={workout.entries}
            gap={space.md}
            inCard
            divided
            renderEntry={entry =>
              isOpen(entry) ? (
                <ExerciseEntryCard
                  entry={entry}
                  workoutId={workout.id}
                  displayUnit={displayUnit}
                  place="finished"
                  onDone={entry.sets.length > 0 ? () => close(entry.id) : undefined}
                  style={[styles.opened, { backgroundColor: colors.surface }]}
                />
              ) : (
                <ToOpen label={entry.exercise.name} onPress={() => setOpened(entry.id)}>
                  <RecordedExercise entry={entry} trailing={<EditMark />} />
                </ToOpen>
              )
            }
            renderBlock={entries =>
              opened === entries[0].intervalBlockId ? (
                <PastBlock entries={entries} onDone={() => setOpened(undefined)} />
              ) : (
                <ToOpen
                  label={blockTitle(entries[0].inBlock!.block.settings, entries.length)}
                  onPress={() => setOpened(entries[0].intervalBlockId ?? undefined)}
                >
                  <RecordedBlock entries={entries} trailing={<EditMark />} />
                </ToOpen>
              )
            }
          />
        </Card>
      )}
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

// An Exercise or a block as recorded, which a tap opens to be corrected.
function ToOpen({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
}) {
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Correct ${label}`}
      accessibilityHint="Opens its sets, to correct them"
      onPress={onPress}
      android_ripple={ripple(colors.onSurface)}
      style={styles.toOpen}
    >
      {children}
    </Pressable>
  );
}

// The pencil at a recorded Exercise's name, saying a tap corrects it.
function EditMark() {
  const { colors } = useAppTheme();
  return (
    <FirstLineIcon
      variant="titleMedium"
      name="edit"
      size={20}
      color={colors.onSurfaceVariant}
    />
  );
}

// An Interval block of the Workout, opened: what it was, and what it came
// to, to correct as Sets are corrected here, and Done to close it again.
function PastBlock({ entries, onDone }: { entries: EntryToLog[]; onDone: () => void }) {
  const { colors } = useAppTheme();
  const { block } = entries[0].inBlock!;

  return (
    <Card style={[styles.opened, { backgroundColor: colors.surface }]}>
      <AppText variant="titleLarge">{blockTitle(block.settings, entries.length)}</AppText>
      <AppText variant="bodyMedium" tone="muted">
        {entries.map(entry => entry.exercise.name).join(', ')}
      </AppText>
      <IntervalBlockResult block={block} entries={entries} now={new Date()} />
      <LastTimeLine entries={entries} />
      <Button variant="text" size="small" label="Done" onPress={onDone} style={styles.done} />
    </Card>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 0,
  },
  // Room for its ripple above and below too, without moving its text, and
  // short of the next one in a Superset.
  toOpen: {
    paddingVertical: space.xs,
    marginVertical: -space.xs,
    ...rippleRoom,
  },
  // Opened, it stands out from the list on a lighter panel, its text still
  // in line with the list's.
  opened: {
    marginHorizontal: -space.sm,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
  },
  done: {
    alignSelf: 'flex-end',
    marginRight: -space.md,
  },
});
