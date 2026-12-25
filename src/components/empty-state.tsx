import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { radius, space, useAppTheme } from '@/theme';

type Props = {
  icon?: IconName;
  title: string;
  message?: string;
  // The way forward from here, when there is one.
  action?: { label: string; icon?: IconName; onPress: () => void | Promise<void> };
};

// Shown where a list would be while it has nothing in it, or in place of
// something that's gone.
export function EmptyState({ icon, title, message, action }: Props) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.container}>
      {icon && (
        <View style={[styles.icon, { backgroundColor: colors.surfaceContainerHigh }]}>
          <Icon name={icon} color={colors.onSurfaceVariant} />
        </View>
      )}
      <AppText variant="titleMedium" style={styles.centred}>
        {title}
      </AppText>
      {message !== undefined && (
        <AppText variant="bodyMedium" tone="muted" style={styles.centred}>
          {message}
        </AppText>
      )}
      {action && (
        <Button
          variant={action.icon === 'add' ? 'neutral' : 'tonal'}
          label={action.label}
          icon={action.icon}
          onPress={action.onPress}
          style={styles.action}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingVertical: space.lg,
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  centred: {
    textAlign: 'center',
  },
  action: {
    marginTop: space.sm,
    alignSelf: 'center',
  },
});
