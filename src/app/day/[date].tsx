import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { IconButton } from '@/components/icon-button';
import { MealCard } from '@/components/meal-card';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { WorkoutCard } from '@/components/workout-card';
import {
  addDays,
  canAddWorkoutOn,
  formatWeight,
  isLocalDate,
  relativeToToday,
} from '@/core/tracker';
import { tracker } from '@/database';
import { formatLocalDateWithWeekday, formatTimeOfDay } from '@/dates';
import { runOrAlert } from '@/run-or-alert';
import { space } from '@/theme';
import { useToday } from '@/use-today';
import { useAllLoaded, useTrackerQuery } from '@/use-tracker-query';
import { useWorkoutInProgress } from '@/use-workout-in-progress';

// What was recorded on one local date, opened from the History calendar: a
// section for each kind of record. Arrows in the bar step a day either way.
export default function DayScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const router = useRouter();
  const today = useToday();
  const day = useTrackerQuery(() => tracker.getDay(date), [date]);
  const workoutInProgress = useWorkoutInProgress();
  // Drawn once both have loaded: whether a Workout is in progress decides
  // what's under Workouts, and arriving late it would push Meals down.
  const ready = useAllLoaded([day, workoutInProgress]);

  // The calendar only opens real dates, but a link can name any.
  if (!isLocalDate(date)) {
    return (
      <Screen>
        <EmptyState icon="help" title="No such date." />
      </Screen>
    );
  }

  const canAdd = canAddWorkoutOn(date, today);

  async function addWorkout() {
    if (
      await runOrAlert("Couldn't add a workout", () => tracker.startWorkout({ localDate: date }))
    ) {
      router.push('/workout');
    }
  }

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: formatLocalDateWithWeekday(date),
          headerRight: () => (
            <View style={styles.stepper}>
              <IconButton
                icon="chevron_left"
                label="Day before"
                tone="muted"
                onPress={() => router.setParams({ date: addDays(date, -1) })}
              />
              <IconButton
                icon="chevron_right"
                label="Day after"
                tone="muted"
                // Nothing's recorded ahead of today.
                disabled={relativeToToday(date, today) !== 'past'}
                onPress={() => router.setParams({ date: addDays(date, 1) })}
              />
            </View>
          ),
        }}
      />
      {ready && day && (
        <Section title="Workouts">
          {day.workouts.length === 0 && <Note>No workouts.</Note>}
          {day.workouts.map(workout => (
            <WorkoutCard
              key={workout.id}
              workout={workout}
              // navigate, not push, so a double tap can't open it twice.
              onPress={() =>
                router.navigate({ pathname: '/workout/[id]', params: { id: workout.id } })
              }
            />
          ))}
          {canAdd && workoutInProgress === null && (
            <Button variant="outlined" icon="add" label="Add workout" onPress={addWorkout} />
          )}
          {/* One Workout at a time, so a backfill waits for the one in progress.
              The Workout bar is on the tabs, so this is the way back to it. */}
          {canAdd && workoutInProgress && (
            <Card>
              <AppText variant="bodyMedium" tone="muted">
                Finish the workout in progress to add one to this day.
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
        </Section>
      )}
      {ready && day && (
        <Section title="Meals">
          {day.meals.length === 0 && <Note>No meals.</Note>}
          {day.meals.map(meal => (
            <MealCard
              key={meal.id}
              meal={meal}
              onPress={() => router.navigate({ pathname: '/meals/[id]', params: { id: meal.id } })}
            />
          ))}
        </Section>
      )}
      {ready && day && (
        <Section title="Weigh-in">
          {day.weighIn ? (
            <Card style={styles.weighIn}>
              <AppText variant="headlineSmall">{formatWeight(day.weighIn.displayWeight)}</AppText>
              <AppText variant="bodyMedium" tone="muted">
                at {formatTimeOfDay(day.weighIn.weighedAt)}
              </AppText>
            </Card>
          ) : (
            <Note>No weigh-in.</Note>
          )}
        </Section>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stepper: {
    flexDirection: 'row',
  },
  weighIn: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space.sm,
  },
});
