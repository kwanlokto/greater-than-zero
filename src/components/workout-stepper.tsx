import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScrollingText } from '@/components/scrolling-text';
import { buttonHeight, progressThickness, radius, space, useAppTheme, type Palette } from '@/theme';
import type { Step } from '@/workout-pages';

type Props = {
  // One for each of the Workout's Exercises, in its order (see workoutPages).
  steps: Step[];
  // Under the bar: where the lifter is, e.g. "Exercise 3 of 6".
  line: string;
  // At the end of the line, e.g. Do another first.
  action?: ReactNode;
  // Turn the page, as a swipe does, for TalkBack and Switch Access, which
  // can't swipe: the line is adjustable, up a page or down. Each is left out
  // where there's no page that way, or while a block's clock holds the page
  // from others (`held`, which says so).
  onBack?: () => void;
  onForward?: () => void;
  held?: boolean;
};

function stepColor(colors: Palette, step: Step): string {
  switch (step) {
    case 'done':
      return colors.tertiary;
    case 'here':
      return colors.inProgressSolid;
    default:
      return colors.notStarted;
  }
}

// How far into the Workout the lifter is, at the top of its screen: a bar
// drawn as Material's linear progress indicator, in one segment for each
// Exercise in the status colours (see palette.ts): green once it's done, blue
// for the one on screen, and slate while it's to do. Under it, the same in words.
export function WorkoutStepper({ steps, line, action, onBack, onForward, held = false }: Props) {
  const { colors } = useAppTheme();
  const turns = [
    ...(onForward ? [{ name: 'increment', label: 'Next exercise' }] : []),
    ...(onBack ? [{ name: 'decrement', label: 'Previous exercise' }] : []),
  ];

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
        {/* Said again once a turn lands, as the page under it changes. */}
        <ScrollingText
          variant="labelLarge"
          tone="muted"
          on={colors.surface}
          accessibilityRole={turns.length > 0 || held ? 'adjustable' : undefined}
          accessibilityValue={{ text: line }}
          accessibilityLiveRegion="polite"
          accessibilityActions={turns}
          onAccessibilityAction={({ nativeEvent }) =>
            nativeEvent.actionName === 'increment' ? onForward?.() : onBack?.()
          }
          accessibilityHint={held ? 'Pause the block to move to another exercise' : undefined}
          lineStyle={styles.line}
        >
          {line}
        </ScrollingText>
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
