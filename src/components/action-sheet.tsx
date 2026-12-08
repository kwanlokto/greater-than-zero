import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { alpha, radius, space, useAppTheme } from '@/theme';

export type SheetAction = {
  label: string;
  icon: IconName;
  // In the warning colour, for actions like removing.
  destructive?: boolean;
  onPress: () => void;
};

type Props = {
  visible: boolean;
  title: string;
  actions: SheetAction[];
  onClose: () => void;
};

// A menu at the bottom of the screen, within reach of a thumb: Material's
// bottom sheet. Tapping outside it, or the back button,
// closes it.
export function ActionSheet({ visible, title, actions, onClose }: Props) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close menu"
        onPress={onClose}
        style={[styles.scrim, { backgroundColor: colors.scrim }]}
      >
        {/* Its own Pressable, so a tap on the sheet doesn't close it. */}
        <Pressable
          accessible={false}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surfaceContainerLow,
              paddingBottom: space.lg + insets.bottom,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: alpha(colors.onSurfaceVariant, 0.4) }]} />
          <AppText accessibilityRole="header" variant="titleMedium" style={styles.title}>
            {title}
          </AppText>
          {actions.map(action => {
            const color = action.destructive ? colors.error : colors.onSurface;
            return (
              <Pressable
                key={action.label}
                accessibilityRole="button"
                android_ripple={{ color: alpha(color, 0.12) }}
                onPress={() => {
                  onClose();
                  action.onPress();
                }}
                style={styles.action}
              >
                <Icon
                  name={action.icon}
                  color={action.destructive ? colors.error : colors.onSurfaceVariant}
                />
                <AppText tone={action.destructive ? 'danger' : 'default'}>{action.label}</AppText>
              </Pressable>
            );
          })}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  // As wide as the screen on a phone, and no wider than Material's 640 on a
  // tablet.
  sheet: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 640,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    overflow: 'hidden',
  },
  // Material's drag handle, 22 above and below it, so it sits in a 48 band.
  handle: {
    alignSelf: 'center',
    width: 32,
    height: 4,
    borderRadius: radius.full,
    marginVertical: 22,
  },
  title: {
    paddingHorizontal: space.xl,
    paddingBottom: space.sm,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    minHeight: 56,
    paddingHorizontal: space.xl,
  },
});
