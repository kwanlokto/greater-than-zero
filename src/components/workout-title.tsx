import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Icon } from '@/components/icon';
import { alpha, maxFontScale, minTouch, space, type, useAppTheme } from '@/theme';

type Props = {
  workoutId: string;
  title: string;
};

// A Workout's title, in the bar of its screen. Tapping it chooses the
// Workout's Category, which is what the title then says.
export function WorkoutTitle({ workoutId, title }: Props) {
  const router = useRouter();
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint="Chooses this workout's category"
      // Touched 48 high, about a line of the title's.
      hitSlop={(minTouch - type.titleLarge.lineHeight) / 2}
      android_ripple={{ color: alpha(colors.onSurface, 0.12) }}
      // navigate, not push, so a double tap opens the chooser once.
      onPress={() => router.navigate({ pathname: '/workout/category', params: { workoutId } })}
      style={styles.title}
    >
      <Text
        maxFontSizeMultiplier={maxFontScale}
        numberOfLines={1}
        // As the other screens' titles are.
        style={[type.titleLarge, styles.text, { color: colors.onSurface }]}
      >
        {title}
      </Text>
      <Icon name="sell" size={20} color={colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.sm,
    maxWidth: '100%',
  },
  text: {
    flexShrink: 1,
  },
});
