import { secondsLeftOf, unbroken } from '@/text';

describe('unbroken', () => {
  it('swaps every space for one a line can’t break at', () => {
    const set = unbroken('60 kg × 8');

    expect(set).toHaveLength(9);
    expect(set).not.toContain(' ');
    expect(set.split(String.fromCharCode(0xa0))).toEqual(['60', 'kg', '×', '8']);
  });

  it('leaves text without spaces as it is', () => {
    expect(unbroken('Bodyweight')).toBe('Bodyweight');
  });
});

describe('secondsLeftOf', () => {
  it('makes up for the digits gone since the count started, in spaces as wide', () => {
    const wide = String.fromCharCode(0x2007);

    expect([10, 9, 1].map(left => secondsLeftOf(left, 10))).toEqual([
      unbroken('10 s'),
      unbroken('9 s') + wide,
      unbroken('1 s') + wide,
    ]);
    expect(secondsLeftOf(9, 120)).toBe(unbroken('9 s') + wide + wide);
  });
});
