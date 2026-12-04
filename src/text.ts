// A space a line of text can't break at.
const noBreakSpace = String.fromCharCode(0xa0);

// The same words, kept on one line wherever they're shown, so "60 kg × 8"
// stays whole when the text around it wraps.
export function unbroken(text: string): string {
  return text.replaceAll(' ', noBreakSpace);
}
