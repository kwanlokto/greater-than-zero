import { useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { useKeypadOpen } from '@/components/keypad';
import { restSecondsLeft } from '@/core/tracker';
import { tracker } from '@/database';
import { formatDuration } from '@/durations';
import { runOrAlert } from '@/run-or-alert';
import { maxFontScale, minTouch, space, useAppTheme } from '@/theme';
import { useNowUntil } from '@/use-now-until';

type Props = {
  workoutId: string;
  restEndsAt: Date | null;
};

// Counts down to the end of the current rest, asking the core for the time
// left on every tick, so it's right after the app has been in the background.
// It sits in the panel at the foot of the Workout, with the time large enough
// to read from the floor and the ±15 s buttons under a thumb. While the number
// keypad covers the panel, it's one slim line along the keypad's top edge.
export function RestTimer({ workoutId, restEndsAt }: Props) {
  const { colors } = useAppTheme();
  const now = useNowUntil(restEndsAt);
  const secondsLeft = restEndsAt ? restSecondsLeft(restEndsAt, new Date(now)) : 0;
  useSayingRestOver(restEndsAt !== null && secondsLeft <= 0);
  const slim = useKeypadOpen();
  const { width } = useWindowDimensions();
  if (!restEndsAt) return null;

  const move = async (seconds: number) => {
    await runOrAlert("Couldn't move the end of the rest", () =>
      tracker.moveRestEnd(workoutId, seconds),
    );
  };

  if (secondsLeft <= 0) {
    return (
      <View style={[styles.line, slim && styles.slim]}>
        <Icon name="check_circle" filled color={colors.tertiary} size={slim ? 20 : 24} />
        <AppText variant="titleMedium">Rest over</AppText>
      </View>
    );
  }

  if (slim) {
    return (
      <View style={[styles.line, styles.slim]}>
        {/* The time says it, to TalkBack. */}
        <AppText
          variant="titleMedium"
          tone="muted"
          importantForAccessibility="no"
          accessibilityElementsHidden
        >
          Rest
        </AppText>
        <AppText
          accessibilityLabel={`Rest ${formatDuration(secondsLeft)}`}
          variant="titleMedium"
          style={styles.time}
        >
          {formatDuration(secondsLeft)}
        </AppText>
      </View>
    );
  }

  // Between the panel's edges, what the ±15 s buttons and their gaps leave the
  // time. On the narrowest phones the buttons are slimmer, to leave it enough.
  const roomBeside = (button: number) => width - 2 * space.lg - 2 * (button + space.md);
  const button = roomBeside(moveWidth) >= timeWidth ? moveWidth : slimMoveWidth;
  const move15 = [styles.move, { width: button }];

  return (
    <View style={styles.bar}>
      <Button
        variant="tonal"
        label="−15 s"
        accessibilityLabel="−15 s rest"
        onPress={() => move(-15)}
        style={move15}
      />
      <View style={styles.reading}>
        <AppText variant="labelMedium" tone="muted">
          Rest
        </AppText>
        {/* Read when touched: as it changes every second, TalkBack would
            otherwise say it over everything else. */}
        <AppText
          accessibilityLabel={`Rest ${formatDuration(secondsLeft)}`}
          variant="displayMedium"
          numberOfLines={1}
          // It grows with the phone's font size only as far as the widest time
          // fits, so it's one size from the start of a rest to its end.
          maxFontSizeMultiplier={Math.min(
            maxFontScale,
            Math.max(1, roomBeside(button) / timeWidth),
          )}
          // Equal-width digits, so the time doesn't shift as it counts down.
          style={styles.time}
        >
          {formatDuration(secondsLeft)}
        </AppText>
      </View>
      <Button
        variant="tonal"
        label="+15 s"
        accessibilityLabel="+15 s rest"
        onPress={() => move(15)}
        style={move15}
      />
    </View>
  );
}

// How wide the ±15 s buttons are, whatever their labels, and on a phone too
// narrow for that beside the time.
const moveWidth = 84;
const slimMoveWidth = 64;
// How wide "00:00" is in displayMedium at the phone's normal font size, and 3
// more, as Android rounds a font size up to a whole pixel.
const timeWidth = 134;

// TalkBack says "Rest over" as the rest ends, while the Workout screen is
// open, a screen over it or not; not when it opens on a rest already over.
function useSayingRestOver(over: boolean) {
  const wasOver = useRef(over);
  useEffect(() => {
    if (over && !wasOver.current) AccessibilityInfo.announceForAccessibility('Rest over');
    wasOver.current = over;
  }, [over]);
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  // The label centred in all of its width.
  move: {
    paddingHorizontal: 0,
  },
  reading: {
    flex: 1,
    alignItems: 'center',
  },
  time: {
    fontVariant: ['tabular-nums'],
  },
  // One line across the panel: "Rest over", or the slim countdown.
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    minHeight: minTouch,
  },
  // One line, as short as its text.
  slim: {
    minHeight: 0,
  },
});
