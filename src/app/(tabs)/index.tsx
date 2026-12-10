import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { ButtonGroup } from '@/components/button-group';
import { Card, cardColors } from '@/components/card';
import { DailyTotalsCard } from '@/components/daily-totals-card';
import { Icon } from '@/components/icon';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { WeighInCard } from '@/components/weigh-in-card';
import type { Workout } from '@/core/tracker';
import { tracker } from '@/database';
import { hasMacroTargets } from '@/food-labels';
import { runOrAlert } from '@/run-or-alert';
import { nextUpLine } from '@/split-labels';
import { buttonHeight, space, type, useAppTheme } from '@/theme';
import { todayLead } from '@/today-lead';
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
  // the list otherwise, to switch one on or make another.
  async function pickSplit() {
    const splits = await runOrAlert("Couldn't open your splits", () =>
      tracker.getSplits(),
    );
    if (!splits) return;
    // navigate, not push, so a double tap opens it once.
    router.navigate(splits.result.length === 0 ? '/splits/new' : '/splits');
  }

  // navigate, not push, so a double tap opens the list once.
  const openRepeat = () => router.navigate('/workout/repeat');

  if (!ready) return null;

  // Once its reads are in: what leads the first section, and how.
  const lead =
    workoutInProgress !== undefined && toRepeat && nextUp !== undefined && day
      ? todayLead({
          inProgress: workoutInProgress,
          doneToday,
          startingAnother,
          hasNextUp: nextUp !== null,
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
          brings back. */}
      {lead?.show === 'done' && (
        <Section
          title={lead.sectionTitle}
          action={{ label: 'Start another', onPress: () => setStartingAnother(true) }}
        >
          <DoneToday
            workout={lead.workout}
            // navigate, not push, so a double tap opens it once.
            onPress={() =>
              router.navigate({ pathname: '/workout/[id]', params: { id: lead.workout.id } })
            }
          />
          {nextUp && <Note>Next up: {nextUp.name}</Note>}
        </Section>
      )}
      {lead && lead.show !== 'done' && toRepeat && (
        <Section
          title={lead.sectionTitle}
          action={
            // Next up comes from the active Split; point the way to one
            // whenever there's nothing next up.
            lead.action === 'pick a split'
              ? { label: 'Pick a split', onPress: pickSplit }
              : undefined
          }
        >
          {lead.show === 'in progress' ? (
            <InProgress
              title={lead.title}
              sets={lead.sets}
              // navigate, not push, so a double tap opens it once.
              onPress={() => router.navigate('/workout')}
            />
          ) : (
            nextUp && (
              <NextUp
                name={nextUp.name}
                detail={nextUpLine(nextUp.startsWith, today)}
                // Repeats its latest Workout, or starts one with the
                // Exercises set for it, or empty.
                // Guarded by the button: a double tap starts one Workout.
                onStart={() => start(nextUp.id)}
                // navigate, not push, so a double tap opens the list once.
                onChoose={() =>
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
  // What's in it and when it was last done.
  detail: string;
  onStart: () => Promise<void>;
  // Opens the Category's own Workouts, to start another of them instead.
  onChoose: () => void;
};

// The active Split's next up, to start with one tap: the card the screen
// leads with, in the accent's container.
function NextUp({ name, detail, onStart, onChoose }: NextUpProps) {
  const { colors } = useAppTheme();
  const { content } = cardColors(colors, 'primary');

  return (
    <Card tone="primary" prominent>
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
      {/* On a line of its own, so the list of Exercises has the card's width,
          and Choose at its end, not beside Start: there it would cut a long
          Category's name short on a narrow phone. */}
      <View style={styles.detailLine}>
        <AppText
          variant="bodyMedium"
          numberOfLines={1}
          style={[styles.detail, { color: content }]}
        >
          {detail}
        </AppText>
        <Button
          variant="text"
          size="small"
          label="Choose"
          accessibilityLabel={`Choose a ${name} workout`}
          onPress={onChoose}
          style={styles.choose}
        />
      </View>
    </Card>
  );
}

// The Workout in progress, in Next up's place and in the Workout bar's colour
// (the bar isn't on Today), laid out like the Done card. Tapping it returns
// to the Workout.
type InProgressProps = {
  // Its name, or its day when it's backfilled.
  title: string;
  // How many Sets are logged.
  sets: string;
  onPress: () => void;
};

function InProgress({ title, sets, onPress }: InProgressProps) {
  const { colors } = useAppTheme();
  const { content } = cardColors(colors, 'inProgress');

  return (
    <Card
      tone="inProgress"
      prominent
      onPress={onPress}
      accessibilityHint="Returns to the workout in progress"
      style={styles.lead}
    >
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
        <AppText variant="bodyMedium" numberOfLines={1} style={{ color: content }}>
          {sets}
        </AppText>
      </View>
      <Icon name="chevron_right" color={content} />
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
  // Far enough under Start that Choose's touch area doesn't reach it.
  detailLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.sm,
  },
  detail: {
    flex: 1,
  },
  // A text button's label is its edge, so it ends level with Start's edge
  // above. It adds no height to the line: its touch area reaches over the
  // card's padding and the line's space instead.
  choose: {
    marginRight: -space.lg,
    marginVertical: -(buttonHeight.small - type.bodyMedium.lineHeight) / 2,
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
