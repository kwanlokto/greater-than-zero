import { Stack, useIsFocused, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { alertPrompter } from '@/alert-prompter';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { IconButton } from '@/components/icon-button';
import { IntervalBlockPage } from '@/components/interval-block-page';
import { useCloseKeypad } from '@/components/keypad';
import { NextSetCard } from '@/components/next-set-card';
import { PageCardRoom } from '@/components/page-card';
import { PageDetails } from '@/components/page-details';
import { Pager } from '@/components/pager';
import { RestTimer } from '@/components/rest-timer';
import { Screen, ScreenPage } from '@/components/screen';
import { WorkoutClock } from '@/components/workout-clock';
import { WorkoutStepper } from '@/components/workout-stepper';
import { WorkoutTitle } from '@/components/workout-title';
import {
  canChangeCategory,
  canFinishWorkout,
  type WeightUnit,
  type WorkoutToLog,
} from '@/core/tracker';
import { tracker } from '@/database';
import { discardWorkout, finishWorkout, type Landing } from '@/leave-workout';
import { runOrAlert } from '@/run-or-alert';
import { showToday } from '@/show-today';
import { space } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';
import { useWorkoutInProgress } from '@/use-workout-in-progress';
import { useNowUntil } from '@/use-now-until';
import { inProgressTitle } from '@/workout-labels';
import {
  blockPageAt,
  moveOnDelayMs,
  movesOnByItself,
  planWatchOf,
  workoutPages,
  type DoneButton,
  type WorkoutPage,
} from '@/workout-pages';

// The Workout in progress, one Exercise at a time, as pages the lifter swipes
// between: each Exercise, Superset or Interval block they've reached, then
// the end once it's reached. What each page is, and where a swipe can go, is
// worked out in workout-pages.ts.
export default function WorkoutScreen() {
  const router = useRouter();
  const workout = useWorkoutInProgress();
  const displayUnit = useTrackerQuery(() => tracker.getDisplayUnit(), []);
  const cancelMoveOn = useMoveOnByItself(workout ?? undefined);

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
    await finishWorkout(tracker, alertPrompter, workout, new Date(), close);
  };

  const confirmDiscard = async () => {
    await discardWorkout(tracker, alertPrompter, workout, close);
  };

  // Nothing to record until a Set is logged, so the way out is discarding.
  const canFinish = canFinishWorkout(workout);

  // The chooser, to choose what to do next: the Workout's own Exercises still
  // to do, then the library. What's chosen comes in at the place reached.
  // navigate, not push, so a double tap opens it once.
  const chooseNext = () =>
    router.navigate({ pathname: '/workout/choose-exercise', params: { nextIn: workout.id } });

  return (
    <>
      <Stack.Screen
        options={{
          title: inProgressTitle(workout),
          // Tapping the title chooses the Workout's Category, unless it
          // started in one.
          headerTitle: canChangeCategory(workout)
            ? () => <WorkoutTitle workoutId={workout.id} title={inProgressTitle(workout)} />
            : undefined,
          // Back like any other screen's bar, though it slid up: it leaves the
          // Workout without ending it, and the Workout bar brings it back.
          headerLeft: () => (
            <IconButton
              icon="arrow_back"
              label="Back"
              onPress={() => router.back()}
            />
          ),
          // How long the Workout has run, beside the bar's title rather than
          // under it, so the bar stays one line high at any font size. Then
          // the exit that works now: one started by mistake is discarded from
          // here. Once a Set is logged it's finished from here, and discarded
          // only from Today's In progress card.
          headerRight: () => (
            <View style={styles.headerRight}>
              <WorkoutClock workout={workout} />
              <ExitButton
                canFinish={canFinish}
                onFinish={confirmFinish}
                onDiscard={confirmDiscard}
              />
            </View>
          ),
        }}
      />
      <WorkoutBody
        workout={workout}
        displayUnit={displayUnit}
        canFinish={canFinish}
        onFinish={confirmFinish}
        onChooseNext={chooseNext}
        onCallOffMoveOn={cancelMoveOn}
      />
    </>
  );
}

