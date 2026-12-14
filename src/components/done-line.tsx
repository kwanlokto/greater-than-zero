import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { space, useAppTheme } from '@/theme';

// Says something is done, in green with its tick: an Exercise's plan, or an
// Interval block once it's over.
export function DoneLine({ label }: { label: string }) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.line}>
      <Icon name="check_circle" filled size={18} color={colors.tertiary} />
      <AppText variant="labelLarge" tone="done">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
});
