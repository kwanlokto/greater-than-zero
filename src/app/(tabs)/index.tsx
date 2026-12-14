import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { alertPrompter } from '@/alert-prompter';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { ButtonGroup } from '@/components/button-group';
import { Card, cardColors } from '@/components/card';
import { DailyTotalsCard } from '@/components/daily-totals-card';
import { Icon } from '@/components/icon';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { Section, type SectionAction } from '@/components/section';
import { WeighInCard } from '@/components/weigh-in-card';
import type { Workout } from '@/core/tracker';
import { tracker } from '@/database';
import { hasMacroTargets } from '@/food-labels';
import { blockLines } from '@/interval-block-labels';
import { discardWorkout } from '@/leave-workout';
import { runOrAlert } from '@/run-or-alert';
import { type NextUpOrder, nextUpLine } from '@/split-labels';
import { space, useAppTheme } from '@/theme';
import { type TodayAction, todayLead } from '@/today-lead';
import { useToday } from '@/use-today';
import { useAllLoaded, useTrackerQuery } from '@/use-tracker-query';
import { useWorkoutInProgress } from '@/use-workout-in-progress';
import { doneWorkoutSummary, startDisabledHint, workoutName } from '@/workout-labels';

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

  return (
    <Screen onTab>
      {/* Only one Workout can be in progress: while one is, its card leads,
          and the ways to start another stay, disabled. Once one's finished
          today, it takes the Start section's place, which "Start another"
          brings back. Splits, beside the title whatever leads, is where the
          lifter's Splits are kept. */}
      {lead?.show === 'done' && (
        <Section title={lead.sectionTitle} action={lead.actions.map(each => actions[each])}>
          <DoneToday
            workout={lead.workout}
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
            <InProgress
              title={lead.title}
              sets={lead.sets}
              // navigate, not push, so a double tap opens it once.
              onPress={() => router.navigate('/workout')}
              onDiscard={() => discard(lead.workout)}
            />
          ) : (
            nextUp && (
              <NextUp
                name={nextUp.name}
                order={lead.order}
                detail={nextUpLine(nextUp.startsWith, today)}
                // Repeats its latest Workout, or starts one with the
                // Exercises set for it, or empty.
                // Guarded by the button: a double tap starts one Workout.
                onStart={() => start(nextUp.id)}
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
            )
          )}
          {nextUp ? (
            // The other ways to start, small beside the card above, sharing
            // the width under it. On a narrow phone the second goes under
            // the first.
            <ButtonGroup>
              {/* Nothing to repeat until a Workout has been finished. */}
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
              <Button
                variant="outlined"
                size="small"
                icon="add"
                label="Empty workout"
                accessibilityLabel="Start empty workout"
                onPress={() => start()}
                {...startState}
              />
            </ButtonGroup>
          ) : (
            // With nothing next up, the ways to start are the section
            // itself: the likelier one leads.
            <View style={styles.ways}>
              {toRepeat.length > 0 && (
                <Button
                  size="large"
                  icon="repeat"
                  label="Repeat a workout"
                  onPress={openRepeat}
                  {...startState}
                />
              )}
              <Button
                variant={toRepeat.length === 0 ? 'filled' : 'outlined'}
                size={toRepeat.length === 0 ? 'large' : 'medium'}
                icon="add"
                label="Empty workout"
                accessibilityLabel="Start empty workout"
                onPress={() => start()}
                {...startState}
              />
            </View>
          )}
          {/* Why nothing is next up: no Split, or an empty one. */}
          {lead.show === 'start' && lead.note && <Note>{lead.note}</Note>}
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

type NextUpProps = {
  name: string;
  // The active Split's Categories in order, this one marked. None for a
  // Split of one.
  order: NextUpOrder | null;
  // What's in it and when it was last done.
  detail: string;
  onStart: () => Promise<void>;
  // Opens the Category's own Workouts, to start another of them instead.
  onPress: () => void;
};

// The active Split's next up, to start with one tap: the card the screen
// leads with, in the accent's container. Tapping the card anywhere but Start
// lists the Category's Workouts to choose from.
function NextUp({ name, order, detail, onStart, onPress }: NextUpProps) {
  const { colors } = useAppTheme();
  const { content } = cardColors(colors, 'primary');

  return (
    <Card
      tone="primary"
      prominent
      onPress={onPress}
      accessibilityHint={`Lists your ${name} workouts, to choose one`}
    >
      <View style={styles.lead}>
        <View style={styles.leadText}>
          <AppText accessibilityRole="header" variant="labelLarge" style={{ color: content }}>
            Next up
          </AppText>
          <AppText variant="headlineSmall" numberOfLines={1} style={{ color: content }}>
            {name}
          </AppText>
        </View>
        <Button
          icon="play_arrow"
          label="Start"
          accessibilityLabel={`Start ${name}`}
          accessibilityHint={detail}
          onPress={onStart}
        />
      </View>
      {/* Where it comes in the Split, the whole width, wrapping rather than
          cut: the one next up in the accent and bold. TalkBack reads it as a
          sentence, not the arrows. */}
      {order && (
        <AppText
          variant="bodyMedium"
          accessibilityLabel={order.spoken}
          style={[styles.order, { color: content }]}
        >
          {order.pieces.map(({ text, isNext }, index) =>
            isNext ? (
              <AppText key={index} variant="bodyMediumEmphasized" tone="primary">
                {text}
              </AppText>
            ) : (
              text
            ),
          )}
        </AppText>
      )}
      {/* On a line of its own, so the list of Exercises has the card's width,
          and the chevron that says the card opens at its end, as on the
          other cards that lead. */}
      <View style={styles.detailLine}>
        <AppText
          variant="bodyMedium"
          numberOfLines={1}
          style={[styles.detail, { color: content }]}
        >
          {detail}
        </AppText>
        <Icon name="chevron_right" color={content} />
      </View>
    </Card>
  );
}

// The Workout in progress, in Next up's place and in the Workout bar's colour
// (the bar isn't on Today), laid out like Next up, with Discard where Start
// is. Tapping the card anywhere but Discard returns to the Workout.
type InProgressProps = {
  // Its name, or its day when it's backfilled.
  title: string;
  // How many Sets are logged.
  sets: string;
  onPress: () => void;
  // Asks first.
  onDiscard: () => Promise<void>;
};

function InProgress({ title, sets, onPress, onDiscard }: InProgressProps) {
  const { colors } = useAppTheme();
  const { content } = cardColors(colors, 'inProgress');

  return (
    <Card
      tone="inProgress"
      prominent
      onPress={onPress}
      accessibilityHint="Returns to the workout in progress"
    >
      <View style={styles.lead}>
        <View style={styles.leadText}>
          <View style={styles.leadLabel}>
            <Icon name="timer" size={18} color={content} />
            <AppText variant="labelLarge" style={{ color: content }}>
              In progress
            </AppText>
          </View>
          <AppText variant="headlineSmall" numberOfLines={1} style={{ color: content }}>
            {title}
          </AppText>
        </View>
        {/* Tonal, for the red of what would be lost: red text wouldn't
            stand out from the accent the card is drawn in. */}
        <Button
          variant="tonal"
          destructive
          size="small"
          label="Discard"
          accessibilityLabel="Discard workout"
          onPress={onDiscard}
        />
      </View>
      {/* Wrapping: with a block started it says more ("4 sets logged · 1
          interval block started"), and changes only while S09 is open. The
          chevron that says the card opens at its end, as on Next up. */}
      <View style={styles.detailLine}>
        <AppText variant="bodyMedium" style={[styles.detail, { color: content }]}>
          {sets}
        </AppText>
        <Icon name="chevron_right" color={content} />
      </View>
    </Card>
  );
}

// The Workout finished today, in the Start section's place, in the colour of
// what's done. Tapping it opens the Workout, to correct a Set while it's fresh.
function DoneToday({ workout, onPress }: { workout: Workout; onPress: () => void }) {
  const { colors } = useAppTheme();
  const { content } = cardColors(colors, 'done');

  return (
    <Card
      tone="done"
      prominent
      onPress={onPress}
      accessibilityHint="Opens this workout, to look over or correct"
      style={styles.lead}
    >
      <View style={styles.leadText}>
        <View style={styles.leadLabel}>
          <Icon name="check_circle" filled size={18} color={content} />
          <AppText variant="labelLarge" style={{ color: content }}>
            Done
          </AppText>
        </View>
        <AppText variant="headlineSmall" numberOfLines={1} style={{ color: content }}>
          {workoutName(workout)}
        </AppText>
        <AppText variant="bodyMedium" numberOfLines={1} style={{ color: content }}>
          {doneWorkoutSummary(workout)}
        </AppText>
        {/* Wrapping, as the result comes last on the line. */}
        {blockLines(workout.entries, new Date()).map((line, index) => (
          <AppText key={index} variant="bodyMedium" style={{ color: content }}>
            {line}
          </AppText>
        ))}
      </View>
      <Icon name="chevron_right" color={content} />
    </Card>
  );
}

const styles = StyleSheet.create({
  lead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
  },
  leadText: {
    flex: 1,
  },
  detailLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.sm,
  },
  detail: {
    flex: 1,
  },
  order: {
    marginTop: space.sm,
  },
  // The label line of a card that leads: an icon, then a word.
  leadLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  // One under the other: side by side at this size, their labels don't fit a
  // narrow phone.
  ways: {
    gap: space.sm,
  },
});
