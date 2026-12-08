import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { useAppTheme } from '@/theme';

// Where a row is in a list the lifter puts in order, counting from 1, at the
// row's start.
export function PlaceBadge({ place }: { place: number }) {
  const { colors } = useAppTheme();

  return (
    <View style={[styles.badge, { backgroundColor: colors.secondaryContainer }]}>
      <AppText variant="labelLarge" style={{ color: colors.onSecondaryContainer }}>
        {place}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
