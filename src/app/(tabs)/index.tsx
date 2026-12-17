import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { alertPrompter } from '@/alert-prompter';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { ButtonGroup } from '@/components/button-group';
import { DailyTotalsCard } from '@/components/daily-totals-card';
import { IconButton } from '@/components/icon-button';
import { LeadCard } from '@/components/lead-card';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { Section, type SectionAction } from '@/components/section';
import { WeighInCard } from '@/components/weigh-in-card';
import type { Workout } from '@/core/tracker';
import { tracker } from '@/database';
import { hasMacroTargets } from '@/food-labels';
import { discardWorkout } from '@/leave-workout';
import { runOrAlert } from '@/run-or-alert';
import { type NextUpOrder, nextUpLine } from '@/split-labels';
import { space, textInset } from '@/theme';
import { doneTodayLine, type TodayAction, todayLead } from '@/today-lead';
import { useToday } from '@/use-today';
import { useAllLoaded, useTrackerQuery } from '@/use-tracker-query';
import { useWorkoutInProgress } from '@/use-workout-in-progress';
import { startDisabledHint, workoutName } from '@/workout-labels';

// Today at a glance, on one screen: what to train, what's been eaten against
// the day's targets, and today's weight.
export default function TodayScreen() {
  const router = useRouter();
  const workoutInProgress = useWorkoutInProgress();
  // One of each kind of Workout done before, the latest first.
  const toRepeat = useTrackerQuery(() => tracker.getWorkoutsToRepeat(), []);
  // Null once loaded with no active Split, or an empty one.
  const nextUp = useTrackerQuery(() => tracker.getNextUp(), []);
  // Null once loaded with none switched on. Named on Today even when it's
  // empty, which Next up can't say.
  const activeSplit = useTrackerQuery(() => tracker.getActiveSplit(), []);
  const today = useToday();
  // What was recorded today. Its Workouts are the finished ones, in the order
  // they were done, so the last is the one just finished.
  const day = useTrackerQuery(() => tracker.getDay(today), [today]);
  const doneToday = day?.workouts[day.workouts.length - 1];
  // "Start another" brings the Start section back, until a Workout starts.
  const [startingAnother, setStartingAnother] = useState(false);
  useEffect(() => {
    if (workoutInProgress) setStartingAnother(false);
  }, [workoutInProgress]);
  const dailyTotals = useTrackerQuery(() => tracker.getDailyTotals(today), [today]);
  // Null once loaded with no Weigh-in today.
  const weighIn = useTrackerQuery(() => tracker.getWeighIn(today), [today]);
  const displayUnit = useTrackerQuery(() => tracker.getDisplayUnit(), []);
  // Drawn once all of it has loaded, so no section pushes another down as it
  // arrives.
  const ready = useAllLoaded([
    workoutInProgress,
    toRepeat,
    nextUp,
    activeSplit,
    day,
    dailyTotals,
    weighIn,
    displayUnit,
  ]);

  // An empty Workout, or the Category's next one as Next up says it starts.
  async function start(categoryId?: string) {
    const started = await runOrAlert("Couldn't start the workout", () =>
      categoryId === undefined ? tracker.startWorkout() : tracker.startCategory(categoryId),
    );
    if (started) router.push('/workout');
  }

  // To New split when there are none yet, to pick a built-in one or name one;
  // the list otherwise, to switch one on, change one or make another.
  async function openSplits() {
    const splits = await runOrAlert("Couldn't open your splits", () =>
      tracker.getSplits(),
    );
    if (!splits) return;
    // navigate, not push, so a double tap opens it once.
    router.navigate(splits.result.length === 0 ? '/splits/new' : '/splits');
  }

  // navigate, not push, so a double tap opens the list once.
  const openRepeat = () => router.navigate('/workout/repeat');

  // The Workout in progress, from its card, after asking. Today stays, as
  // there's no Workout screen to close, a backfilled one's included.
  async function discard(workout: Workout) {
    await discardWorkout(tracker, alertPrompter, workout, () => {});
  }

  // The links beside the first section's title.
  const actions: Record<TodayAction, SectionAction> = {
    'start another': { label: 'Start another', onPress: () => setStartingAnother(true) },
    splits: { label: 'Splits', onPress: openSplits },
  };

  if (!ready) return null;

  // Once its reads are in: what leads the first section, and how.
  const lead =
    workoutInProgress !== undefined &&
    toRepeat &&
    nextUp !== undefined &&
    activeSplit !== undefined &&
    day
      ? todayLead({
          inProgress: workoutInProgress,
          doneToday,
          startingAnother,
          activeSplit,
          nextUp,
        })
      : undefined;
  // While a Workout is in progress, the ways to start another are disabled,
  // TalkBack saying why.
  const startState =
    lead && lead.show !== 'done' && lead.startDisabled
      ? { disabled: true, accessibilityHint: startDisabledHint }
      : {};
  // In Next up's place when nothing is: why, with Start for an empty Workout.
  const startCard = lead?.show === 'start' ? lead.nothingNextUp : null;

  return (
    <Screen onTab>
      {/* Only one Workout can be in progress: while one is, its card leads,
          and the ways to start another stay, disabled. Once one's finished
          today, it takes the Start section's place, which "Start another"
          brings back. Splits, beside the title whatever leads, is where the
          lifter's Splits are kept. */}
      {lead?.show === 'done' && (
        <Section title={lead.sectionTitle} action={lead.actions.map(each => actions[each])}>
          <LeadCard
            status="done"
            label="Done"
            title={workoutName(lead.workout)}
            detail={doneTodayLine(lead.workout, new Date())}
            accessibilityHint="Opens this workout, to look over or correct"
            // navigate, not push, so a double tap opens it once.
            onPress={() =>
              router.navigate({ pathname: '/workout/[id]', params: { id: lead.workout.id } })
            }
          />
          {lead.note && <Note>{lead.note}</Note>}
        </Section>
      )}
      {lead && lead.show !== 'done' && toRepeat && (
        <Section title={lead.sectionTitle} action={lead.actions.map(each => actions[each])}>
          {lead.show === 'in progress' ? (
            <LeadCard
              status="inProgress"
              label="In progress"
              title={lead.title}
              detail={lead.sets}
              action={
                <IconButton
                  icon="delete"
                  label="Discard workout"
                  tone="danger"
                  onPress={() => discard(lead.workout)}
                  style={styles.corner}
                />
              }
              accessibilityHint="Returns to the workout in progress"
              // navigate, not push, so a double tap opens it once.
              onPress={() => router.navigate('/workout')}
            />
          ) : startCard ? (
            <LeadCard
              status="notStarted"
              label="Start a workout"
              title={startCard.title}
              detail={startCard.detail}
              action={
                <Button
                  icon="play_arrow"
                  label="Start"
                  accessibilityLabel="Start empty workout"
                  onPress={() => start()}
                />
              }
              accessibilityHint={startCard.emptySplitId ? 'Opens the split' : 'Opens your splits'}
              // The empty Split that's switched on, to add Categories to; or
              // the Splits, to make or switch one on. navigate, not push, so
              // a double tap opens it once.
              onPress={() => {
                const id = startCard.emptySplitId;
                if (id) router.navigate({ pathname: '/splits/[id]', params: { id } });
                else void openSplits();
              }}
            />
          ) : (
            nextUp && (
              <>
                <LeadCard
                  status="notStarted"
                  label="Next up"
                  title={nextUp.name}
                  detail={nextUpLine(nextUp.startsWith, today)}
                  action={
                    <Button
                      icon="play_arrow"
                      label="Start"
                      accessibilityLabel={`Start ${nextUp.name}`}
                      accessibilityHint={nextUpLine(nextUp.startsWith, today)}
                      // Repeats its latest Workout, or starts one with the
                      // Exercises set for it, or empty. Guarded by the
                      // button: a double tap starts one Workout.
                      onPress={() => start(nextUp.id)}
                    />
                  }
                  accessibilityHint={`Lists your ${nextUp.name} workouts, to choose one`}
                  // The card itself opens the Category's own Workouts, to
                  // start another of them instead. navigate, not push, so a
                  // double tap opens the list once.
                  onPress={() =>
                    router.navigate({
                      pathname: '/workout/repeat',
                      params: { categoryId: nextUp.id },
                    })
                  }
                />
                {lead.order && <OrderLine order={lead.order} />}
              </>
            )
          )}
          {/* The other ways to start, small under the card, sharing its
              width. On a narrow phone the second goes under the first. With
              nothing next up, the card's Start is the empty Workout. Nothing
              to repeat until a Workout has been finished. */}
          {(toRepeat.length > 0 || !startCard) && (
            <ButtonGroup>
              {toRepeat.length > 0 && (
                <Button
                  variant="tonal"
                  size="small"
                  icon="repeat"
                  label="Repeat a workout"
                  onPress={openRepeat}
                  {...startState}
                />
              )}
              {!startCard && (
                <Button
                  variant="outlined"
                  size="small"
                  icon="add"
                  label="Empty workout"
                  accessibilityLabel="Start empty workout"
                  onPress={() => start()}
                  {...startState}
                />
              )}
            </ButtonGroup>
          )}
        </Section>
      )}
      {dailyTotals && (
        <Section
          title="Today's food"
          action={
            hasMacroTargets(dailyTotals)
              ? { label: 'Meals', onPress: () => router.navigate('/food') }
              : { label: 'Set daily targets', onPress: () => router.navigate('/macro-targets') }
          }
        >
          <DailyTotalsCard
            totals={dailyTotals}
            hint="Opens today's meals"
            onPress={() => router.navigate('/food')}
          />
        </Section>
      )}
      {weighIn !== undefined && displayUnit && (
        <Section
          title="Today's weigh-in"
          action={{ label: 'All weigh-ins', onPress: () => router.navigate('/weigh-ins') }}
        >
          <WeighInCard
            weighIn={weighIn}
            displayUnit={displayUnit}
            onSave={async weight =>
              Boolean(
                await runOrAlert("Couldn't save the weigh-in", () =>
                  tracker.setWeighIn(weight, displayUnit),
                ),
              )
            }
          />
        </Section>
      )}
    </Screen>
  );
}

// Where Next up comes in the active Split, under its card, wrapping rather
// than cut: the one next up in bold, in the text's own colour, as blue is
// kept for what's in progress. TalkBack reads it as a sentence, not the
// arrows.
function OrderLine({ order }: { order: NextUpOrder }) {
  return (
    <AppText
      variant="bodyMedium"
      tone="muted"
      accessibilityLabel={order.spoken}
      style={styles.order}
    >
      {order.pieces.map(({ text, isNext }, index) =>
        isNext ? (
          <AppText key={index} variant="bodyMediumEmphasized">
            {text}
          </AppText>
        ) : (
          text
        ),
      )}
    </AppText>
  );
}

const styles = StyleSheet.create({
  // Starting where a section's title and a note do.
  order: {
    paddingHorizontal: textInset,
  },
  // In the card's top right corner: pulled out by the room around the icon,
  // so the icon itself lines up with the card's text above and its chevron
  // below.
  corner: {
    alignSelf: 'flex-start',
    marginTop: -space.md,
    marginRight: -space.md,
  },
});
