import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { dialogs } from '@/alert-prompter';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import type { ShownDialog } from '@/dialogs';
import { doubleTapMs } from '@/double-tap';
import { secondsLeftOf } from '@/text';
import { radius, space, useAppTheme } from '@/theme';

// Draws the app's alert dialogs, one at a time, over whatever screen is open:
// Material's dialog, its buttons just their labels. It sits in the root
// layout. Tapping outside a dialog, or going back, declines it.
export function DialogHost() {
  const [dialog, setDialog] = useState<ShownDialog>();
  const open = dialog !== undefined;
  const [covered, setCovered] = useState(false);

  useEffect(() => dialogs.attach(setDialog), []);

  useEffect(() => {
    if (open) {
      setCovered(true);
      return;
    }
    const uncover = setTimeout(() => setCovered(false), doubleTapMs);
    return () => clearTimeout(uncover);
  }, [open]);

  return (
    <>
      {/* Takes the second of a double tap on a dialog's button, which would
          otherwise press whatever the dialog was over. Not collapsable, as
          one with nothing to draw is otherwise left out on the phone. */}
      {covered && (
        <View
          collapsable={false}
          importantForAccessibility="no"
          style={StyleSheet.absoluteFill}
        />
      )}
      <Modal
        visible={open}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => dialog?.answer(false)}
      >
        {/* Each drawn afresh, so a press begun on one can't answer the next. */}
        {dialog && <AlertDialog key={dialog.id} dialog={dialog} />}
      </Modal>
    </>
  );
}

function AlertDialog({ dialog }: { dialog: ShownDialog }) {
  const { colors } = useAppTheme();

  return (
    <View
      onTouchStart={() => dialog.hold(true)}
      onTouchEnd={() => dialog.hold(false)}
      onTouchCancel={() => dialog.hold(false)}
      style={styles.screen}
    >
      {/* Behind the dialog, and unknown to TalkBack, which would otherwise
          start on it: there, Back or a button closes the dialog. */}
      <Pressable
        accessible={false}
        importantForAccessibility="no"
        onPress={() => dialog.answer(false)}
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]}
      />
      <View
        accessibilityViewIsModal
        style={[styles.dialog, { backgroundColor: colors.surfaceContainerHigh }]}
      >
        <AppText accessibilityRole="header" variant="headlineSmall">
          {dialog.title}
        </AppText>
        <Message dialog={dialog} />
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
      </View>
    </View>
  );
}

// What a dialog says under its title, if anything. One that counts down ends
// with the seconds left, as wide at each count, so the dialog holds still as
// it counts.
function Message({ dialog }: { dialog: ShownDialog }) {
  const { message, countdown, secondsLeft } = dialog;
  if (countdown && secondsLeft !== undefined) {
    return (
      <AppText variant="bodyMedium" tone="muted">
        {countdown.message}{' '}
        <Text style={styles.count}>{secondsLeftOf(secondsLeft, countdown.seconds)}</Text>
      </AppText>
    );
  }
  if (message === undefined) return null;
  return (
    <AppText variant="bodyMedium" tone="muted">
      {message}
    </AppText>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: space.xl,
  },
  // Material's 280 to 560 wide, filling a phone less 24 at each side.
  dialog: {
    alignSelf: 'center',
    width: '100%',
    minWidth: 280,
    maxWidth: 560,
    borderRadius: radius.xxl,
    padding: space.xl,
    gap: space.lg,
  },
  count: {
    fontVariant: ['tabular-nums'],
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
