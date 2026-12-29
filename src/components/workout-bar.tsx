import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ScrollingText } from '@/components/scrolling-text';
import { radius, ripple, space, useAppTheme } from '@/theme';
import { useCountingUp } from '@/use-counting-up';
import { useWorkoutInProgress } from '@/use-workout-in-progress';
import { backfillTitle, inProgressLine, workoutName } from '@/workout-labels';

// Shown on the tabs but Today while a Workout is in progress (see
// showsWorkoutBar); tapping it returns there. Under its name, how long it
// has run, counting up, and what's logged.
// In the colour of what's under way, as Today's In progress card is.
export function WorkoutBar() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const workout = useWorkoutInProgress();
  const now = useCountingUp(workout && !workout.isBackfilled ? workout.startedAt : null);

  if (!workout) return null;

  return (
    <View style={styles.frame}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Return to workout in progress"
        // navigate, not push, so a double tap can't open the Workout twice.
        onPress={() => router.navigate('/workout')}
        android_ripple={ripple(colors.onInProgress)}
        style={[styles.bar, { backgroundColor: colors.inProgress }]}
      >
        <Icon name="fitness_center" color={colors.onInProgress} />
        <View style={styles.text}>
          <ScrollingText
            variant="titleSmall"
            on={colors.inProgress}
            // In the middle, so a backfilled one's day isn't what's cut.
            ellipsizeMode="middle"
            style={{ color: colors.onInProgress }}
          >
            {backfillTitle(workout) ?? `${workoutName(workout)} in progress`}
          </ScrollingText>
          <ScrollingText
            variant="bodySmall"
            on={colors.inProgress}
            // Equal-width digits, so the line doesn't shift as the time counts.
            style={[styles.counting, { color: colors.onInProgress }]}
          >
            {inProgressLine(workout, now)}
          </ScrollingText>
        </View>
        <Icon name="keyboard_arrow_up" color={colors.onInProgress} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  // In line with the content above it.
  frame: {
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    minHeight: 60,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  text: {
    flex: 1,
  },
  counting: {
    fontVariant: ['tabular-nums'],
  },
});