type ExitButtonProps = {
  canFinish: boolean;
  onFinish: () => Promise<void>;
  onDiscard: () => Promise<void>;
};

// The bar's way to end the Workout: Discard, or Finish once a Set is logged.
// Both tonal, so the screen's one filled button is what's to do next, and as
// wide as the wider of the two at any font size, so the time and the title
// stay put as one gives way to the other: the one not offered is laid out
// under it, with no height, and disabled so not even a keyboard presses it.
function ExitButton({ canFinish, onFinish, onDiscard }: ExitButtonProps) {
  const finish = (
    <Button
      key="finish"
      variant="tonal"
      size="small"
      label="Finish"
      accessibilityLabel="Finish workout"
      disabled={!canFinish}
      onPress={onFinish}
    />
  );
  const discard = (
    <Button
      key="discard"
      variant="tonal"
      destructive
      size="small"
      label="Discard"
      accessibilityLabel="Discard workout"
      disabled={canFinish}
      onPress={onDiscard}
    />
  );
  return (
    <View style={styles.exit}>
      {canFinish ? finish : discard}
      <View
        style={styles.widthOnly}
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
      >
        {canFinish ? discard : finish}
      </View>
    </View>
  );
}

type WorkoutBodyProps = {
  workout: WorkoutToLog;
  displayUnit: WeightUnit;
  canFinish: boolean;
  onFinish: () => Promise<void>;
  onChooseNext: () => void;
  // A swipe begun, or Drop set pressed: the Workout stays where it is.
  onCallOffMoveOn: () => void;
};

