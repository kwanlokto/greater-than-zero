import * as Notifications from 'expo-notifications';

import type { Ending, Notifier } from '@/rest-end-notification';

const vibrationPattern = [0, 500, 250, 500];

// Each notification on a channel of its own, so the lifter can turn one off
// in Android's settings and keep the other, with its own identifier, so
// scheduling it again replaces it.
const notifications: Record<
  Ending,
  { channelId: string; channelName: string; id: string; title: string; body: string }
> = {
  rest: {
    channelId: 'rest-timer',
    channelName: 'Rest timer',
    id: 'rest-end',
    title: 'Rest over',
    body: 'Time for your next set.',
  },
  block: {
    channelId: 'interval-blocks',
    channelName: 'Interval blocks',
    id: 'block-end',
    title: 'Block over',
    body: 'Your interval block is done.',
  },
};

// How many block pages are on screen, which mark the block's end themselves
// (see phone-block-clock.ts): while one is, "Block over" doesn't show over it.
let blockPagesShown = 0;

// A block's page has come on screen; the function returned is for when it
// goes.
export function blockPageShown(): () => void {
  blockPagesShown += 1;
  return () => {
    blockPagesShown -= 1;
  };
}

// The rest-end and block-end notifications on the phone, through
// expo-notifications.
export const phoneNotifier: Notifier = {
  // Each vibrates with no sound, which would play through headphones at the
  // gym, and shows even while the app is open (e.g. on another tab), but for
  // "Block over" over the block's own page. Android 8 and later take sound
  // and vibration from the channel, which the app can't change once it's on
  // a phone.
  async setUp() {
    Notifications.setNotificationHandler({
      handleNotification: async notification => {
        const shown = !(
          notification.request.identifier === notifications.block.id && blockPagesShown > 0
        );
        return {
          shouldShowBanner: shown,
          shouldShowList: shown,
          // Also needed to vibrate: without it, expo silences the notification.
          shouldPlaySound: shown,
          shouldSetBadge: false,
        };
      },
    });
    for (const { channelId, channelName } of Object.values(notifications)) {
      await Notifications.setNotificationChannelAsync(channelId, {
        name: channelName,
        importance: Notifications.AndroidImportance.HIGH,
        sound: null,
        enableVibrate: true,
        vibrationPattern,
      });
    }
  },

  async isAllowed() {
    return (await Notifications.getPermissionsAsync()).granted;
  },

  async askPermission() {
    await Notifications.requestPermissionsAsync();
  },

  async schedule(which: Ending, at: Date) {
    const { id, title, body, channelId } = notifications[which];
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: {
        title,
        body,
        // Android 7 has no channels, so it takes the vibration from here.
        vibrate: vibrationPattern,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: at,
        channelId,
      },
    });
  },

  async clear(which: Ending) {
    const { id } = notifications[which];
    await Notifications.cancelScheduledNotificationAsync(id);
    await Notifications.dismissNotificationAsync(id);
  },
};
