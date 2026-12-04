import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { alpha, maxFontScale, minTouch, radius, space, type, useAppTheme } from '@/theme';

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
};

// How tall a chip is drawn. The room above and below it brings its touch
// area, and the distance between rows of chips, up to 48.
const height = 32;

// A small choice that's on or off, such as a filter: outlined, and filled
// with a tick once chosen.
export function Chip({ label, selected, onPress }: Props) {
  const { colors } = useAppTheme();
  const content = selected ? colors.onSecondaryContainer : colors.onSurfaceVariant;

  return (
    <View style={styles.touch}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        hitSlop={{ top: (minTouch - height) / 2, bottom: (minTouch - height) / 2 }}
        onPress={onPress}
        android_ripple={{ color: alpha(content, 0.12) }}
        style={[
          styles.chip,
          selected
            ? [styles.selected, { backgroundColor: colors.secondaryContainer }]
            : { borderColor: colors.outlineVariant },
        ]}
      >
        {selected && <Icon name="check" size={18} color={content} />}
        <Text maxFontSizeMultiplier={maxFontScale} style={[type.labelLarge, { color: content }]}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  touch: {
    paddingVertical: (minTouch - height) / 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: height,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: space.lg,
    overflow: 'hidden',
  },
  // The tick sits closer to the edge than a label does.
  selected: {
    borderColor: 'transparent',
    paddingLeft: space.sm,
  },
});
