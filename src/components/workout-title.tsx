import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ScrollingText } from '@/components/scrolling-text';
import { minTouch, radius, ripple, space, type, useAppTheme } from '@/theme';

type Props = {
  workoutId: string;
  title: string;
};

// The title of a Workout whose Category can change (see canChangeCategory), in
// the bar of its screen. Tapping it chooses the Category, which is what the
// title then says. Any other Workout's title is plain, as the other screens'
// are, and in the same place.
export function WorkoutTitle({ workoutId, title }: Props) {
  const router = useRouter();
  const { colors } = useAppTheme();

  return (
    <View style={styles.line}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint="Chooses this workout's category"
        // Touched 48 high, about a line of the title's.
        hitSlop={(minTouch - type.titleLarge.lineHeight) / 2}
        android_ripple={ripple(colors.onSurface)}
        // navigate, not push, so a double tap opens the chooser once.
        onPress={() => router.navigate({ pathname: '/workout/category', params: { workoutId } })}
        style={styles.title}
      >
        <ScrollingText
          // As the other screens' titles are.
          variant="titleLarge"
          on={colors.surface}
          // With the phone's animations off, a long name is cut in the middle,
          // so a backfilled Workout's still says the day it's for:
          // "Shoulders…for 10 Sep".
          ellipsizeMode="middle"
          lineStyle={styles.text}
        >
          {title}
        </ScrollingText>
        <Icon name="sell" size={20} color={colors.primary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  // The room the bar gives the title, and a little more on either side for its
  // ripple to reach into, so none of that comes off the title's own room.
  line: {
    flexDirection: 'row',
    marginHorizontal: -space.sm,
  },
  // As wide as its name, up to all of the line. The shape its ripple fills
  // reaches a little past the title on either side, while the title stays
  // level with the other screens' titles.
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: space.sm,
    borderRadius: radius.sm,
    overflow: 'hidden',
    paddingHorizontal: space.sm,
  },
  text: {
    flexShrink: 1,
  },
});
