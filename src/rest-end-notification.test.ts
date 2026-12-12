import { createTestDatabase } from '@/core/test-database';
import { clockAt, findExerciseByName, startWorkoutWith } from '@/core/test-helpers';
import { createTracker } from '@/core/tracker';

import { blockEndOf, createRestEndNotification, type Notifier } from './rest-end-notification';

const pause = (milliseconds: number) => new Promise(resolve => setTimeout(resolve, milliseconds));

// A phone that keeps what it's been told: the notification of each kind
// scheduled, if any, and whether notifications are allowed, which outlasts the
// app.
function fakePhone({ allowed = false } = {}) {
  const phone = {
    setUps: 0,
    asks: 0,
    allowed,
    // What the lifter answers when asked.
    answer: 'allow' as 'allow' | 'decline',
    scheduled: { rest: null as Date | null, block: null as Date | null },
    // How long each schedule takes, to make quick changes overlap.
    scheduleTakes: (_at: Date) => 0,
    failing: false,
  };
  const notifier: Notifier = {
    async setUp() {
      phone.setUps += 1;
    },
    async isAllowed() {
      return phone.allowed;
    },
    async askPermission() {
      if (phone.setUps === 0) throw new Error('No channel to ask about');
      phone.asks += 1;
      phone.allowed = phone.answer === 'allow';
    },
    async schedule(which, at) {
      if (phone.setUps === 0) throw new Error('No channel to show it on');
      if (phone.failing) throw new Error('The phone said no');
      await pause(phone.scheduleTakes(at));
      phone.scheduled[which] = at;
    },
    async clear(which) {
      phone.scheduled[which] = null;
    },
  };
  return { phone, notifier };
}

// A Workout in progress resting until `restEndsAt`, no block running.
const resting = (restEndsAt: Date | null) => ({ restEndsAt, blockEndsAt: null });

describe('The rest-end notification', () => {
  let time: Date;
  const now = () => time;
  const inSeconds = (seconds: number) => new Date(time.getTime() + seconds * 1000);

  beforeEach(() => {
    time = new Date('2026-11-14T15:00:00Z');
  });

  it('is scheduled for the end of the rest', async () => {
    const { phone, notifier } = fakePhone();
    const notification = createRestEndNotification(notifier, now);

    await notification.follow(resting(inSeconds(90)));

    expect(phone.scheduled.rest).toEqual(inSeconds(90));
  });

  it('sets up its channel once, before anything is scheduled', async () => {
    const { phone, notifier } = fakePhone();
    const notification = createRestEndNotification(notifier, now);

    await notification.follow(null);
    await notification.follow(resting(inSeconds(90)));
    await notification.follow(resting(inSeconds(120)));

    expect(phone.setUps).toBe(1);
    expect(phone.scheduled.rest).toEqual(inSeconds(120));
  });

  it('moves with the rest', async () => {
    const { phone, notifier } = fakePhone();
    const notification = createRestEndNotification(notifier, now);

    await notification.follow(resting(inSeconds(90)));
    await notification.follow(resting(inSeconds(105)));

    expect(phone.scheduled.rest).toEqual(inSeconds(105));
  });

  it('goes when the rest ends early, and when the Workout is finished or discarded', async () => {
    const { phone, notifier } = fakePhone();
    const notification = createRestEndNotification(notifier, now);

    await notification.follow(resting(inSeconds(90)));
    await notification.follow(resting(null));
    expect(phone.scheduled.rest).toBeNull();

    await notification.follow(resting(inSeconds(90)));
    await notification.follow(null);
    expect(phone.scheduled.rest).toBeNull();
  });

  it("isn't scheduled for a rest that's already over", async () => {
    const { phone, notifier } = fakePhone();
    const notification = createRestEndNotification(notifier, now);
    const restEndsAt = inSeconds(90);

    time = inSeconds(91);
    await notification.follow(resting(restEndsAt));

    expect(phone.scheduled.rest).toBeNull();
  });

  it("handles quick changes in order, so an older rest end can't win", async () => {
    const { phone, notifier } = fakePhone();
    const notification = createRestEndNotification(notifier, now);
    const first = inSeconds(90);
    // The first takes longer to schedule than the second.
    phone.scheduleTakes = at => (at === first ? 20 : 0);

    const tapped = notification.follow(resting(first));
    await notification.follow(resting(inSeconds(105)));
    await tapped;

    expect(phone.scheduled.rest).toEqual(inSeconds(105));
  });

  it('asks to allow notifications when a Workout starts, and not again once allowed', async () => {
    const { phone, notifier } = fakePhone();
    const notification = createRestEndNotification(notifier, now);

    await notification.follow(null);
    expect(phone.asks).toBe(0);

    await notification.follow(resting(null));
    await notification.follow(resting(inSeconds(90)));
    expect(phone.asks).toBe(1);

    // The app is opened again on the same phone.
    await createRestEndNotification(notifier, now).follow(resting(null));
    expect(phone.asks).toBe(1);
  });

  it("doesn't ask on a phone that already allows them", async () => {
    const { phone, notifier } = fakePhone({ allowed: true });

    await createRestEndNotification(notifier, now).follow(resting(null));

    expect(phone.asks).toBe(0);
  });

  it('asks once a launch while they stay not allowed', async () => {
    const { phone, notifier } = fakePhone();
    phone.answer = 'decline';
    const notification = createRestEndNotification(notifier, now);

    await notification.follow(resting(null));
    await notification.follow(resting(inSeconds(90)));
    await notification.follow(null);
    await notification.follow(resting(null));
    expect(phone.asks).toBe(1);

    // The app is opened again: on the same phone, where Android shows the
    // question once more and then never again, or on a new one the lifter's
    // data was restored to, which was never asked.
    await createRestEndNotification(notifier, now).follow(resting(null));
    expect(phone.asks).toBe(2);
  });

  it('carries on after the phone refuses one', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { phone, notifier } = fakePhone();
    const notification = createRestEndNotification(notifier, now);

    phone.failing = true;
    await notification.follow(resting(inSeconds(90)));
    expect(phone.scheduled.rest).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);

    phone.failing = false;
    await notification.follow(resting(inSeconds(120)));
    expect(phone.scheduled.rest).toEqual(inSeconds(120));
    warn.mockRestore();
  });

  it("is scheduled for a running Interval block's end too, apart from the rest's", async () => {
    const { phone, notifier } = fakePhone();
    const notification = createRestEndNotification(notifier, now);

    await notification.follow({ restEndsAt: inSeconds(90), blockEndsAt: inSeconds(600) });

    expect(phone.scheduled).toEqual({ rest: inSeconds(90), block: inSeconds(600) });
  });

  it('goes when the block is paused or ended, and comes back when it resumes', async () => {
    const { phone, notifier } = fakePhone();
    const notification = createRestEndNotification(notifier, now);

    await notification.follow({ restEndsAt: null, blockEndsAt: inSeconds(600) });
    await notification.follow({ restEndsAt: null, blockEndsAt: null });
    expect(phone.scheduled.block).toBeNull();

    const resumedEnd = inSeconds(640);
    await notification.follow({ restEndsAt: null, blockEndsAt: resumedEnd });
    expect(phone.scheduled.block).toEqual(resumedEnd);

    // The app comes back after the block's time is up.
    time = inSeconds(641);
    await notification.follow({ restEndsAt: null, blockEndsAt: resumedEnd });
    expect(phone.scheduled.block).toBeNull();
  });
});

