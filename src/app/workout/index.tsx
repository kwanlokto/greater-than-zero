import { Stack, useRouter } from 'expo-router';
import { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { alertPrompter } from '@/alert-prompter';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { ExerciseEntryCard, entryCardKey } from '@/components/exercise-entry-card';
import { Icon } from '@/components/icon';
import { IconButton } from '@/components/icon-button';
import { RestTimer } from '@/components/rest-timer';
import { Screen } from '@/components/screen';
import { WorkoutTitle } from '@/components/workout-title';
import { canFinishWorkout, endsAs, type EntryToLog } from '@/core/tracker';
import { tracker } from '@/database';
import { discardWorkout, finishWorkout, type Landing } from '@/leave-workout';
import { nextSetOf } from '@/next-set';
import { runOrAlert } from '@/run-or-alert';
import { showToday } from '@/show-today';
import { alpha, buttonHeight, radius, space, useAppTheme } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';
import { useWorkoutInProgress } from '@/use-workout-in-progress';
import {
  backfillTitle,
  moveOnLabel,
  otherExerciseLabel,
  workoutName,
  workoutProgress,
} from '@/workout-labels';

// The Workout in progress, one Exercise at a time: the current one, and the
// ways on from it.
export default function WorkoutScreen() {
  const router = useRouter();
  const workout = useWorkoutInProgress();
  const displayUnit = useTrackerQuery(() => tracker.getDisplayUnit(), []);

  if (workout === undefined || displayUnit === undefined) return null;
  if (workout === null) {
    return (
      <Screen>
        <EmptyState icon="fitness_center" title="No workout in progress." />
      </Screen>
    );
  }

  // A Workout ends on Today, whatever was underneath it. A backfilled one
  // goes back to the Day it was added to, opening it if it isn't underneath.
  const close = (landing: Landing) => {
    if (landing.on === 'day') {
      router.dismissTo({ pathname: '/day/[date]', params: { date: landing.localDate } });
      return;
    }
    showToday(router);
  };

  const confirmFinish = async () => {
    await finishWorkout(tracker, alertPrompter, workout, close);
  };

  const confirmDiscard = async () => {
    await discardWorkout(tracker, alertPrompter, workout, close);
  };

  // Nothing to record until a Set is logged, so the way out is discarding.
  const canFinish = canFinishWorkout(workout);

  const entry = (id: string | null) => workout.entries.find(each => each.id === id);
  const current = entry(workout.currentEntryId);
  const backTo = entry(workout.backToEntryId);
  // The chooser, to choose what to do next: the Workout's own Exercises still
  // to do and skipped, then the library.
  const chooseNext = () =>
    router.push({ pathname: '/workout/choose-exercise', params: { nextIn: workout.id } });

  return (
    <>
      <Stack.Screen
        options={{
          title: backfillTitle(workout) ?? workoutName(workout),
          // Tapping the title chooses the Workout's Category.
          headerTitle: () => (
            <WorkoutTitle
              workoutId={workout.id}
              title={backfillTitle(workout) ?? workoutName(workout)}
            />
          ),
          // Hides the Workout without ending it; the Workout bar brings it back.
          headerLeft: () => (
            <IconButton
              icon="keyboard_arrow_down"
              label="Hide workout"
              onPress={() => router.back()}
            />
          ),
          // The exit that works now: one started by mistake is discarded from
          // here, and once a Set is logged it's finished from here.
          headerRight: () =>
            canFinish ? (
              <Button
                size="small"
                label="Finish"
                accessibilityLabel="Finish workout"
                onPress={confirmFinish}
                style={styles.exit}
              />
            ) : (
              <Button
                variant="text"
                destructive
                size="small"
                label="Discard"
                accessibilityLabel="Discard workout"
                onPress={confirmDiscard}
                style={styles.exit}
              />
            ),
        }}
      />
      <Screen
        // The rest countdown stays in view, in the panel at the foot of the screen.
        footer={
          workout.restEndsAt ? (
            <RestTimer workoutId={workout.id} restEndsAt={workout.restEndsAt} />
          ) : undefined
        }
      >
        {/* "Back to …" shares the progress chip's row, as tall with it as
            without, so its coming and going moves nothing. */}
        {workout.entries.length > 0 && (
          <View style={styles.topRow}>
            <ProgressLine
              progress={workoutProgress(workout)}
              besideBackTo={backTo !== undefined}
              onPress={() => router.push('/workout/overview')}
            />
            {backTo && <BackTo key={backTo.id} entry={backTo} />}
          </View>
        )}
        {current ? (
          <>
            <ExerciseEntryCard
              key={entryCardKey(current)}
              entry={current}
              displayUnit={displayUnit}
            />
            <MoveOn
              key={current.id}
              current={current}
              next={entry(workout.nextEntryId)}
              onChooseAnother={chooseNext}
            />
          </>
        ) : workout.entries.length === 0 ? (
          <>
            <EmptyState
              icon="fitness_center"
              title="No exercises yet"
              message="Add an exercise to start logging sets."
            />
            <Button size="large" icon="add" label="Add exercise" onPress={chooseNext} />
          </>
        ) : (
          <NothingCurrent
            somethingToDo={workout.nextEntryId !== null}
            canFinish={canFinish}
            onFinish={confirmFinish}
            onChoose={chooseNext}
          />
        )}
        {/* Until a Set is logged, the bar's own button is Discard. */}
        {canFinish && (
          <Button variant="text" destructive label="Discard workout" onPress={confirmDiscard} />
        )}
      </Screen>
    </>
  );
}

type ProgressLineProps = {
  progress: string;
  // Whether "Back to …" is in the row with it.
  besideBackTo: boolean;
  onPress: () => void;
};

// How far along the Workout is, e.g. "1 done · 3 to do", as a chip. Opens the
// overview of every Exercise in it.
function ProgressLine({ progress, besideBackTo, onPress }: ProgressLineProps) {
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${progress}. Show every exercise`}
      // Drawn 32 high; touched like 48.
      hitSlop={8}
      onPress={onPress}
      android_ripple={{ color: alpha(colors.onSurface, 0.12) }}
      style={[
        styles.progress,
        besideBackTo && styles.progressBeside,
        { borderColor: colors.outlineVariant },
      ]}
    >
      <Icon name="checklist" size={18} color={colors.primary} />
      <AppText variant="labelLarge" numberOfLines={1} style={styles.progressText}>
        {progress}
      </AppText>
      <Icon name="chevron_right" size={18} color={colors.onSurfaceVariant} />
    </Pressable>
  );
}

type MoveOnProps = {
  current: EntryToLog;
  next: EntryToLog | undefined;
  onChooseAnother: () => void;
};

// The ways on from the current Exercise: ending it for today, which goes to
// the next one to do, or choosing another. Made afresh for each Exercise, so a
// second tap before the next one shows can't end that one too.
function MoveOn({ current, next, onChooseAnother }: MoveOnProps) {
  const moving = useRef(false);
  // Ending it is Done once it has a Set, and Skip before.
  const done = endsAs(current) === 'done';
  // Once another Set would be a Set more, ending it is the thing to do.
  const setMore = nextSetOf(current)?.isSetMore ?? false;

  async function moveOn() {
    if (moving.current) return;
    moving.current = true;
    const moved = await runOrAlert("Couldn't move on", () => tracker.endExercise(current.id));
    if (!moved) moving.current = false;
  }

  return (
    <View style={styles.moveOn}>
      <Button
        size="large"
        variant={setMore ? 'filled' : 'outlined'}
        icon={done ? 'check' : 'skip_next'}
        label={moveOnLabel(current, next)}
        onPress={moveOn}
      />
      <Button
        variant="text"
        icon="list"
        label={otherExerciseLabel(current)}
        onPress={onChooseAnother}
      />
    </View>
  );
}

// Reopens the Exercise just left, until a Set is logged for the current one.
function BackTo({ entry }: { entry: EntryToLog }) {
  const going = useRef(false);

  async function goBack() {
    if (going.current) return;
    going.current = true;
    const back = await runOrAlert("Couldn't go back", () => tracker.goBackToExercise(entry.id));
    if (!back) going.current = false;
  }

  return (
    <Button
      variant="text"
      size="small"
      icon="undo"
      label={`Back to ${entry.exercise.name}`}
      onPress={goBack}
      style={styles.backTo}
    />
  );
}

type NothingCurrentProps = {
  // An Exercise is to do again, its Sets having all been deleted.
  somethingToDo: boolean;
  canFinish: boolean;
  onFinish: () => void;
  onChoose: () => void;
};

// No Exercise is current: every one is done or skipped.
function NothingCurrent({ somethingToDo, canFinish, onFinish, onChoose }: NothingCurrentProps) {
  return (
    <>
      <EmptyState
        icon="done_all"
        title={somethingToDo ? 'Choose what to do next' : "That's every exercise"}
        message={
          canFinish
            ? 'Finish the workout, or add another exercise.'
            : 'Nothing is logged yet: add an exercise, or discard the workout.'
        }
      />
      {canFinish && <Button size="large" icon="check" label="Finish workout" onPress={onFinish} />}
      <Button
        variant={canFinish ? 'outlined' : 'filled'}
        size="large"
        icon="add"
        label={somethingToDo ? 'Choose an exercise' : 'Add another exercise'}
        onPress={onChoose}
      />
    </>
  );
}

const styles = StyleSheet.create({
  // Clear of the bar's edge, where an icon button would bring its own room.
  exit: {
    marginRight: space.sm,
  },
  progress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 32,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: space.sm,
    overflow: 'hidden',
  },
  // Leaves "Back to …" the rest of the row: a count longer than this, with
  // Exercises skipped as well, is cut short while the two share it.
  progressBeside: {
    maxWidth: '60%',
  },
  progressText: {
    flexShrink: 1,
  },
  moveOn: {
    gap: space.xs,
  },
  // As tall as "Back to …", whether or not it's there.
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    minHeight: buttonHeight.small,
  },
  // At the row's far end, its label ending at the cards' edge. It has what
  // the chip leaves of the row, and a name too long for that is cut short.
  // Nothing wraps, so the row is never taller.
  backTo: {
    flexShrink: 1,
    marginRight: -space.lg,
  },
});
