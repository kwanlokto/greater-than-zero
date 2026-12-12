import type { ClockReading } from '@/core/tracker';

// The beeps and buzzes that let the lifter follow an Interval block without
// watching the screen. The block's page reads its clock several times a
// second; each cue is due once, between the reading before it and the one at
// it, so the page plays it once whenever it reads.
//
// - A change: the next phase, or the next interval or minute when work
//   follows work, a beep and a vibration.
// - A tick: the last three seconds of a phase, as each begins, a beep.
// - The end: the block over, its time up or ended, a longer one.
export type Cue = 'change' | 'tick' | 'end';

// Which stretch of the block's line a reading is in: its phase, and what's
// counted in it.
function stretchOf(reading: ClockReading): string {
  return [reading.phase, reading.exercise, reading.count?.at, reading.tabata?.at].join(' ');
}

// The cue due between the reading `before` and the one `now`; none on the
// page's first reading, as the block was already under way, and none while
// it's paused. Pressing Start plays none either, as the lifter is holding the
// phone. When the readings are far apart, after the app was in the
// background, only the latest cue plays.
export function cueBetween(before: ClockReading | undefined, now: ClockReading): Cue | null {
  if (!before || before.phase === 'not started' || now.paused) return null;
  if (before.phase === 'done') return null;
  if (now.phase === 'done') return 'end';
  if (stretchOf(before) !== stretchOf(now)) return 'change';
  const crossed = [3000, 2000, 1000].some(
    mark => before.phaseMsLeft > mark && now.phaseMsLeft <= mark,
  );
  return crossed ? 'tick' : null;
}
