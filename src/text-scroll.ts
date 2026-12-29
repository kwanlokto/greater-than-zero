// How a line of text too long for its room scrolls along, for the lifter to
// read all of it (see ScrollingText): it stands still for a second, moves to
// its end, stands there for half a second, and is back at its beginning. The
// timing was the user's own choice.
const pauseAtStart = 1000;
const pauseAtEnd = 500;
// In dp a second: Android's own, for text that scrolls.
const speed = 30;
// In dp, about a letter. A line cut by less would only twitch, so it stays
// still.
const shortestScroll = 8;
// How far a line moves, in dp, as the fade at an end comes or goes.
const fadeOver = 8;

// How far a line is cut, in dp: 0 where its text fits, or until both have been
// measured. Less than 1 is the rounding of the two widths.
export function cutBy(textWidth: number, room: number): number {
  const over = textWidth - room;
  return textWidth > 0 && room > 0 && over >= 1 ? over : 0;
}

export function scrolls(cut: number): boolean {
  return cut >= shortestScroll;
}

// How long a line takes to go round once, in ms.
export function scrollCycle(cut: number): number {
  return pauseAtStart + (cut / speed) * 1000 + pauseAtEnd;
}

// How far along a line is, in dp, so many ms into its cycle.
export function scrolledAt(time: number, cut: number): number {
  'worklet';
  return Math.min(cut, Math.max(0, ((time - pauseAtStart) / 1000) * speed));
}

// How strong the fade at each end of a cut line is, from 0 to 1: there while
// there's more to read that way.
export function fadesAt(scrolled: number, cut: number): { start: number; end: number } {
  'worklet';
  return {
    start: Math.min(1, scrolled / fadeOver),
    // A line cut by less than the fade takes to come has it whole all the
    // same, until it moves.
    end: scrolled === 0 ? 1 : Math.min(1, (cut - scrolled) / fadeOver),
  };
}

// What a line says, less any clock counting in it, as in "43:00 · 2 sets
// logged": a line starts over when its words change, not at every second.
export function wordsOf(line: string): string {
  return line.replace(/\d+(:\d\d)+/g, '');
}
