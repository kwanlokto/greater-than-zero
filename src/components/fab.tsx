import { Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { sizes, tintFor } from '@/components/button';
import { Icon } from '@/components/icon';
import { busyOpacity, maxFontScale, radius, ripple, space, useAppTheme } from '@/theme';
import { useGuardedPress } from '@/use-guarded-press';

type Props = {
  label: string;
  // On a tab, the tab bar already keeps it clear of the system bar.
  onTab?: boolean;
  onPress: () => void | Promise<void>;
};

// How much room to leave under a list so its last row clears the button.
export const fabClearance = 80;

const shape = sizes.large;

// The screen's "add" action, floating over the bottom corner where a thumb
// reaches it: the one thing in the app that casts a shadow. Otherwise it's a
// large neutral button: the same pill, label and colours.
export function Fab({ label, onTab = false, onPress }: Props) {
  const { colors } = useAppTheme();
  const tint = tintFor(colors, 'neutral', false);
  const insets = useSafeAreaInsets();
  const { press, busy } = useGuardedPress(onPress);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={press}
      android_ripple={ripple(tint.content)}
      style={[
        shape.button,
        styles.fab,
        {
          backgroundColor: tint.container,
          shadowColor: colors.shadow,
          bottom: space.lg + (onTab ? 0 : insets.bottom),
        },
        busy && styles.busy,
      ]}
    >
      <Icon name="add" size={shape.icon} color={tint.content} />
      <Text
        maxFontSizeMultiplier={maxFontScale}
        style={[shape.label, { color: tint.content }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: shape.iconInset,
    borderRadius: radius.full,
    overflow: 'hidden',
    // Material's level 3, a floating button's.
    elevation: 6,
  },
  busy: {
    opacity: busyOpacity,
  },
});
