import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { alpha, busyOpacity, minTouch, useAppTheme } from '@/theme';
import { useGuardedPress } from '@/use-guarded-press';

type Props = {
  icon: IconName;
  // What it does, for screen readers.
  label: string;
  disabled?: boolean;
  // default: an icon in a bar. muted: one in a row or a card. danger: one
  // that's about to lose something.
  tone?: 'default' | 'muted' | 'primary' | 'danger';
  // A tinted circle behind the icon, for one that should stand out.
  tonal?: boolean;
  size?: number;
  onPress: () => void | Promise<unknown>;
  style?: StyleProp<ViewStyle>;
};

// A button that's just an icon: 48 square to the touch, around a 40 circle.
export function IconButton({
  icon,
  label,
  disabled = false,
  tone = 'default',
  tonal = false,
  size = 24,
  onPress,
  style,
}: Props) {
  const { colors } = useAppTheme();
  // A double tap moves a row one place, not two.
  const { press, busy } = useGuardedPress(async () => {
    await onPress();
  });
  const inactive = disabled || busy;
  const danger = tone === 'danger';
  const toneColor = tonal
    ? danger
      ? colors.onErrorContainer
      : colors.onSecondaryContainer
    : danger
      ? colors.error
      : tone === 'primary'
        ? colors.primary
        : tone === 'muted'
          ? colors.onSurfaceVariant
          : colors.onSurface;
  // Disabled, as Material greys any control: its icon at 38% and its circle at
  // 12% of the text colour.
  const color = disabled ? alpha(colors.onSurface, 0.38) : toneColor;
  const container = !tonal
    ? 'transparent'
    : disabled
      ? alpha(colors.onSurface, 0.12)
      : danger
        ? colors.errorContainer
        : colors.secondaryContainer;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive }}
      disabled={inactive}
      onPress={press}
      android_ripple={{ color: alpha(toneColor, 0.12), borderless: true, radius: circle / 2 }}
      style={[styles.button, busy && styles.busy, style]}
    >
      <View style={[styles.circle, { backgroundColor: container }]}>
        <Icon name={icon} size={size} color={color} />
      </View>
    </Pressable>
  );
}

const circle = 40;

const styles = StyleSheet.create({
  button: {
    width: minTouch,
    height: minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circle: {
    width: circle,
    height: circle,
    borderRadius: circle / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  busy: {
    opacity: busyOpacity,
  },
});