// Under the bar: the stepper and the pages, which a swipe changes, and the
// rest countdown. A swipe draws only this again, and of the pages only what
// it changes: each is drawn afresh only once the Workout is read again.
function WorkoutBody({
  workout,
  displayUnit,
  canFinish,
  onFinish,
  onChooseNext,
  onCallOffMoveOn,
}: WorkoutBodyProps) {
  // The page a swipe has turned to, from the page the Workout was on, until
  // the Workout has moved: the stepper follows the swipe meanwhile.
  const [swipe, setSwipe] = useState<{ to: string; from: string } | null>(null);
  const read = useMemo(() => workoutPages(workout), [workout]);
  const { pages, shown } = read;
  const { doAnotherFirst, steps, stepLine } = swipe ? workoutPages(workout, swipe.to) : read;
  // Once the Workout has moved, or moved elsewhere, the swipe is done with.
  if (swipe && swipe.from !== pages[shown]?.key) setSwipe(null);

  // The number keypad closes as the page turns, however it's turned: the box
  // it was typing into has gone off screen.
  const closeKeypad = useCloseKeypad();
  const shownKey = pages[shown]?.key;
  useEffect(() => closeKeypad(), [shownKey, closeKeypad]);

  // Turns to the page of this key, as a swipe would (see turnTo): as last
  // drawn, so the pages needn't be drawn again for it.
  const turn = useRef<(key: string) => void>(undefined);
  const onTurn = useCallback((key: string) => turn.current?.(key), []);

  // Whether a swipe has another page to go to, once a block lets it.
  const otherPages = pages.length > 1;
  const renderPage = useCallback(
    (page: WorkoutPage) => {
      if (page.kind === 'block') {
        return (
          <ScreenPage>
            <IntervalBlockPage
              page={page}
              workoutId={workout.id}
              otherPages={otherPages}
              renderDone={done => <PageButton entryId={page.key} done={done} onTurn={onTurn} />}
            />
          </ScreenPage>
        );
      }
      return page.kind === 'end' ? (
        <ScreenPage>
          <EndPage canFinish={canFinish} onFinish={onFinish} onAdd={onChooseNext} />
        </ScreenPage>
      ) : (
        <ScreenPage>
          <ExercisePage
            page={page}
            workoutId={workout.id}
            displayUnit={displayUnit}
            onDropStart={onCallOffMoveOn}
            onTurn={onTurn}
          />
        </ScreenPage>
      );
    },
    [
      canFinish,
      displayUnit,
      onFinish,
      onChooseNext,
      onCallOffMoveOn,
      onTurn,
      otherPages,
      workout.id,
    ],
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
  const held = useSwipesHeld(pages[shown]);
  // The stepper, and the button on a page before the latest, turn the page as
  // a swipe would; one at a time, so a second turn goes on from where the first
  // landed.
  const turnTo = (page: WorkoutPage | undefined) =>
    page && !held && !swipe
      ? () => {
          onCallOffMoveOn();
          void goTo(page);
        }
      : undefined;
  turn.current = key => turnTo(pages.find(page => page.key === key))?.();

  return shown === -1 ? (
    <Screen>
      <EmptyState
        icon="fitness_center"
        title="No exercises yet"
        message="Add an exercise to start logging sets."
      />
      <Button size="large" icon="add" label="Add exercise" onPress={onChooseNext} />
    </Screen>
  ) : (
    <Screen
      paged
      top={
        <WorkoutStepper
          steps={steps}
          line={stepLine}
          onBack={turnTo(pages[shown - 1])}
          onForward={turnTo(pages[shown + 1])}
          held={held && pages.length > 1}
          action={
            doAnotherFirst !== null && (
              // Puts the latest page off: what's chosen on S10, an Exercise
              // or an Interval block, is done now, and this page next.
              <Button
                variant="tonal"
                size="small"
                icon="move_down"
                label="Do another first"
                accessibilityHint={doAnotherFirst}
                onPress={onChooseNext}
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
        onSwipeStart={onCallOffMoveOn}
        locked={held}
      />
    </Screen>
  );
}

// Whether the page on screen is an Interval block whose clock runs, which
// holds it there until the block is paused, ended or its time is up, so a
// stray swipe can't take the lifter away mid-block.
function useSwipesHeld(page: WorkoutPage | undefined): boolean {
  const endsAt = page?.kind === 'block' ? page.block.endsAt : null;
  const now = useNowUntil(endsAt);
  return page?.kind === 'block' && !blockPageAt(page, new Date(now)).swipes;
}

type ExercisePageProps = {
  page: ExercisePageOf;
  workoutId: string;
  displayUnit: WeightUnit;
  // Drop set pressed, before the drop starts.
  onDropStart: () => void;
  onTurn: (key: string) => void;
};

type ExercisePageOf = Extract<WorkoutPage, { kind: 'exercise' }>;

// A page of Exercises, one on its own or a Superset's: the card of the one
// due, the button, and under it what only some pages have. The card and the
// button are the same size on every page, so they're in one place whichever is
// on screen (ADR 0004). Each of a Superset's cards stays drawn while another is
// due, unseen, so what's typed in its boxes waits for its turn.
// Drop set, once pressed, makes the Next set a drop of the Set logged last,
// which the Workout keeps under way until the drop is logged or cancelled,
// or another Exercise is current (see EntryToLog.dropUnderWay). Pressing it
// also calls off moving on by itself at once, which the plan becoming done
// with that Set would otherwise do a moment later, before the Workout is
// read again.
function ExercisePage({ page, workoutId, displayUnit, onDropStart, onTurn }: ExercisePageProps) {
  const offeredFor = page.entries.find(entry => entry.id === page.dropSetFor);

  function startDrop() {
    if (!offeredFor) return;
    onDropStart();
    void runOrAlert("Couldn't start the drop set", () => tracker.startDropSet(offeredFor.id));
  }

  return (
    <>
      {page.entries.map(entry => (
        <View key={entry.id} style={entry.id !== page.entry.id && styles.unseen}>
          <NextSetCard
            entry={entry}
            workoutId={workoutId}
            displayUnit={displayUnit}
            place={page.done.turnsTo === undefined ? 'latest page' : 'earlier page'}
            drop={{
              offeredFor,
              onStart: startDrop,
              onCancel: () =>
                void runOrAlert("Couldn't cancel the drop set", () =>
                  tracker.cancelDropSet(entry.id),
                ),
            }}
          />
        </View>
      ))}
      <PageButton entryId={page.entry.id} done={page.done} onTurn={onTurn} />
      <PageDetails entries={page.entries} due={page.entry} />
    </>
  );
}

// Moves on from the latest page by itself, a moment after its plan becomes
// done (see movesOnByItself), as Done would, through the Exercise due by
// then. A swipe, a drop set under way, or the screen going out of sight,
// calls it off. Gives what calls it off.
function useMoveOnByItself(workout: WorkoutToLog | undefined): () => void {
  const focused = useIsFocused();
  const watch = workout ? planWatchOf(workout) : null;
  const before = useRef(watch);
  const latest = useRef(watch);
  latest.current = watch;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const cancel = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
  };

  useEffect(() => {
    const was = before.current;
    before.current = watch;
    if (!focused || !watch || !movesOnByItself(was, watch)) return;
    timer.current = setTimeout(() => {
      timer.current = undefined;
      const entryId = latest.current?.entryId;
      if (entryId) void runOrAlert("Couldn't move on", () => tracker.endExercise(entryId));
    }, moveOnDelayMs);
    return cancel;
  }, [watch?.pageKey, watch?.planDone, watch?.dropUnderWay, focused]);

  return cancel;
}

type PageButtonProps = {
  // The page's Exercise due, or a block's first.
  entryId: string;
  done: DoneButton;
  // Turns to the page of this key.
  onTurn: (key: string) => void;
};

// The button on every page, in the same place on each: reading "Next exercise:
// …", or "Done" on the last. On the latest page it's Done, the way past it. On
// one the lifter has come back to, it turns to the page after it, as a swipe
// does, and ends nothing.
function PageButton({ entryId, done, onTurn }: PageButtonProps) {
  const { turnsTo } = done;
  if (turnsTo === undefined) return <Done entryId={entryId} done={done} />;
  return <DrawnButton done={done} onPress={() => onTurn(turnsTo)} />;
}

type DoneProps = Pick<PageButtonProps, 'entryId' | 'done'>;

// Done, on the latest page: ends it, once each of its Exercises has a Set,
// through the one due. Made afresh each time a page comes to be the latest, so
// a second tap before the next one shows can't end that one too.
function Done({ entryId, done }: DoneProps) {
  const moving = useRef(false);

  async function moveOn() {
    if (moving.current) return;
    moving.current = true;
    const moved = await runOrAlert("Couldn't move on", () => tracker.endExercise(entryId));
    if (!moved) moving.current = false;
  }

  return <DrawnButton done={done} onPress={moveOn} />;
}

type DrawnButtonProps = { done: DoneButton; onPress: () => void | Promise<void> };

function DrawnButton({ done, onPress }: DrawnButtonProps) {
  return (
    <Button
      size="large"
      variant={done.filled ? 'filled' : 'outlined'}
      icon={done.isLast ? 'check' : 'arrow_forward'}
      label={done.label}
      disabled={!done.enabled}
      onPress={onPress}
    />
  );
}

type EndPageProps = {
  canFinish: boolean;
  onFinish: () => void;
  onAdd: () => void;
};

// Past the last Exercise: finishing, or adding another. Finish workout is in
// the button's place on the pages before it.
function EndPage({ canFinish, onFinish, onAdd }: EndPageProps) {
  return (
    <>
      <PageCardRoom>
        <EmptyState
          icon="done_all"
          title="That's every exercise"
          message={
            canFinish
              ? 'Finish the workout, or add another exercise.'
              : 'Nothing is logged yet: add an exercise, or discard the workout.'
          }
        />
      </PageCardRoom>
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
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  exit: {
    marginRight: space.sm,
  },
  widthOnly: {
    height: 0,
    overflow: 'hidden',
  },
  unseen: {
    display: 'none',
  },
});
