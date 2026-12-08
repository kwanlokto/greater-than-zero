import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { dialogs } from '@/alert-prompter';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import type { ShownDialog } from '@/dialogs';
import { radius, space, useAppTheme } from '@/theme';

// Draws the app's alert dialogs, one at a time, over whatever screen is open:
// Material's dialog, its buttons just their labels. It sits in the root
// layout. Tapping outside a dialog, or going back, declines it.
export function DialogHost() {
  const { colors } = useAppTheme();
  const [dialog, setDialog] = useState<ShownDialog>();

  useEffect(() => dialogs.attach(setDialog), []);

  return (
    <Modal
      visible={dialog !== undefined}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => dialog?.answer(false)}
    >
      {dialog && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          onPress={() => dialog.answer(false)}
          style={[styles.scrim, { backgroundColor: colors.scrim }]}
        >
          {/* Its own Pressable, so a tap on the dialog doesn't dismiss it. */}
          <Pressable
            accessible={false}
            accessibilityViewIsModal
            style={[styles.dialog, { backgroundColor: colors.surfaceContainerHigh }]}
          >
            <AppText accessibilityRole="header" variant="headlineSmall">
              {dialog.title}
            </AppText>
            {dialog.message !== undefined && (
              <AppText variant="bodyMedium" tone="muted">
                {dialog.message}
              </AppText>
            )}
            <View style={styles.actions}>
              {dialog.decline !== undefined && (
                <Button
                  variant="text"
                  size="small"
                  label={dialog.decline}
                  onPress={() => dialog.answer(false)}
                />
              )}
              <Button
                variant="text"
                size="small"
                destructive={dialog.destructive}
                label={dialog.accept}
                onPress={() => dialog.answer(true)}
              />
            </View>
          </Pressable>
        </Pressable>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: space.xl,
  },
  // Material's 280 to 560 wide, filling a phone less the scrim's 24 at each
  // side.
  dialog: {
    alignSelf: 'center',
    width: '100%',
    minWidth: 280,
    maxWidth: 560,
    borderRadius: radius.xxl,
    padding: space.xl,
    gap: space.lg,
  },
  // The buttons' labels line up with the text above; their touch areas run
  // past it.
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: space.sm,
    marginTop: space.sm,
    marginRight: -space.sm,
    marginBottom: -space.sm,
  },
});
