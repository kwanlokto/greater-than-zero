// Notch's own number keypad (ADR 0006), as rules with no drawing in them:
// which keys a box shows, what a key does to the box's text, where Next
// goes, and when a tap closes the keypad. The keypad component draws it and
// follows these.

// What a number box takes: whole numbers (reps, seconds), decimals (weights,
// food amounts), or decimals that can be negative (a bodyweight Exercise's
// added weight, for an assisted Set).
export type NumberKind = 'whole' | 'decimal' | 'signed';

export type Digit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';

// A key that types: a digit, the decimal point, the minus, delete, or
// clear, a long press on delete.
export type TypingKey = Digit | '.' | '−' | 'delete' | 'clear';

// The keypad: the box it's typing into, or null while it's closed, and
// whether the next key replaces what's in the box, as the first one after
// the box opens does.
export type Keypad = { box: string | null; replacing: boolean };

export const keypadClosed: Keypad = { box: null, replacing: false };

// Open on a box that's taken focus, or moved to it from another: its first
// key will replace what's in it.
export function opened(box: string): Keypad {
  return { box, replacing: true };
}

// What's marked in a box's text while the keypad types into it: all of it
// while the next key will replace it, so the lifter can see it will, and
// otherwise nothing, with the end where a hardware keyboard would type.
// Nothing to say for a box the keypad isn't typing into.
export function markedIn(
  keypad: Keypad,
  box: string,
  text: string,
): { start: number; end: number } | undefined {
  if (keypad.box !== box) return undefined;
  return { start: keypad.replacing ? 0 : text.length, end: text.length };
}

// A box has lost focus: the keypad closes, unless another box has taken the
// focus from it, when it stays open on that one.
export function left(keypad: Keypad, box: string): Keypad {
  return keypad.box === box ? keypadClosed : keypad;
}

// After the box was typed in on a hardware keyboard: the keypad's next key
// types after what's there.
export function typedByHand(keypad: Keypad): Keypad {
  return { ...keypad, replacing: false };
}

// The box's text once a key is pressed, and the keypad after it.
export function typed(
  keypad: Keypad,
  key: TypingKey,
  box: { text: string; kind: NumberKind },
): { keypad: Keypad; text: string } {
  const shown = keysFor(box.kind);
  if ((key === '.' && !shown.decimalPoint) || (key === '−' && !shown.minus)) {
    return { keypad, text: box.text };
  }
  const text = keypad.replacing ? '' : box.text;
  const after = { ...keypad, replacing: false };
  switch (key) {
    case 'delete':
      return { keypad: after, text: text.slice(0, -1) };
    case 'clear':
      return { keypad: after, text: '' };
    case '−':
      // The box holds a plain hyphen-minus, as a number is read from it.
      return { keypad: after, text: text.startsWith('-') ? text.slice(1) : `-${text}` };
    case '.':
      // A comma typed on a hardware keyboard is a decimal point too.
      if (/[.,]/.test(text)) return { keypad: after, text };
      return { keypad: after, text: /\d$/.test(text) ? `${text}.` : `${text}0.` };
    default:
      return { keypad: after, text: text + key };
  }
}

// The keys a box shows besides its digits, delete, Next and Done: the
// decimal point where it takes decimals, the minus where it can be negative.
export function keysFor(kind: NumberKind): { decimalPoint: boolean; minus: boolean } {
  return { decimalPoint: kind !== 'whole', minus: kind === 'signed' };
}

// Where a number box is in the window: its left edge and its top.
export type BoxPlace = { box: string; x: number; y: number };

// How far apart two boxes' tops can be and still count as one row.
const rowTolerance = 8;

// The box Next goes to from the open one: the next on screen in reading
// order, along a row of boxes side by side and then down. Boxes off the side
// of the screen, on a page of the Workout not shown, don't count. Null from
// the last, where Next is greyed.
export function nextBox(places: BoxPlace[], open: string, screenWidth: number): string | null {
  const onScreen = places
    .filter(place => place.x >= 0 && place.x < screenWidth)
    .sort((a, b) => a.y - b.y);
  const rows: BoxPlace[][] = [];
  for (const place of onScreen) {
    const row = rows.at(-1);
    if (row && place.y - row[0].y < rowTolerance) row.push(place);
    else rows.push([place]);
  }
  const order = rows.flatMap(row => row.sort((a, b) => a.x - b.x)).map(place => place.box);
  const at = order.indexOf(open);
  return at === -1 ? null : (order[at + 1] ?? null);
}

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };

// How far a finger can move and still have tapped, rather than scrolled.
const tapSlop = 10;

// Whether a touch on the screen above the keypad, from where it started to
// where it ended, closes the keypad: a tap off every number box on the
// screen. A tap on one moves the keypad to it, and a drag scrolls.
export function closesOnTouch(start: Point, end: Point, boxes: Rect[]): boolean {
  if (Math.hypot(end.x - start.x, end.y - start.y) > tapSlop) return false;
  return !boxes.some(
    box =>
      end.x >= box.x && end.x <= box.x + box.width && end.y >= box.y && end.y <= box.y + box.height,
  );
}
