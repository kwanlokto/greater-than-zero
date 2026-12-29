import { cutBy, fadesAt, scrollCycle, scrolledAt, scrolls, wordsOf } from './text-scroll';

describe('How far a line is cut', () => {
  it('is what the text is wider by than its room', () => {
    expect(cutBy(260, 200)).toBe(60);
  });

  it('is nothing where the text fits, or misses by a rounding', () => {
    expect(cutBy(120, 200)).toBe(0);
    expect(cutBy(200, 200)).toBe(0);
    expect(cutBy(200.7, 200)).toBe(0);
  });

  it('is nothing until both have been measured', () => {
    expect(cutBy(0, 200)).toBe(0);
    expect(cutBy(260, 0)).toBe(0);
  });
});

describe('Whether a cut line scrolls', () => {
  it('does from a letter on', () => {
    expect(scrolls(8)).toBe(true);
    expect(scrolls(60)).toBe(true);
  });

  it('stays still for less, which would only twitch', () => {
    expect(scrolls(7)).toBe(false);
    expect(scrolls(0)).toBe(false);
  });
});

describe('A line scrolling', () => {
  // 60 dp at 30 dp a second: 1 s still, 2 s moving, half a second at the end.
  it('goes round once in its two pauses and the way between', () => {
    expect(scrollCycle(60)).toBe(3500);
  });

  it('stands at its beginning for the first second', () => {
    expect(scrolledAt(0, 60)).toBe(0);
    expect(scrolledAt(999, 60)).toBe(0);
    expect(scrolledAt(1000, 60)).toBe(0);
  });

  it('then moves at one speed', () => {
    expect(scrolledAt(2000, 60)).toBe(30);
    expect(scrolledAt(2500, 60)).toBe(45);
  });

  it('stands at its end for half a second', () => {
    expect(scrolledAt(3000, 60)).toBe(60);
    expect(scrolledAt(3499, 60)).toBe(60);
  });

  it('never leaves its way, whatever the time', () => {
    expect(scrolledAt(-20, 60)).toBe(0);
    expect(scrolledAt(9000, 60)).toBe(60);
  });
});

describe("A line's fades", () => {
  it('are at the end alone while the line stands at its beginning', () => {
    expect(fadesAt(0, 60)).toEqual({ start: 0, end: 1 });
  });

  it('are at both ends on the way', () => {
    expect(fadesAt(30, 60)).toEqual({ start: 1, end: 1 });
  });

  it('are at the beginning alone once the end is in view', () => {
    expect(fadesAt(60, 60)).toEqual({ start: 1, end: 0 });
  });

  it('come and go as the text does', () => {
    expect(fadesAt(4, 60)).toEqual({ start: 0.5, end: 1 });
    expect(fadesAt(56, 60)).toEqual({ start: 1, end: 0.5 });
  });

  it('are whole at the end of a line cut too little to scroll', () => {
    expect(fadesAt(0, 3)).toEqual({ start: 0, end: 1 });
  });
});

describe('The words of a line', () => {
  it('stay the same as only its clock counts', () => {
    expect(wordsOf('43:00 · 2 sets logged')).toBe(wordsOf('43:01 · 2 sets logged'));
    expect(wordsOf('59:59 · 2 sets logged')).toBe(wordsOf('1:00:00 · 2 sets logged'));
  });

  it('change with anything else', () => {
    expect(wordsOf('43:00 · 2 sets logged')).not.toBe(wordsOf('43:01 · 3 sets logged'));
    expect(wordsOf('Set 2 of 4')).not.toBe(wordsOf('Set 3 of 4'));
  });
});
