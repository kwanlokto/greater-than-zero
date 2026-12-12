// The notifications that say a rest is over, and that an Interval block's
// time is up, kept in step with the Workout in progress. They reach the phone
// through a Notifier: phone-notifier.ts on the phone, a fake in the tests.
// A block notifies only at its end, never at each change of phase, as the
// lifter who leaves the app has put the phone down.

import type { WorkoutToLog } from '@/core/tracker';

// Which of the two notifications.
export type Ending = 'rest' | 'block';

// What the phone does for the notifications.
export type Notifier = {
  // The channels the notifications show on, needed before scheduling one.
  setUp(): Promise<void>;
  // Whether the phone lets the app show notifications.
  isAllowed(): Promise<boolean>;
  // Asks the lifter to allow them. The phone decides whether the question is
  // shown: Android stops showing it once it's been declined twice on this
  // install.
  askPermission(): Promise<void>;
  // There's only ever one notification of each kind: scheduling it again
  // replaces it.
  schedule(which: Ending, at: Date): Promise<void>;
  // Cancels it, and takes it away if it's already showing, so logging the
  // next Set tidies away "Rest over".
  clear(which: Ending): Promise<void>;
};

// The Workout in progress as far as the notifications go: when its rest ends,
// null with no rest running, and when its running block's time is up, null
// with none running (see blockEndOf).
export type WorkoutEndings = { restEndsAt: Date | null; blockEndsAt: Date | null };

// When the Workout's running Interval block is over: null with none started,
// or while it's paused, or once it's ended. A block that ran its time out
// keeps its end, now past; only one runs at a time, so the latest end is the
// one still to come.
export function blockEndOf(workout: Pick<WorkoutToLog, 'entries'>): Date | null {
  let latest: Date | null = null;
  for (const entry of workout.entries) {
    const endsAt = entry.inBlock?.block.endsAt;
    if (endsAt && (!latest || endsAt > latest)) latest = endsAt;
  }
  return latest;
}

export type RestEndNotification = ReturnType<typeof createRestEndNotification>;

export function createRestEndNotification(notifier: Notifier, now: () => Date = () => new Date()) {
  let settingUp: Promise<void> | undefined;
  let asking: Promise<void> | undefined;
  let syncs: Promise<void> = Promise.resolve();

  function setUpOnce() {
    settingUp ??= attempt('set up notifications', () => notifier.setUp());
    return settingUp;
  }

  // Once a launch, and only while notifications aren't allowed. Nothing is
  // kept about having asked: the phone knows what it was told on this install,
  // and a note kept with the app's data would follow it onto a new phone that
  // was never asked. Declining leaves the in-app timer working; only the
  // notification is lost.
  function askOnce() {
    asking ??= attempt('ask for notifications', async () => {
      // The channel first: Expo's docs say Android 13 won't show the
      // question until there is one.
      await setUpOnce();
      if (!(await notifier.isAllowed())) await notifier.askPermission();
    });
    return asking;
  }

  async function sync(endings: WorkoutEndings) {
    await setUpOnce();
    const due: [Ending, Date | null][] = [
      ['rest', endings.restEndsAt],
      ['block', endings.blockEndsAt],
    ];
    for (const [which, at] of due) {
      await attempt(`schedule the ${which}-end notification`, async () => {
        await notifier.clear(which);
        if (at && at.getTime() > now().getTime()) await notifier.schedule(which, at);
      });
    }
  }

  return {
    // Called with the Workout in progress, or null with none, or with
    // nothing to notify about, whenever it changes. Permission is asked when
    // a Workout starts and notifications aren't allowed, once a launch. One
    // notification stays scheduled for the end of its rest, moved with it,
    // and none once the rest is over or the Workout is finished or
    // discarded; another for the end of a block, while it runs. Changes are
    // handled one at a time, so quick ±15 s taps can't leave an older time
    // scheduled. Resolves once it's all done; nothing it does is refused, as
    // a failure is only logged.
    follow(workout: WorkoutEndings | null): Promise<void> {
      const asked = workout ? askOnce() : undefined;
      const endings = workout ?? { restEndsAt: null, blockEndsAt: null };
      syncs = syncs.then(() => sync(endings));
      return Promise.all([asked, syncs]).then(() => undefined);
    },
  };
}

async function attempt(what: string, action: () => Promise<void>): Promise<void> {
  try {
    await action();
  } catch (error) {
    console.warn(`Could not ${what}`, error);
  }
}