describe("A block's end", () => {
  it("is when the Workout's running block is over, and none before Start or while paused", async () => {
    const clock = clockAt('2026-12-12T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const { workout } = await startWorkoutWith(tracker, 'Squat');
    const burpee = await findExerciseByName(tracker, 'Burpee');
    const block = await tracker.addIntervalBlock(workout.id, {
      settings: { format: 'amrap', lengthSeconds: 600 },
      exercises: [{ exerciseId: burpee.id, weight: null, weightUnit: 'kg', targetReps: 10 }],
    });
    const endOf = async () => blockEndOf((await tracker.getWorkout(workout.id))!);
    expect(await endOf()).toBeNull();

    await tracker.startIntervalBlock(block.id);
    // 10 s to get ready, then 10 minutes.
    expect(await endOf()).toEqual(new Date('2026-12-12T18:10:10-05:00'));

    await tracker.pauseIntervalBlock(block.id);
    expect(await endOf()).toBeNull();
  });

  it("is the later block's, once an earlier one has run out of time", async () => {
    const clock = clockAt('2026-12-12T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const { workout } = await startWorkoutWith(tracker, 'Squat');
    const burpee = await findExerciseByName(tracker, 'Burpee');
    const amrap = (lengthSeconds: number) =>
      tracker.addIntervalBlock(workout.id, {
        settings: { format: 'amrap', lengthSeconds },
        exercises: [{ exerciseId: burpee.id, weight: null, weightUnit: 'kg', targetReps: 10 }],
      });
    const first = await amrap(600);
    const second = await amrap(300);
    const endOf = async () => blockEndOf((await tracker.getWorkout(workout.id))!);
    const start = async (blockId: string) => {
      const { entries } = (await tracker.getWorkout(workout.id))!;
      await tracker.doExerciseNow(entries.find(entry => entry.inBlock?.block.id === blockId)!.id);
      await tracker.startIntervalBlock(blockId);
    };

    await start(first.id);
    // The first runs its 10 minutes out, with no End block.
    clock.setTime('2026-12-12T18:11:00-05:00');
    await start(second.id);

    expect(await endOf()).toEqual(new Date('2026-12-12T18:16:10-05:00'));
  });
});
