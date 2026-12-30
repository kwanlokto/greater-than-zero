import { createContext, useContext, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { radius, ripple, space, useAppTheme } from '@/theme';
import { useGuardedPress } from '@/use-guarded-press';

// Whether a row is one of a ListGroup's, which gives it a container of its own.
const InGroup = createContext(false);

type RowProps = {
  title: string;
  // What's under the title: a line, cut after its second when it wraps, or a
  // line each for more than one, each wrapping as far as it needs.
  subtitle?: string | string[];
  // An icon in a tinted circle before the text.
  icon?: IconName;
  // Anything else before the text, in place of the icon.
  leading?: ReactNode;
  // Text at the far end, such as a value or a state.
  value?: string;
  valueTone?: 'muted' | 'primary';
  // The icon at the far end; a chevron when pressing the row opens something.
  trailingIcon?: IconName;
  trailingIconTone?: 'muted' | 'primary';
  // Anything else at the far end, in place of the icon.
  trailing?: ReactNode;
  // A button of the row's own, just before the far end, which stays: an edit
  // button beside a choice's radio, say.
  action?: ReactNode;
  // One of a list to choose one from: a radio button at the far end, filled
  // for the one that's chosen.
  selected?: boolean;
  // The one that's under way, such as the active Split: in the colour of the
  // Workout in progress. Say so in words too, as a section's title does, so the
  // colour isn't the only cue.
  highlighted?: boolean;
  onPress?: () => void | Promise<void>;
  // False when pressing it does something here rather than opening a screen,
  // so it gets no chevron.
  opens?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

// One line of a list: 56 high, or 72 with a line under its title and 88 with
// two. With onPress the whole row is the button, and a second tap while it
// works is ignored. In a ListGroup, or a GroupedRow, it's a tonal container; on
// its own it's plain, running the width of the screen.
export function ListRow({
  title,
  subtitle,
  icon,
  leading,
  value,
  valueTone = 'muted',
  trailingIcon,
  trailingIconTone = 'muted',
  trailing,
  action,
  selected,
  highlighted = false,
  onPress,
  opens = true,
  accessibilityLabel,
  accessibilityHint,
}: RowProps) {
  const { colors } = useAppTheme();
  const inGroup = useContext(InGroup);
  const { press, busy } = useGuardedPress(async () => {
    await onPress?.();
  });
  const choice = selected !== undefined;
  const radio = selected ? 'radio_button_checked' : 'radio_button_unchecked';
  const endIcon =
    trailingIcon ?? (choice ? radio : onPress && opens ? 'chevron_right' : undefined);
  const endTone = choice ? (selected ? 'primary' : 'muted') : trailingIconTone;
  // Everything on a highlighted row takes its container's own text colour.
  const onHighlight = highlighted ? { color: colors.onInProgress } : undefined;
  const subtitles = subtitle === undefined ? [] : [subtitle].flat();
  const look = [
    styles.row,
    subtitles.length > 0 && (subtitles.length > 1 ? styles.threeLines : styles.twoLines),
    inGroup && [styles.inGroup, { backgroundColor: colors.surfaceContainerLow }],
    highlighted && { backgroundColor: colors.inProgress },
  ];

  const content = (
    <>
      {leading}
      {icon && (
        <View style={[styles.icon, { backgroundColor: colors.secondaryContainer }]}>
          <Icon name={icon} color={colors.onSecondaryContainer} />
        </View>
      )}
      <View style={styles.text}>
        <AppText style={onHighlight}>{title}</AppText>
        {subtitles.map((line, index) => (
          <AppText
            key={index}
            variant="bodyMedium"
            tone="muted"
            numberOfLines={subtitles.length > 1 ? undefined : 2}
            style={onHighlight}
          >
            {line}
          </AppText>
        ))}
      </View>
      {value !== undefined && (
        <AppText variant="labelLarge" tone={valueTone} style={onHighlight}>
          {value}
        </AppText>
      )}
      {action}
      {trailing ??
        (endIcon && (
          <Icon
            name={endIcon}
            color={
              onHighlight?.color ??
              (endTone === 'primary' ? colors.primary : colors.onSurfaceVariant)
            }
          />
        ))}
    </>
  );

  if (!onPress) return <View style={look}>{content}</View>;

  return (
    <Pressable
      accessibilityRole={choice ? 'radio' : 'button'}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={choice ? { checked: selected, disabled: busy } : { disabled: busy }}
      disabled={busy}
      onPress={press}
      android_ripple={ripple(colors.onSurface)}
      style={look}
    >
      {content}
    </Pressable>
  );
}

type GroupProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

// Rows gathered into one group: each a container of its own, a sliver apart,
// with the group's outer corners rounded.
export function ListGroup({ children, style }: GroupProps) {
  return (
    <InGroup value>
      <View style={[styles.group, style]}>{children}</View>
    </InGroup>
  );
}

type GroupedRowProps = {
  // Whether it's the first or the last of its group.
  first: boolean;
  last: boolean;
  children: ReactNode;
};

// A row of a group drawn a row at a time, in a list too long to draw whole:
// together they look as a ListGroup does.
export function GroupedRow({ first, last, children }: GroupedRowProps) {
  return (
    <InGroup value>
      <View
        // Kept a view of its own, as a search can make a row its group's first
        // or last: Android can leave out corners that come later.
        collapsable={false}
        style={[
          styles.grouped,
          first ? styles.firstInGroup : styles.nextInGroup,
          last && styles.lastInGroup,
        ]}
      >
        {children}
      </View>
    </InGroup>
  );
}

// Between a group's rows.
const sliver = 2;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    minHeight: 56,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  twoLines: {
    minHeight: 72,
  },
  threeLines: {
    minHeight: 88,
  },
  inGroup: {
    borderRadius: radius.xs,
    overflow: 'hidden',
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
  },
  group: {
    gap: sliver,
    borderRadius: radius.xl,
    overflow: 'hidden',
  },
  grouped: {
    overflow: 'hidden',
  },
  firstInGroup: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  nextInGroup: {
    marginTop: sliver,
  },
  lastInGroup: {
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
});
