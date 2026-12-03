import { createRefreshTimings, describeRefreshes } from './refresh-timings';

// A clock the test moves by hand, in milliseconds.
function clock() {
  let at = 0;
  return { now: () => at, advance: (ms: number) => (at += ms) };
}

// A read that starts now and takes `ms`.
function read(timings: ReturnType<typeof createRefreshTimings>, time: ReturnType<typeof clock>, ms: number) {
  const startedAt = timings.now();
  time.advance(ms);
  timings.record(startedAt);
}

describe('Refresh timings', () => {
  it('adds up the reads one change sets off, one after another', () => {
    const time = clock();
    const timings = createRefreshTimings(time.now);

    read(timings, time, 20);
    read(timings, time, 5);
    time.advance(40);
    read(timings, time, 7);

    expect(timings.recent()).toEqual([{ reads: 3, ms: 32 }]);
  });

  it('starts another refresh for reads that come later, keeping the latest five', () => {
    const time = clock();
    const timings = createRefreshTimings(time.now);

    for (let change = 1; change <= 6; change++) {
      read(timings, time, change);
      read(timings, time, change);
      time.advance(1000);
    }

    expect(timings.recent()).toEqual([
      { reads: 2, ms: 12 },
      { reads: 2, ms: 10 },
      { reads: 2, ms: 8 },
      { reads: 2, ms: 6 },
      { reads: 2, ms: 4 },
    ]);
  });

  it('tells whoever is listening, until they stop', () => {
    const time = clock();
    const timings = createRefreshTimings(time.now);
    let told = 0;

    const stop = timings.subscribe(() => told++);
    const before = timings.recent();
    read(timings, time, 3);
    stop();
    read(timings, time, 3);

    expect(told).toBe(1);
    expect(timings.recent()).not.toBe(before);
  });

  it('describes them, the most recent first', () => {
    expect(
      describeRefreshes([
        { reads: 13, ms: 141.6 },
        { reads: 1, ms: 30.2 },
      ]),
    ).toBe('13 reads 142 ms · 1 read 30 ms');
  });
});
