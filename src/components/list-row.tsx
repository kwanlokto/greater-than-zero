import { createContext, useContext, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { alpha, radius, space, useAppTheme } from '@/theme';
import { useGuardedPress } from '@/use-guarded-press';

// Whether a row is one of a ListGroup's, which gives it a container of its own.
const InGroup = createContext(false);

type RowProps = {
  title: string;
  subtitle?: string;
  // On a row that moves under a finger: the title and the subtitle are each
  // kept to one line, shrunk a little to fit first, so rows keep their
  // heights as they swap (ADR 0004's amendment).
  oneLine?: boolean;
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
  onPress?: () => void | Promise<void>;
  // False when pressing it does something here rather than opening a screen,
  // so it gets no chevron.
  opens?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

// One line of a list: 56 high, or 72 with a line under its title. With
// onPress the whole row is the button, and a second tap while it works is
// ignored. In a ListGroup it's a tonal container; on its own it's plain, for a
// long list that runs the width of the screen.
export function ListRow({
  title,
  subtitle,
  oneLine = false,
  icon,
  leading,
  value,
  valueTone = 'muted',
  trailingIcon,
  trailingIconTone = 'muted',
  trailing,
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
  const endIcon = trailingIcon ?? (onPress && opens ? 'chevron_right' : undefined);
  const look = [
    styles.row,
    subtitle !== undefined && styles.twoLines,
    inGroup && [styles.inGroup, { backgroundColor: colors.surfaceContainerLow }],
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
        <AppText
          numberOfLines={oneLine ? 1 : undefined}
          adjustsFontSizeToFit={oneLine}
          minimumFontScale={0.8}
        >
          {title}
        </AppText>
        {subtitle !== undefined && (
          <AppText
            variant="bodyMedium"
            tone="muted"
            numberOfLines={oneLine ? 1 : 2}
            adjustsFontSizeToFit={oneLine}
            minimumFontScale={0.8}
          >
            {subtitle}
          </AppText>
        )}
      </View>
      {value !== undefined && (
        <AppText variant="labelLarge" tone={valueTone}>
          {value}
        </AppText>
      )}
      {trailing ??
        (endIcon && (
          <Icon
            name={endIcon}
            color={trailingIconTone === 'primary' ? colors.primary : colors.onSurfaceVariant}
          />
        ))}
    </>
  );

  if (!onPress) return <View style={look}>{content}</View>;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={press}
      android_ripple={{ color: alpha(colors.onSurface, 0.12) }}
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
    gap: 2,
    borderRadius: radius.xl,
    overflow: 'hidden',
  },
});
