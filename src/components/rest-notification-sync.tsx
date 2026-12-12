import { useEffect } from 'react';

import { tracker } from '@/database';
import { phoneNotifier } from '@/phone-notifier';
import { createRestEndNotification } from '@/rest-end-notification';
import { sharedTrackerQuery } from '@/use-tracker-query';
import { useWorkoutInProgress } from '@/use-workout-in-progress';

const restEndNotification = createRestEndNotification(phoneNotifier);

// Whether the rest timer is switched on in Settings, kept current.
const useRestTimerOn = sharedTrackerQuery(() => tracker.getRestTimerOn());

// Feeds the Workout in progress to the rest-end notification, from the root so
// it works whatever screen is open. With the rest timer switched off there's
// no rest to notify about, so it's fed nothing, which also leaves the
// permission unasked. Renders nothing.
export function RestNotificationSync() {
  const workout = useWorkoutInProgress();
  const restTimerOn = useRestTimerOn();
  const loaded = workout !== undefined && restTimerOn !== undefined;
  const following = Boolean(workout) && restTimerOn === true;
  const restEndTime = workout?.restEndsAt?.getTime() ?? null;

  useEffect(() => {
    if (!loaded) return;
    const restEndsAt = restEndTime === null ? null : new Date(restEndTime);
    void restEndNotification.follow(following ? { restEndsAt } : null);
  }, [loaded, following, restEndTime]);

  return null;
}
