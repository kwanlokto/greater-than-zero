import { Stack, useIsFocused, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';

import { alertPrompter } from '@/alert-prompter';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { ExerciseEntryCard } from '@/components/exercise-entry-card';
import { IconButton } from '@/components/icon-button';
import { Pager } from '@/components/pager';
import { RestTimer } from '@/components/rest-timer';
import { Screen, ScreenPage } from '@/components/screen';
import { WorkoutStepper } from '@/components/workout-stepper';
import { WorkoutTitle } from '@/components/workout-title';
import { canFinishWorkout, type WorkoutToLog } from '@/core/tracker';
import { tracker } from '@/database';
import { discardWorkout, finishWorkout, type Landing } from '@/leave-workout';
import { runOrAlert } from '@/run-or-alert';
import { showToday } from '@/show-today';
import { space } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';
import { useWorkoutInProgress } from '@/use-workout-in-progress';
import { inProgressTitle } from '@/workout-labels';
import {
  moveOnDelayMs,
  movesOnByItself,
  planWatchOf,
  workoutPages,
  type DoneButton,
  type WorkoutPage,
} from '@/workout-pages';

// The Workout in progress, one Exercise at a time, as pages the lifter swipes
// between: each Exercise they've reached, then the end once it's reached.
// What each page is, and where a swipe can go, is worked out in
// workout-pages.ts.
export default function WorkoutScreen() {
  const router = useRouter();
  const workout = useWorkoutInProgress();
  const displayUnit = useTrackerQuery(() => tracker.getDisplayUnit(), []);
  const cancelMoveOn = useMoveOnByItself(workout ?? undefined);
  // The page a swipe has turned to, from the page the Workout was on, until
  // the Workout has moved: the stepper follows the swipe meanwhile.
  const [swipe, setSwipe] = useState<{ to: string; from: string } | null>(null);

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
  const { pages, shown, showsSwitch, steps, stepLine } = workoutPages(workout, swipe?.to);
  // Once the Workout has moved, or moved elsewhere, the swipe is done with.
  if (swipe && swipe.from !== pages[shown]?.key) setSwipe(null);

  // The chooser, to choose what to do next: the Workout's own Exercises still
  // to do, then the library. What's chosen comes in at the place reached.
  // navigate, not push, so a double tap opens it once.
  const chooseNext = () =>
    router.navigate({ pathname: '/workout/choose-exercise', params: { nextIn: workout.id } });

  // Once a Set is logged, Discard leaves the bar for the foot of each page.
  const discard = canFinish && (
    <Button variant="text" destructive label="Discard workout" onPress={confirmDiscard} />
  );

  const renderPage = (page: WorkoutPage) =>
    page.kind === 'end' ? (
      <ScreenPage>
        <EndPage canFinish={canFinish} onFinish={confirmFinish} onAdd={chooseNext} />
        {discard}
      </ScreenPage>
    ) : (
      <ScreenPage>
        <ExerciseEntryCard entry={page.entry} displayUnit={displayUnit} />
        {page.done && <Done entryId={page.entry.id} done={page.done} />}
        {discard}
      </ScreenPage>
    );

  // A swipe makes its page's Exercise the current one, or reaches the end.
  const goTo = async (page: WorkoutPage) => {
    setSwipe({ to: page.key, from: pages[shown].key });
    const moved = await runOrAlert("Couldn't move to that exercise", () =>
      page.kind === 'end' ? tracker.goToWorkoutEnd(workout.id) : tracker.goToExercise(page.key),
    );
    if (moved === undefined) setSwipe(null);
    return moved !== undefined;
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: inProgressTitle(workout),
          // Tapping the title chooses the Workout's Category.
          headerTitle: () => (
            <WorkoutTitle workoutId={workout.id} title={inProgressTitle(workout)} />
          ),
          // Back like any other screen's bar, though it slid up: it leaves the
          // Workout without ending it, and the Workout bar brings it back.
          headerLeft: () => (
            <IconButton
              icon="arrow_back"
              label="Back"
              onPress={() => router.back()}
            />
          ),
          // The exit that works now: one started by mistake is discarded from
          // here, and once a Set is logged it's finished from here.
          headerRight: () =>
            // Tonal, so the screen's one filled button is what's to do next.
            canFinish ? (
              <Button
                variant="tonal"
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
      {shown === -1 ? (
        <Screen>
          <EmptyState
            icon="fitness_center"
            title="No exercises yet"
            message="Add an exercise to start logging sets."
          />
          <Button size="large" icon="add" label="Add exercise" onPress={chooseNext} />
        </Screen>
      ) : (
        <Screen
          paged
          top={
            <WorkoutStepper
              steps={steps}
              line={stepLine}
              action={
                showsSwitch && (
                  // Puts the latest Exercise off for another, or chooses
                  // what's next.
                  <Button
                    variant="tonal"
                    size="small"
                    icon="swap_horiz"
                    label="Switch exercise"
                    onPress={chooseNext}
                  />
                )
              }
            />
          }
          // The rest countdown stays in view, in the panel at the foot of the
          // screen, and keeps counting as the pages turn.
          footer={
            workout.restEndsAt ? (
              <RestTimer workoutId={workout.id} restEndsAt={workout.restEndsAt} />
            ) : undefined
          }
        >
          <Pager
            pages={pages}
            shownKey={pages[shown].key}
            renderPage={renderPage}
            onSwipe={goTo}
            onSwipeStart={cancelMoveOn}
          />
        </Screen>
      )}
    </>
  );
}

// Moves on from the latest Exercise by itself, a moment after its plan
// becomes done (see movesOnByItself), as Done would. A swipe, or the screen
// going out of sight, calls it off. Gives what calls it off.
function useMoveOnByItself(workout: WorkoutToLog | undefined): () => void {
  const focused = useIsFocused();
  const watch = workout ? planWatchOf(workout) : null;
  const before = useRef(watch);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const cancel = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
  };

  useEffect(() => {
    const was = before.current;
    before.current = watch;
    if (!focused || !watch || !movesOnByItself(was, watch)) return;
    const { entryId } = watch;
    timer.current = setTimeout(() => {
      timer.current = undefined;
      void runOrAlert("Couldn't move on", () => tracker.endExercise(entryId));
    }, moveOnDelayMs);
    return cancel;
  }, [watch?.entryId, watch?.planDone, focused]);

  return cancel;
}

type DoneProps = { entryId: string; done: DoneButton };

// Done, under the latest Exercise: the way past it, once it has a Set. Made
// afresh for each Exercise, so a second tap before the next one shows can't
// end that one too.
function Done({ entryId, done }: DoneProps) {
  const moving = useRef(false);

  async function moveOn() {
    if (moving.current) return;
    moving.current = true;
    const moved = await runOrAlert("Couldn't move on", () => tracker.endExercise(entryId));
    if (!moved) moving.current = false;
  }

  return (
    <Button
      size="large"
      variant={done.filled ? 'filled' : 'outlined'}
      icon="check"
      label={done.label}
      disabled={!done.enabled}
      onPress={moveOn}
    />
  );
}

type EndPageProps = {
  canFinish: boolean;
  onFinish: () => void;
  onAdd: () => void;
};

// Past the last Exercise: finishing, or adding another.
function EndPage({ canFinish, onFinish, onAdd }: EndPageProps) {
  return (
    <>
      <EmptyState
        icon="done_all"
        title="That's every exercise"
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
        label="Add exercise"
        onPress={onAdd}
      />
    </>
  );
}

const styles = StyleSheet.create({
  // Clear of the bar's edge, where an icon button would bring its own room.
  exit: {
    marginRight: space.sm,
  },
});
