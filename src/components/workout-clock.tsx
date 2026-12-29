import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ScrollingText } from '@/components/scrolling-text';
import type { Workout } from '@/core/tracker';
import { space, useAppTheme } from '@/theme';
import { useCountingUp } from '@/use-counting-up';
import { workoutElapsed } from '@/workout-labels';

// How long the Workout in progress has run, counting up, in the Workout
// screen's bar under its title. Nothing for a backfilled one, whose times are
// only when it was typed in. It draws itself again every second, and not the
// screen under it.
export function WorkoutClock({ workout }: { workout: Workout }) {
  const { colors } = useAppTheme();
  const now = useCountingUp(workout.isBackfilled ? null : workout.startedAt);
  const elapsed = workoutElapsed(workout, now);
  if (!elapsed) return null;

  return (
    // Not touched itself: a touch goes through it to the title above, whose
    // touch area reaches down over it.
    <View pointerEvents="none" style={styles.line}>
      <Icon name="timer" size={18} color={colors.onSurfaceVariant} />
      {/* Read when touched: TalkBack doesn't say it every second. */}
      <ScrollingText
        variant="labelLarge"
        tone="muted"
        on={colors.surface}
        accessibilityLabel={`Workout time ${elapsed}`}
        // Equal-width digits, so the time doesn't shift as it counts.
        style={styles.time}
      >
        {elapsed}
      </ScrollingText>
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  time: {
    fontVariant: ['tabular-nums'],
  },
});
