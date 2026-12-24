// How stiff the settling is: how many of its time constants pass in one slide.
// By the end of this many, the page is within a tenth of a dp of its place.
const settleRate = 12.37;

// How a page a finger lets go of settles into place, for the Pager: as an
// easing curve, from the share of the slide's time that has passed to the
// share of the way there. It sets off at the finger's `velocity` (dp a
// second), and comes to rest as a critically damped spring does, over the
// whole `duration` (ms) of a slide.
//
// It never passes its place, however fast the finger: the speed it sets off
// at is capped at the fastest that doesn't. A finger moving away from there
// lets go from rest.
//
// A spring of Reanimated's own steps from frame to frame instead, and the
// first frame can be stamped a moment before the finger let go. Stepping back
// in time put the page outside its way there, which ended the spring at once:
// the page jumped into place rather than sliding (fixed in Reanimated 4.3.4,
// but Expo SDK 56 comes with 4.3.1). Here, before the start is the start.
export function settleCurve(
  distance: number,
  velocity: number,
  duration: number,
): (time: number) => number {
  'worklet';
  // In whole distances a slide, as the curve counts.
  const speed =
    distance * velocity > 0
      ? Math.min((velocity / distance) * (duration / 1000), settleRate)
      : 0;
  return time => {
    const since = Math.max(time, 0);
    return 1 - Math.exp(-settleRate * since) * (1 + (settleRate - speed) * since);
  };
}
