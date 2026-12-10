import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { alpha, maxFontScale, radius, space, type, useAppTheme } from '@/theme';
import { useWorkoutInProgress } from '@/use-workout-in-progress';
import { backfillTitle, loggedSetCount, workoutName } from '@/workout-labels';

// Shown on the tabs but Today while a Workout is in progress (see
// showsWorkoutBar); tapping it returns there.
// It's the one bar in the accent itself, so it's never missed.
export function WorkoutBar() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const workout = useWorkoutInProgress();

  if (!workout) return null;

  const setCount = workout.entries.reduce((count, entry) => count + entry.sets.length, 0);

  return (
    <View style={styles.frame}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Return to workout in progress"
        // navigate, not push, so a double tap can't open the Workout twice.
        onPress={() => router.navigate('/workout')}
        android_ripple={{ color: alpha(colors.onPrimary, 0.12) }}
        style={[styles.bar, { backgroundColor: colors.primary }]}
      >
        <Icon name="fitness_center" color={colors.onPrimary} />
        <View style={styles.text}>
          <Text
            maxFontSizeMultiplier={maxFontScale}
            numberOfLines={1}
            style={[type.titleSmall, { color: colors.onPrimary }]}
          >
            {backfillTitle(workout) ?? `${workoutName(workout)} in progress`}
          </Text>
          <Text
            maxFontSizeMultiplier={maxFontScale}
            style={[type.bodySmall, { color: colors.onPrimary }]}
          >
            {loggedSetCount(setCount)}
          </Text>
        </View>
        <Icon name="keyboard_arrow_up" color={colors.onPrimary} />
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
});
