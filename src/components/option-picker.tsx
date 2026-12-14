import { Pressable, StyleSheet, Text, View } from 'react-native';

import { maxFontScale, minTouch, radius, ripple, space, type, useAppTheme } from '@/theme';

type Props<T extends string> = {
  options: readonly T[];
  labels: Record<T, string>;
  value?: T;
  onChange: (value: T) => void;
  // What a screen reader says for each choice, when the labels are short.
  accessibilityLabels?: Record<T, string>;
  // What the choice is about, for a screen reader.
  accessibilityLabel?: string;
  // Only as wide as its labels and drawn 32 high, to sit at the end of a list
  // row; still touched like 48.
  compact?: boolean;
};

// A handful of choices in one outlined pill, one of them chosen: Material's
// segmented button. The chosen one is filled; it carries no tick, which two
// long labels on a narrow phone have no room for.
export function OptionPicker<T extends string>({
  options,
  labels,
  accessibilityLabels,
  accessibilityLabel,
  value,
  onChange,
  compact = false,
}: Props<T>) {
  const { colors } = useAppTheme();

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[styles.track, { borderColor: colors.outline }]}
    >
      {options.map((option, index) => {
        const selected = option === value;
        const content = selected ? colors.onSecondaryContainer : colors.onSurface;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityLabel={accessibilityLabels?.[option]}
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(option)}
            hitSlop={{
              top: (minTouch - (compact ? compactHeight : height)) / 2,
              bottom: (minTouch - (compact ? compactHeight : height)) / 2,
            }}
            android_ripple={ripple(content)}
            style={[
              styles.option,
              compact ? styles.compact : styles.fill,
              index > 0 && [styles.divided, { borderLeftColor: colors.outline }],
              selected && { backgroundColor: colors.secondaryContainer },
            ]}
          >
            {/* A label a little too long for its share, at a large font
                size, shrinks to fit rather than losing its end. */}
            <Text
              maxFontSizeMultiplier={maxFontScale}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[type.labelLarge, styles.label, { color: content }]}
            >
              {labels[option]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Material's 40, or 32 at the end of a row. Either is touched like 48.
const height = 40;
const compactHeight = 32;

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  option: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: height,
    paddingHorizontal: space.md,
  },
  fill: {
    flex: 1,
  },
  // As wide as it's tall to the touch, for a short label such as "kg".
  compact: {
    minHeight: compactHeight,
    minWidth: minTouch,
  },
  divided: {
    borderLeftWidth: 1,
  },
  label: {
    flexShrink: 1,
    textAlign: 'center',
  },
});
