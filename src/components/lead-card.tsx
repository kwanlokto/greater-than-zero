import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, cardColors } from '@/components/card';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon-paths';
import { ScrollingText } from '@/components/scrolling-text';
import { space, useAppTheme } from '@/theme';

// Where the Workout the card stands for is: not started (Next up, or a way to
// start one), in progress, or done. Each has its status colour (see
// palette.ts) and its icon, so the colour is never the only cue.
export type LeadStatus = 'notStarted' | 'inProgress' | 'done';

const icons: Record<LeadStatus, IconName> = {
  notStarted: 'radio_button_unchecked',
  inProgress: 'timer',
  done: 'check_circle',
};

type Props = {
  status: LeadStatus;
  // The word beside the icon: "Next up", "In progress", "Done".
  label: string;
  title: string;
  // One line, which scrolls when it's too long: the first part is what
  // matters most.
  detail: string;
  // At the right of the label and the title, such as Start or the trash icon
  // that discards.
  action?: ReactNode;
  onPress: () => void;
  accessibilityHint: string;
};

// The card Today leads with, whatever it shows: always the same shape and the
// same height, three lines each kept to one, so the screen doesn't move as a
// Workout starts and finishes, and fits without scrolling. Only the words and
// the status colour change. Tapping it anywhere but its action opens what the
// chevron at the end of the last line says it does.
export function LeadCard({
  status,
  label,
  title,
  detail,
  action,
  onPress,
  accessibilityHint,
}: Props) {
  const { colors } = useAppTheme();
  const { container, content } = cardColors(colors, status);

  return (
    <Card tone={status} prominent onPress={onPress} accessibilityHint={accessibilityHint}>
      <View style={styles.top}>
        <View style={styles.grow}>
          <View style={styles.label}>
            <Icon name={icons[status]} filled={status === 'done'} size={18} color={content} />
            <ScrollingText
              variant="labelLarge"
              on={container}
              lineStyle={styles.grow}
              style={{ color: content }}
            >
              {label}
            </ScrollingText>
          </View>
          <ScrollingText
            variant="headlineSmall"
            on={container}
            // In the middle, so a backfilled Workout's day isn't what's cut.
            ellipsizeMode="middle"
            style={{ color: content }}
          >
            {title}
          </ScrollingText>
        </View>
        {action}
      </View>
      <View style={styles.detail}>
        <ScrollingText
          variant="bodyMedium"
          on={container}
          lineStyle={styles.grow}
          style={[styles.digits, { color: content }]}
        >
          {detail}
        </ScrollingText>
        <Icon name="chevron_right" color={content} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
  },
  grow: {
    flex: 1,
  },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  // Equal-width digits, so the In progress card's line doesn't shift as its
  // time counts up.
  digits: {
    fontVariant: ['tabular-nums'],
  },
  detail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
});
