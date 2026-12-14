import {
  closesOnTouch,
  keypadClosed,
  keysFor,
  left,
  markedIn,
  nextBox,
  opened,
  typed,
  typedByHand,
} from '@/keypad';

describe('typing on the keypad', () => {
  it('replaces what was in the box with the first key, and types after it from then on', () => {
    let keypad = opened('weight');

    const first = typed(keypad, '8', { text: '100', kind: 'decimal' });
    expect(first.text).toBe('8');
    keypad = first.keypad;

    const second = typed(keypad, '5', { text: first.text, kind: 'decimal' });
    expect(second.text).toBe('85');
  });

  it('deletes the last character, or everything when delete is the first key', () => {
    const keypad = opened('reps');

    const first = typed(keypad, 'delete', { text: '12', kind: 'whole' });
    expect(first.text).toBe('');
    expect(typed(first.keypad, 'delete', { text: '125', kind: 'whole' }).text).toBe('12');
    expect(typed(first.keypad, 'delete', { text: '', kind: 'whole' }).text).toBe('');
  });

  it('takes one decimal point, on a box that takes decimals, after a 0 when it would lead', () => {
    const keypad = typed(opened('weight'), '8', { text: '', kind: 'decimal' }).keypad;

    expect(typed(keypad, '.', { text: '82', kind: 'decimal' }).text).toBe('82.');
    expect(typed(keypad, '.', { text: '82.5', kind: 'decimal' }).text).toBe('82.5');
    expect(typed(keypad, '.', { text: '', kind: 'signed' }).text).toBe('0.');
    expect(typed(opened('weight'), '.', { text: '60', kind: 'decimal' }).text).toBe(
      '0.',
    );
    expect(typed(keypad, '.', { text: '12', kind: 'whole' }).text).toBe('12');
  });

  it('flips the sign with the minus, on a box that can be negative', () => {
    let keypad = opened('added weight');
    const press = (key: '−' | '2', text: string, kind: 'signed' | 'decimal' = 'signed') => {
      const after = typed(keypad, key, { text, kind });
      keypad = after.keypad;
      return after.text;
    };

    // As the first key, it starts a negative number in the old one's place.
    expect(press('−', '20')).toBe('-');
    expect(press('2', '-')).toBe('-2');
    expect(press('−', '-2.5')).toBe('2.5');
    expect(press('−', '2.5')).toBe('-2.5');
    expect(press('−', '2.5', 'decimal')).toBe('2.5');
  });

  it("changes nothing with a key the box doesn't take, even as the first key", () => {
    const keypad = opened('reps');

    const point = typed(keypad, '.', { text: '12', kind: 'whole' });
    expect(point.text).toBe('12');
    const minus = typed(point.keypad, '−', { text: '12', kind: 'whole' });
    expect(minus.text).toBe('12');
    // Still the first key to count, so the next replaces the 12.
    expect(typed(minus.keypad, '9', { text: '12', kind: 'whole' }).text).toBe('9');
  });

  it('empties the box with a long press on delete, typing after it from then on', () => {
    const keypad = typed(opened('weight'), '1', { text: '', kind: 'decimal' }).keypad;

    const cleared = typed(keypad, 'clear', { text: '102.5', kind: 'decimal' });
    expect(cleared.text).toBe('');
    expect(typed(cleared.keypad, '9', { text: '', kind: 'decimal' }).text).toBe('9');
  });

  it('types after what was typed on a hardware keyboard', () => {
    const keypad = typedByHand(opened('reps'));

    expect(typed(keypad, '0', { text: '1', kind: 'whole' }).text).toBe('10');
  });

  it('moves to a box tapped or reached with Next, whose first key replaces its number', () => {
    const keypad = opened('reps');

    expect(keypad.box).toBe('reps');
    expect(typed(keypad, '5', { text: '8', kind: 'whole' }).text).toBe('5');
  });
});

describe("what's marked in the box", () => {
  it('is all its number while the next key will replace it, then nothing, with the end ready to type at', () => {
    const keypad = opened('weight');
    expect(markedIn(keypad, 'weight', '82.5')).toEqual({ start: 0, end: 4 });

    const after = typed(keypad, '9', { text: '82.5', kind: 'decimal' });
    expect(markedIn(after.keypad, 'weight', after.text)).toEqual({ start: 1, end: 1 });
  });

  it('is left to the box when the keypad is typing into another', () => {
    expect(markedIn(opened('reps'), 'weight', '82.5')).toBeUndefined();
  });
});

describe('leaving a box', () => {
  it('closes the keypad when nothing else takes the focus', () => {
    expect(left(opened('weight'), 'weight')).toEqual(keypadClosed);
  });

  it('stays open on the box that took the focus from it', () => {
    expect(left(opened('reps'), 'weight')).toEqual(opened('reps'));
  });
});

describe('Next', () => {
  // Each box by where it is on a 360-wide screen: its left edge and its top.
  const screenWidth = 360;

  it('goes along a row, then down, in the order the screen reads', () => {
    // S46: Length and Every one under the other, then each Exercise's weight
    // and target side by side, listed here out of order.
    const places = [
      { box: 'second target', x: 32, y: 520 },
      { box: 'first target', x: 190, y: 401 },
      { box: 'every', x: 16, y: 180 },
      { box: 'first weight', x: 32, y: 400 },
      { box: 'length', x: 16, y: 100 },
    ];

    const order = ['length'];
    let next = nextBox(places, 'length', screenWidth);
    while (next !== null) {
      order.push(next);
      next = nextBox(places, next, screenWidth);
    }
    expect(order).toEqual(['length', 'every', 'first weight', 'first target', 'second target']);
  });

  it("is nowhere from the last box, and skips boxes on a page that isn't on screen", () => {
    // S09: the next Set's weight and reps, and the next Exercise's page,
    // laid out to the right of the screen.
    const places = [
      { box: 'weight', x: 16, y: 400 },
      { box: 'reps', x: 200, y: 400 },
      { box: 'next page weight', x: 376, y: 400 },
      { box: 'next page reps', x: 560, y: 520 },
    ];

    expect(nextBox(places, 'weight', screenWidth)).toBe('reps');
    expect(nextBox(places, 'reps', screenWidth)).toBeNull();
  });
});

describe('closing with a tap', () => {
  // The next Set's weight and reps boxes, 48 high.
  const boxes = [
    { x: 16, y: 400, width: 170, height: 48 },
    { x: 200, y: 400, width: 140, height: 48 },
  ];

  it('closes with a tap off every number box', () => {
    expect(closesOnTouch({ x: 180, y: 600 }, { x: 182, y: 603 }, boxes)).toBe(true);
  });

  it('stays open for a tap on a number box, which moves to it', () => {
    expect(closesOnTouch({ x: 250, y: 420 }, { x: 251, y: 421 }, boxes)).toBe(false);
  });

  it('stays open as the screen is scrolled', () => {
    expect(closesOnTouch({ x: 180, y: 600 }, { x: 180, y: 450 }, boxes)).toBe(false);
  });
});

describe('the keys a box shows', () => {
  it('shows the decimal point on a box that takes decimals, and the minus on one that can be negative', () => {
    expect(keysFor('whole')).toEqual({ decimalPoint: false, minus: false });
    expect(keysFor('decimal')).toEqual({ decimalPoint: true, minus: false });
    expect(keysFor('signed')).toEqual({ decimalPoint: true, minus: true });
  });
});
