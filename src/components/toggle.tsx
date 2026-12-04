import { Pressable, StyleSheet, View } from 'react-native';

import { useAppTheme } from '@/theme';

type Props = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
};

// An on/off switch, as Material draws it: off, a small handle in an outlined
// track; on, a larger one in a track filled with the accent.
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
      <View
        style={
          value
            ? [styles.handleOn, { backgroundColor: colors.onPrimary }]
            : [styles.handleOff, { backgroundColor: colors.outline }]
        }
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: 52,
    height: 32,
    borderWidth: 2,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  on: {
    alignItems: 'flex-end',
  },
  handleOff: {
    width: 16,
    height: 16,
    borderRadius: 8,
    marginHorizontal: 4,
  },
  handleOn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    marginHorizontal: 2,
  },
});
