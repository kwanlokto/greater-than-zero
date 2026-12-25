import { AccessibilityInfo, Alert } from 'react-native';

import { createDialogQueue } from '@/dialogs';
import { countdownFor, type Countdown, type Prompter } from '@/prompter';

// The alert dialogs the app is waiting to show. DialogHost, in the root
// layout, draws them.
export const dialogs = createDialogQueue();

// The countdown for this phone's lifter: with TalkBack on, none, and otherwise
// at least as long as Android's "Time to take action" accessibility setting.
async function countdownHere(countdown: Countdown): Promise<Countdown | undefined> {
  const [screenReaderOn, timeToRespondMs] = await Promise.all([
    AccessibilityInfo.isScreenReaderEnabled(),
    AccessibilityInfo.getRecommendedTimeoutMillis(countdown.seconds * 1000),
  ]);
  return countdownFor(countdown, { screenReaderOn, timeToRespondMs });
}

// The prompter on the phone: the app's own alert dialog. Tapping outside a
// question, or going back, declines it. With nothing on screen to draw one,
// as before the app has finished launching, it's Android's alert instead, so a
// refusal always reaches the lifter. That one never counts down, isn't taken
// back and gives way to nothing: no question asked so early needs it to.
export const alertPrompter: Prompter = {
  async ask(question) {
    const { title, message, decline, accept, destructive, countdown } = question;
    if (dialogs.hosted) {
      if (!countdown) return dialogs.open(question);
      return dialogs.open({ ...question, countdown: await countdownHere(countdown) });
    }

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
