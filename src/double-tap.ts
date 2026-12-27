// How long after a tap the second of a double tap can still land, in
// milliseconds: Android's own limit. What a tap brings up, or uncovers, takes
// no tap for this long, as one so soon was meant for what was there before.
export const doubleTapMs = 300;

// Whether a tap now can be the second of a double tap that began then. Not one
// with the phone's clock set back since, nor with none before it.
export function canBeSecondTap(first: Date | undefined, now: Date): boolean {
  if (!first) return false;
  const since = now.getTime() - first.getTime();
  return since >= 0 && since < doubleTapMs;
}
