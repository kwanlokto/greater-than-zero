import { useEffect } from 'react';

import { tracker } from '@/database';
import { phoneNotifier } from '@/phone-notifier';
import { blockEndOf, createRestEndNotification } from '@/rest-end-notification';
import { sharedTrackerQuery } from '@/use-tracker-query';
import { useWorkoutInProgress } from '@/use-workout-in-progress';

const restEndNotification = createRestEndNotification(phoneNotifier);

// Whether the rest timer is switched on in Settings, kept current.
const useRestTimerOn = sharedTrackerQuery(() => tracker.getRestTimerOn());

// Feeds the Workout in progress to the rest-end and block-end notifications,
// from the root so they work whatever screen is open. With the rest timer
// switched off there's no rest to notify about, so, unless an Interval block
// is running, it's fed nothing, which also leaves the permission unasked.
// Renders nothing.
export function RestNotificationSync() {
  const workout = useWorkoutInProgress();
  const restTimerOn = useRestTimerOn();
  const loaded = workout !== undefined && restTimerOn !== undefined;
  const restEndTime = (restTimerOn && workout?.restEndsAt?.getTime()) || null;
  const blockEndTime = (workout && blockEndOf(workout)?.getTime()) || null;
  const following = Boolean(workout) && (restTimerOn === true || blockEndTime !== null);

  useEffect(() => {
    if (!loaded) return;
    const at = (time: number | null) => (time === null ? null : new Date(time));
    void restEndNotification.follow(
      following ? { restEndsAt: at(restEndTime), blockEndsAt: at(blockEndTime) } : null,
    );
  }, [loaded, following, restEndTime, blockEndTime]);

  return null;
}
