// A space a line of text can't break at.
const noBreakSpace = String.fromCharCode(0xa0);

// A space as wide as a digit, where digits are all as wide as each other.
const figureSpace = String.fromCharCode(0x2007);

// The same words, kept on one line wherever they're shown, so "60 kg × 8"
// stays whole when the text around it wraps.
export function unbroken(text: string): string {
  return text.replaceAll(' ', noBreakSpace);
}

// The seconds left of a count down from `from`, "9 s", on one line and as wide
// throughout as it was at first, so the text it ends wraps the same at every
// count. For tabular figures.
export function secondsLeftOf(left: number, from: number): string {
  const digitsGone = String(from).length - String(left).length;
  return unbroken(`${left} s`) + figureSpace.repeat(digitsGone);
}
