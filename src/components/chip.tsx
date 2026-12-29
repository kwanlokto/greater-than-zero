import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { disabledTint, tintFor } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { ScrollingText } from '@/components/scrolling-text';
import { maxFontScale, minTouch, radius, ripple, space, type, useAppTheme } from '@/theme';

type Props = {
  label: string;
  selected: boolean;
  // Greyed as a button is, where it keeps its place but can't be chosen now.
  disabled?: boolean;
  onPress: () => void;
};

// How tall a chip is drawn. The room above and below it brings its touch
// area, and the distance between rows of chips, up to 48.
const height = 32;

// How much wider a chip is once chosen: its tick and the gap after it, less
// what the tick takes off the padding before it. A chip that shares its row
// leaves this room after it until then, so choosing it moves nothing.
const tickSize = 18;
export const chosenGrowth = tickSize + space.sm - (space.lg - space.sm);

// A small choice that's on or off, such as a filter: outlined, and filled
// with a tick once chosen.
export function Chip({ label, selected, disabled = false, onPress }: Props) {
  const { colors } = useAppTheme();
  const outlined = {
    container: 'transparent',
    content: colors.onSurfaceVariant,
    outline: colors.outlineVariant,
  };
  const { container, content, outline } = disabled
    ? disabledTint(colors, selected ? 'tonal' : 'outlined')
    : selected
      ? tintFor(colors, 'tonal', false)
      : outlined;

  return (
    <View style={styles.touch}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected, disabled }}
        disabled={disabled}
        hitSlop={{ top: (minTouch - height) / 2, bottom: (minTouch - height) / 2 }}
        onPress={onPress}
        android_ripple={ripple(content)}
        style={[
          styles.chip,
          selected && styles.selected,
          { backgroundColor: container, borderColor: outline },
        ]}
      >
        {selected && <Icon name="check" size={tickSize} color={content} />}
        <Text maxFontSizeMultiplier={maxFontScale} style={[type.labelLarge, { color: content }]}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

type AssistProps = {
  label: string;
  // Leads the label: in the accent on an outlined chip, in the chip's own
  // colour on a filled one.
  icon: IconName;
  // Filled in the colour of what's done, for good news such as "Ready to go
  // heavier"; outlined otherwise.
  done?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  onPress: () => void;
  // Its place in a row, such as how much of it it may take.
  style?: StyleProp<ViewStyle>;
};

// A chip that opens something rather than choosing: Material's assist chip,
// with a chevron saying it opens. Its label stays on one line, which scrolls
// when the row is too narrow for it.
export function AssistChip({
  label,
  icon,
  done = false,
  accessibilityLabel,
  accessibilityHint,
  onPress,
  style,
}: AssistProps) {
  const { colors } = useAppTheme();
  const content = done ? colors.onTertiaryContainer : colors.onSurface;
  const reach = (minTouch - height) / 2;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      hitSlop={{ top: reach, bottom: reach }}
      onPress={onPress}
      android_ripple={ripple(content)}
      style={[
        styles.chip,
        styles.assist,
        done
          ? { backgroundColor: colors.tertiaryContainer, borderColor: 'transparent' }
          : { borderColor: colors.outlineVariant },
        style,
      ]}
    >
      <Icon name={icon} size={18} color={done ? content : colors.primary} />
      <ScrollingText
        variant="labelLarge"
        // Outlined, it shows the card it's on.
        on={done ? colors.tertiaryContainer : colors.surfaceContainerLow}
        lineStyle={styles.assistLabel}
        style={{ color: content }}
      >
        {label}
      </ScrollingText>
      <Icon name="chevron_right" size={18} color={done ? content : colors.onSurfaceVariant} />
    </Pressable>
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
    paddingLeft: space.sm,
  },
  // An icon at each end, each 8 from the edge.
  assist: {
    paddingHorizontal: space.sm,
  },
  assistLabel: {
    flexShrink: 1,
  },
});
