import {
  type Insets,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import {
  alpha,
  busyOpacity,
  buttonHeight,
  maxFontScale,
  minTouch,
  radius,
  ripple,
  space,
  type,
  useAppTheme,
  type Palette,
} from '@/theme';
import { useGuardedPress } from '@/use-guarded-press';

type Variant = 'filled' | 'tonal' | 'neutral' | 'outlined' | 'text';
type Size = 'large' | 'medium' | 'small';

type Props = {
  label: string;
  onPress: () => void | Promise<void>;
  // filled: the screen's main action. tonal: a quieter filled button.
  // neutral: the one a screen adds with, as the floating button is: grey, so it
  // isn't taken for what's in progress.
  // outlined: an alternative beside it. text: just its label.
  variant?: Variant;
  // In the warning colour, for actions like deleting.
  destructive?: boolean;
  // large: what a screen or form is for; a long label, such as one naming an
  // Exercise, takes more lines rather than being cut short. medium: an action
  // beside it. small: one in a bar, a card or a section's title. One beside a
  // text box is as tall as the box: large, or medium by a compact one.
  size?: Size;
  icon?: IconName;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  // Extra touch area, on every side or on the sides given, for one drawn
  // smaller than 48 high.
  hitSlop?: number | Insets;
  // A small button's padding at the sides, whatever its size: ButtonGroup's, as
  // its buttons are widened to fill the row anyway, so two fit on a narrow phone.
  snug?: boolean;
  style?: StyleProp<ViewStyle>;
};

type Tint = { container: string; content: string; outline: string };

// A button's colours, by its variant: shared with the floating button and the
// number keypad's keys.
export function tintFor(colors: Palette, variant: Variant, destructive: boolean): Tint {
  switch (variant) {
    case 'filled':
      return destructive
        ? { container: colors.error, content: colors.onError, outline: 'transparent' }
        : { container: colors.primary, content: colors.onPrimary, outline: 'transparent' };
    case 'tonal':
      return destructive
        ? {
            container: colors.errorContainer,
            content: colors.onErrorContainer,
            outline: 'transparent',
          }
        : {
            container: colors.secondaryContainer,
            content: colors.onSecondaryContainer,
            outline: 'transparent',
          };
    case 'neutral':
      return {
        container: colors.surfaceContainerHighest,
        content: destructive ? colors.error : colors.primary,
        outline: 'transparent',
      };
    case 'outlined':
      return {
        container: 'transparent',
        content: destructive ? colors.error : colors.primary,
        outline: colors.outlineVariant,
      };
    case 'text':
      return {
        container: 'transparent',
        content: destructive ? colors.error : colors.primary,
        outline: 'transparent',
      };
  }
}

// One that can't be pressed: its text at 38% of the text colour, on 12% of it
// where the button is filled.
export function disabledTint(colors: Palette, variant: Variant): Tint {
  const faint = alpha(colors.onSurface, 0.12);
  const isFilled = variant === 'filled' || variant === 'tonal' || variant === 'neutral';
  return {
    container: isFilled ? faint : 'transparent',
    content: alpha(colors.onSurface, 0.38),
    outline: variant === 'outlined' ? faint : 'transparent',
  };
}

// The app's button, a pill. Every size is at least 48 high to the touch, and
// a second tap while its work is still running is ignored.
export function Button({
  label,
  onPress,
  variant = 'filled',
  destructive = false,
  size = 'medium',
  icon,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  hitSlop,
  snug = false,
  style,
}: Props) {
  const { colors } = useAppTheme();
  const { press, busy } = useGuardedPress(onPress);
  const tint = disabled ? disabledTint(colors, variant) : tintFor(colors, variant, destructive);
  const shape = sizes[size];
  const sides = snug ? sizes.small : shape;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || busy }}
      disabled={disabled || busy}
      // The small size is 40 high; this brings its touch area up to 48.
      hitSlop={hitSlop ?? (size === 'small' ? smallSlop : undefined)}
      onPress={press}
      android_ripple={ripple(tint.content)}
      style={[
        styles.button,
        shape.button,
        snug && { paddingHorizontal: sizes.small.button.paddingHorizontal },
        // An icon sits closer to the edge than a label does.
        icon && { paddingLeft: sides.iconInset },
        { backgroundColor: tint.container, borderColor: tint.outline },
        busy && styles.busy,
        style,
      ]}
    >
      {icon && <Icon name={icon} size={shape.icon} color={tint.content} />}
      <Text
        maxFontSizeMultiplier={maxFontScale}
        numberOfLines={size === 'large' ? undefined : 1}
        // Lines of about the same length, rather than a last word on its own.
        textBreakStrategy="balanced"
        style={[shape.label, styles.label, { color: tint.content }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

// A small button's touch reaches 48 above and below what's drawn.
const smallReach = (minTouch - buttonHeight.small) / 2;
const smallSlop = { top: smallReach, bottom: smallReach };

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  label: {
    flexShrink: 1,
    textAlign: 'center',
  },
  // Its work is still running.
  busy: {
    opacity: busyOpacity,
  },
});

// Each size's measures. The floating button takes the large one's.
export const sizes: Record<
  Size,
  { button: ViewStyle; label: TextStyle; icon: number; iconInset: number }
> = {
  large: {
    button: {
      minHeight: buttonHeight.large,
      paddingHorizontal: space.xl,
      // Shows only once the label takes a second line.
      paddingVertical: space.sm,
    },
    label: type.titleMedium,
    icon: 24,
    iconInset: space.lg,
  },
  medium: {
    button: { minHeight: buttonHeight.medium, paddingHorizontal: space.xl },
    label: type.labelLarge,
    icon: 20,
    iconInset: space.lg,
  },
  small: {
    button: { minHeight: buttonHeight.small, paddingHorizontal: space.lg },
    label: type.labelLarge,
    icon: 18,
    iconInset: space.md,
  },
};
