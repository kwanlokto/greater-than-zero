import { Alert } from 'react-native';

import { createDialogQueue } from '@/dialogs';
import type { Prompter } from '@/prompter';

// The alert dialogs the app is waiting to show. DialogHost, in the root
// layout, draws them.
export const dialogs = createDialogQueue();

// The prompter on the phone: the app's own alert dialog. Tapping outside a
// question, or going back, declines it. With nothing on screen to draw one,
// as before the app has finished launching, it's Android's alert instead, so a
// refusal always reaches the lifter.
export const alertPrompter: Prompter = {
  ask(question) {
    if (dialogs.hosted) return dialogs.open(question);

    const { title, message, decline, accept, destructive } = question;
    return new Promise(resolve => {
      Alert.alert(
        title,
        message,
        [
          { text: decline, style: 'cancel', onPress: () => resolve(false) },
          {
            text: accept,
            style: destructive ? 'destructive' : 'default',
            onPress: () => resolve(true),
          },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      );
    });
  },

  async tell(title, message) {
    if (dialogs.hosted) {
      await dialogs.open({ title, message, accept: 'OK' });
      return;
    }

    await new Promise<void>(resolve => {
      Alert.alert(title, message, [{ text: 'OK', onPress: () => resolve() }], {
        cancelable: true,
        onDismiss: () => resolve(),
      });
    });
  },
};
