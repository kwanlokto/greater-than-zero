import { Pressable, StyleSheet, View } from 'react-native';

import { radius, useAppTheme } from '@/theme';

type Props = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
};

// An on/off switch, as Material draws it: off, a small handle in an outlined
// track; on, a larger one in a track filled with the accent. Pressed, the
// handle grows, staying centred where it is.
export function Toggle({ value, onValueChange, accessibilityLabel }: Props) {
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value }}
      // Drawn 32 high; touched like 48.
      hitSlop={8}
      onPress={() => onValueChange(!value)}
      style={[
        styles.track,
        value
          ? [styles.on, { backgroundColor: colors.primary, borderColor: colors.primary }]
          : { backgroundColor: colors.surfaceContainerHighest, borderColor: colors.outline },
      ]}
    >
      {({ pressed }) => (
        <View
          style={[
            pressed ? styles.handlePressed : value ? styles.handleOn : styles.handleOff,
            {
              backgroundColor: value
                ? pressed
                  ? colors.primaryContainer
                  : colors.onPrimary
                : pressed
                  ? colors.onSurfaceVariant
                  : colors.outline,
            },
          ]}
        />
      )}
    </Pressable>
  );
}

// Material's switch: a 52 × 32 track inside a 2 outline. Each handle's centre
// is 16 from its end of the track, whatever its size.
const styles = StyleSheet.create({
  track: {
    width: 52,
    height: 32,
    borderWidth: 2,
    borderRadius: radius.full,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  on: {
    alignItems: 'flex-end',
  },
  handleOff: {
    width: 16,
    height: 16,
    borderRadius: radius.full,
    marginHorizontal: 6,
  },
  handleOn: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    marginHorizontal: 2,
  },
  handlePressed: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
  },
});
