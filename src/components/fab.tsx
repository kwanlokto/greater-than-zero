import { Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tintFor } from '@/components/button';
import { Icon } from '@/components/icon';
import { busyOpacity, maxFontScale, radius, ripple, space, type, useAppTheme } from '@/theme';
import { useGuardedPress } from '@/use-guarded-press';

type Props = {
  label: string;
  // On a tab, the tab bar already keeps it clear of the system bar.
  onTab?: boolean;
  onPress: () => void | Promise<void>;
};

// How much room to leave under a list so its last row clears the button.
export const fabClearance = 80;

// The screen's "add" action, floating over the bottom corner where a thumb
// reaches it: the one thing in the app that casts a shadow. In a neutral
// button's colours.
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
        styles.fab,
        {
          backgroundColor: tint.container,
          shadowColor: colors.shadow,
          bottom: space.lg + (onTab ? 0 : insets.bottom),
        },
        busy && styles.busy,
      ]}
    >
      <Icon name="add" color={tint.content} />
      <Text
        maxFontSizeMultiplier={maxFontScale}
        style={[type.labelLarge, { color: tint.content }]}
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
    gap: space.md,
    minHeight: 56,
    paddingLeft: space.lg,
    paddingRight: 20,
    borderRadius: radius.lg,
    overflow: 'hidden',
    elevation: 3,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  busy: {
    opacity: busyOpacity,
  },
});
