import { settleCurve } from '@/settle-curve';

// A slide's length, and a phone's width, as the Pager has them.
const duration = 300;
const width = 411;

// The share of the way there after each of `times`, in ms since letting go.
function after(curve: (time: number) => number, times: number[]): number[] {
  return times.map(ms => curve(ms / duration));
}

const everyMs = Array.from({ length: duration + 1 }, (_, ms) => ms);

describe('how a page settles once a finger lets go', () => {
  it('stays where it was let go for a frame stamped before that', () => {
    const curve = settleCurve(width - 120, 1500, duration);

    expect(after(curve, [-8, -4, -1, 0])).toEqual([0, 0, 0, 0]);
  });

  it('sets off at the speed of the finger', () => {
    const distance = width - 120;
    // Too soon for the spring to have changed it.
    const ms = 0.001;
    const [share] = after(settleCurve(distance, 1500, duration), [ms]);

    // 1500 dp a second, as dp a ms.
    expect((share * distance) / ms).toBeCloseTo(1.5, 2);
  });

  it('settles leftwards as it does rightwards', () => {
    const right = settleCurve(291, 1500, duration);
    const left = settleCurve(-291, -1500, duration);

    expect(after(left, everyMs)).toEqual(after(right, everyMs));
  });

  it.each([
    ['from rest', 291, 0],
    ['from a fling', 291, 1500],
    ['from the fastest fling, almost there', 20, 12000],
    ['from a finger moving away', 291, -1500],
  ])('only ever moves toward its place, and ends there, %s', (_, distance, velocity) => {
    const way = after(settleCurve(distance, velocity, duration), everyMs);

    way.slice(1).forEach((share, ms) => expect(share).toBeGreaterThanOrEqual(way[ms]));
    expect(Math.max(...way)).toBeLessThanOrEqual(1);
    // Within a tenth of a dp, so its last step isn't seen.
    expect((1 - way[duration]) * distance).toBeLessThan(0.1);
  });

  it('lets go from rest when the finger is moving away', () => {
    expect(after(settleCurve(291, -1500, duration), everyMs)).toEqual(
      after(settleCurve(291, 0, duration), everyMs),
    );
  });

  it('gives a page already in its place nothing to do', () => {
    const [atOnce, landed] = after(settleCurve(0, 0, duration), [0, duration]);

    expect(atOnce).toBe(0);
    expect(landed).toBeCloseTo(1, 3);
  });
});
