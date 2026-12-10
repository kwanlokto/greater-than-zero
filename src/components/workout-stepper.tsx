import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { buttonHeight, progressThickness, radius, space, useAppTheme, type Palette } from '@/theme';
import type { Step } from '@/workout-pages';

type Props = {
  // One for each of the Workout's Exercises, in its order (see workoutPages).
  steps: Step[];
  // Under the bar: where the lifter is, e.g. "Exercise 3 of 6".
  line: string;
  // At the end of the line, e.g. Switch exercise.
  action?: ReactNode;
};

function stepColor(colors: Palette, step: Step): string {
  switch (step) {
    case 'done':
      return colors.tertiary;
    case 'here':
      return colors.primary;
    default:
      return colors.outlineVariant;
  }
}

// How far into the Workout the lifter is, at the top of its screen: a bar
// drawn as Material's linear progress indicator, in one segment for each
// Exercise, green once it's done, in the accent for the one on screen, and in
// an outline's colour while it's to do. Under it, the same in words.
export function WorkoutStepper({ steps, line, action }: Props) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.stepper}>
      {/* The line says it for TalkBack. */}
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={styles.bar}
      >
        {steps.map((step, index) => (
          <View
            key={index}
            style={[styles.segment, { backgroundColor: stepColor(colors, step) }]}
          />
        ))}
      </View>
      {/* As tall with its action as without, so the action's coming and
          going moves nothing under it. */}
      <View style={styles.row}>
        <AppText variant="labelLarge" tone="muted" numberOfLines={1} style={styles.line}>
          {line}
        </AppText>
        {action}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stepper: {
    gap: space.sm,
  },
  bar: {
    flexDirection: 'row',
    gap: space.xs,
  },
  segment: {
    flex: 1,
    height: progressThickness,
    borderRadius: radius.full,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    minHeight: buttonHeight.small,
  },
  line: {
    flexShrink: 1,
  },
});
