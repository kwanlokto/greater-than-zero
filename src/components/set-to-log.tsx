import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { ProblemLine } from '@/components/problem-line';
import { SetFields } from '@/components/set-fields';
import { tracker } from '@/database';
import { runOrAlert } from '@/run-or-alert';
import { buttonHeight, radius, space, type, useAppTheme } from '@/theme';

type SetBadgeProps = {
  // done: a logged Set. planned: one still to do. new: the row for another.
  kind: 'done' | 'planned' | 'new';
  // Its number among the working Sets, or W for a warm-up.
  label: string;
};

// The mark at the start of each Set's row, lining the rows up: outlined until
// the Set is logged, then filled in the colour of what's done.
export function SetBadge({ kind, label }: SetBadgeProps) {
  const { colors } = useAppTheme();
  const done = kind === 'done';

  return (
    <View
      importantForAccessibility={kind === 'new' ? 'no-hide-descendants' : 'auto'}
      accessibilityElementsHidden={kind === 'new'}
      style={[
        styles.badge,
        done
          ? { backgroundColor: colors.tertiaryContainer, borderColor: 'transparent' }
          : { borderColor: colors.outlineVariant },
      ]}
    >
      <AppText
        variant="labelLarge"
        style={{ color: done ? colors.onTertiaryContainer : colors.onSurfaceVariant }}
      >
        {label}
      </AppText>
    </View>
  );
}

type SetHeadingProps = {
  heading: string;
  // done: that the planned Sets are all logged, in green with its tick.
  look?: 'plain' | 'muted' | 'done';
  // Why the row under it can't be logged yet, said in the heading's place
  // while it holds, so nothing under the row moves as the lifter types.
  problem?: string;
  // At the line's end: a HeadingButton.
  beside?: ReactNode;
};

// What a row for a Set is, e.g. "Set 2 of 3", over its boxes. A problem is
// laid over the heading, which keeps its place unseen, so the line is as tall
// with either, at any font size.
export function SetHeading({ heading, look = 'plain', problem, beside }: SetHeadingProps) {
  return (
    <View style={styles.headingLine}>
      <SetHeadingText heading={heading} look={look} problem={problem} />
      {beside}
    </View>
  );
}

function SetHeadingText({ heading, look = 'plain', problem }: Omit<SetHeadingProps, 'beside'>) {
  const { colors } = useAppTheme();
  const done = look === 'done';

  return (
    <View style={styles.headingRoom}>
      <View
        importantForAccessibility={problem ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={problem !== undefined}
        style={[styles.heading, problem !== undefined && styles.unseen]}
      >
        {done && <Icon name="check_circle" filled size={18} color={colors.tertiary} />}
        <AppText
          variant="titleSmall"
          tone={done ? 'done' : look === 'muted' ? 'muted' : 'default'}
          numberOfLines={1}
          style={styles.headingText}
        >
          {heading}
        </AppText>
      </View>
      {problem !== undefined && (
        <View style={[StyleSheet.absoluteFill, styles.overHeading]}>
          <ProblemLine problem={problem} oneLine />
        </View>
      )}
    </View>
  );
}

type HeadingButtonProps = {
  icon: IconName;
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
};

// A small text button at the end of a Set's heading line, drawn into the
// line's own height so the line is as tall with it as without.
export function HeadingButton(props: HeadingButtonProps) {
  return (
    <View style={styles.headingButton}>
      <Button variant="text" size="small" {...props} />
    </View>
  );
}

type SetToLogRowProps = {
  kind: 'planned' | 'new';
  badge: string;
  fields: ComponentProps<typeof SetFields>;
  logLabel: string;
  disabled: boolean;
  onLog: () => void | Promise<void>;
};

// A Set to log: its mark, its boxes and Log, in one row.
export function SetToLogRow({ kind, badge, fields, logLabel, disabled, onLog }: SetToLogRowProps) {
  return (
    <View style={styles.inputs}>
      <SetBadge kind={kind} label={badge} />
      <SetFields {...fields} />
      <Button
        label="Log"
        accessibilityLabel={logLabel}
        disabled={disabled}
        onPress={onLog}
        style={styles.log}
      />
    </View>
  );
}

type RepeatLastSetProps = { entryId: string; style?: StyleProp<ViewStyle> };

// Logs the Exercise's last Set again, in one tap.
export function RepeatLastSet({ entryId, style }: RepeatLastSetProps) {
  return (
    <Button
      variant="text"
      size="small"
      icon="content_copy"
      label="Repeat last set"
      onPress={async () => {
        await runOrAlert("Couldn't copy the last Set", () => tracker.logSameAsLastSet(entryId));
      }}
      style={style}
    />
  );
}

// A tappable line with no shape of its own gets one for its ripple, reaching
// a little past its text on either side, so the ripple doesn't run right up to
// it, while the text stays where it was.
export const rippleRoom = {
  borderRadius: radius.sm,
  overflow: 'hidden',
  paddingHorizontal: space.sm,
  marginHorizontal: -space.sm,
} as const;

const styles = StyleSheet.create({
  headingLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  // A small button's height taken out of the line it sits in; its touch area
  // reaches past it, and the text button's own padding lines its label up
  // with the card's edge.
  headingButton: {
    marginVertical: -(buttonHeight.small - type.titleSmall.lineHeight) / 2,
    marginRight: -space.lg,
  },
  headingRoom: {
    flex: 1,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  headingText: {
    flexShrink: 1,
  },
  badge: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  log: {
    width: 68,
    paddingHorizontal: 0,
  },
  unseen: {
    opacity: 0,
  },
  overHeading: {
    justifyContent: 'center',
  },
});
