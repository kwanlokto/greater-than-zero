// How a line of text too long for its room scrolls along, for the lifter to
// read all of it (see ScrollingText): it stands still for a second, moves to
// its end, stands there for a second, and is back at its beginning. The
// timing was the user's own choice.
const pauseAtStart = 1000;
const pauseAtEnd = 1000;
// In dp a second: Android's own, for text that scrolls.
const speed = 30;
// In dp, as wide as the fade over a line's end. A line that's barely too long
// goes this far all the same: any less would only twitch.
const shortestWay = 16;
// How far a line moves, in dp, as the fade at an end comes or goes.
const fadeOver = 8;

// How much wider a line's text is than its room, in dp: 0 where it fits, or
// until both have been measured.
export function overBy(textWidth: number, room: number): number {
  return textWidth > 0 && room > 0 ? Math.max(0, textWidth - room) : 0;
}

// How far a line that much too long scrolls, in dp. Less than 1 over is the
// rounding of the two widths, and it stays still.
export function wayOf(over: number): number {
  return over >= 1 ? Math.max(over, shortestWay) : 0;
}

// How long a line takes to go round once, in ms.
export function scrollCycle(way: number): number {
  return pauseAtStart + (way / speed) * 1000 + pauseAtEnd;
}

// How far along a line is, in dp, so many ms into its cycle.
export function scrolledAt(time: number, way: number): number {
  'worklet';
  return Math.min(way, Math.max(0, ((time - pauseAtStart) / 1000) * speed));
}

// How strong the fade at each end of a scrolling line is, from 0 to 1: there
// while there's more to read at that end.
export function fadesAt(scrolled: number, way: number): { start: number; end: number } {
  'worklet';
  return {
    start: Math.min(1, scrolled / fadeOver),
    end: Math.min(1, (way - scrolled) / fadeOver),
  };
}

// What a line says, less any clock counting in it, as in "43:00 · 2 sets
// logged": a line starts over when its words change, not at every second.
export function wordsOf(line: string): string {
  return line.replace(/\d+(:\d\d)+/g, '');
}
