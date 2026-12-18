import { formatDuration, formatElapsed } from './durations';

describe('durations', () => {
  it('counts a countdown up to the next whole second', () => {
    expect(formatDuration(90)).toBe('1:30');
    expect(formatDuration(0.2)).toBe('0:01');
    expect(formatDuration(-3)).toBe('0:00');
  });

  it("shows time gone by in whole seconds, with the hours once there's one", () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(59.9)).toBe('0:59');
    expect(formatElapsed(754)).toBe('12:34');
    expect(formatElapsed(3599)).toBe('59:59');
    expect(formatElapsed(3600)).toBe('1:00:00');
    expect(formatElapsed(3600 + 5 * 60 + 9)).toBe('1:05:09');
    // A clock a little behind the start shows none gone, not a negative.
    expect(formatElapsed(-2)).toBe('0:00');
  });
});
