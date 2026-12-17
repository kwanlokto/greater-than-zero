import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { maxFontScale, radius, ripple, space, type, useAppTheme } from '@/theme';
import { useWorkoutInProgress } from '@/use-workout-in-progress';
import { backfillTitle, loggedSetsOf, workoutName } from '@/workout-labels';

// Shown on the tabs but Today while a Workout is in progress (see
// showsWorkoutBar); tapping it returns there.
// In the colour of what's under way, as Today's In progress card is.
export function WorkoutBar() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const workout = useWorkoutInProgress();

  if (!workout) return null;

  return (
    <View style={styles.frame}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Return to workout in progress"
        // navigate, not push, so a double tap can't open the Workout twice.
        onPress={() => router.navigate('/workout')}
        android_ripple={ripple(colors.onPrimaryContainer)}
        style={[styles.bar, { backgroundColor: colors.primaryContainer }]}
      >
        <Icon name="fitness_center" color={colors.onPrimaryContainer} />
        <View style={styles.text}>
          <Text
            maxFontSizeMultiplier={maxFontScale}
            numberOfLines={1}
            style={[type.titleSmall, { color: colors.onPrimaryContainer }]}
          >
            {backfillTitle(workout) ?? `${workoutName(workout)} in progress`}
          </Text>
          <Text
            maxFontSizeMultiplier={maxFontScale}
            style={[type.bodySmall, { color: colors.onPrimaryContainer }]}
          >
            {loggedSetsOf(workout)}
          </Text>
        </View>
        <Icon name="keyboard_arrow_up" color={colors.onPrimaryContainer} />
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
