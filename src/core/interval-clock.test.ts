import {
  blockEndsAt,
  endClock,
  getReadyMs,
  pauseClock,
  readClock,
  resumeClock,
  skipPhase,
  type BlockClock,
  type BlockSettings,
} from './interval-clock';

const start = new Date('2026-12-12T18:00:00.000Z');

// `seconds` after Start.
function at(seconds: number) {
  return new Date(start.getTime() + seconds * 1000);
}

// After the get-ready countdown, `seconds` into the block.
function into(seconds: number) {
  return at(getReadyMs / 1000 + seconds);
}

const started: BlockClock = {
  startedAt: start,
  pausedAt: null,
  pausedMs: 0,
  skippedMs: 0,
  skippedWorkMs: 0,
  skippedIntervals: 0,
  endedAt: null,
};

const notStarted: BlockClock = { ...started, startedAt: null };

const hiit: BlockSettings = {
  format: 'hiit',
  workSeconds: 40,
  restSeconds: 20,
  rounds: 3,
  restBetweenSeconds: 60,
};

const tabata: BlockSettings = {
  format: 'tabata',
  workSeconds: 20,
  restSeconds: 10,
  intervals: 8,
  tabatas: 2,
  restBetweenSeconds: 60,
};

const emom: BlockSettings = { format: 'emom', lengthSeconds: 600, periodSeconds: 60 };
const amrap: BlockSettings = { format: 'amrap', lengthSeconds: 600 };

describe('a block not started', () => {
  it('waits for Start, the whole block still ahead', () => {
    const reading = readClock(hiit, 2, notStarted, at(100));
    expect(reading.phase).toBe('not started');
    // 2 Exercises × 3 rounds of 40 s, a 20 s rest after each but the last of
    // a round, and 60 s between rounds.
    expect(reading.blockMsLeft).toBe((6 * 40 + 3 * 20 + 2 * 60) * 1000);
    expect(reading.exercise).toBe(0);
  });
});

describe('HIIT', () => {
  it('counts down 10 s to get ready, the first Exercise coming', () => {
    const reading = readClock(hiit, 2, started, at(3));
    expect(reading).toMatchObject({ phase: 'get ready', exercise: 0, next: 1, phaseMsLeft: 7000 });
  });

  it('goes through the Exercises once a round, resting between them', () => {
    expect(readClock(hiit, 2, started, into(0))).toMatchObject({
      phase: 'work',
      exercise: 0,
      next: 1,
      count: { at: 1, of: 3 },
      phaseMsLeft: 40000,
    });
    expect(readClock(hiit, 2, started, into(45))).toMatchObject({
      phase: 'rest',
      exercise: 1,
      phaseMsLeft: 15000,
    });
    expect(readClock(hiit, 2, started, into(60))).toMatchObject({
      phase: 'work',
      exercise: 1,
      next: 0,
      count: { at: 1, of: 3 },
    });
  });

  it('rests between rounds in place of the rest after the last Exercise', () => {
    expect(readClock(hiit, 2, started, into(100))).toMatchObject({
      phase: 'round rest',
      exercise: 0,
      count: { at: 2, of: 3 },
      phaseMsLeft: 60000,
    });
    expect(readClock(hiit, 2, started, into(160))).toMatchObject({
      phase: 'work',
      exercise: 0,
      count: { at: 2, of: 3 },
    });
  });

  it('rests as between Exercises when there is no rest between rounds', () => {
    const noRoundRest = { ...hiit, restBetweenSeconds: 0 };
    expect(readClock(noRoundRest, 2, started, into(100))).toMatchObject({
      phase: 'rest',
      exercise: 0,
      count: { at: 2, of: 3 },
      phaseMsLeft: 20000,
    });
  });

  it('goes straight on with no rest at all', () => {
    const noRest = { ...hiit, restSeconds: 0, restBetweenSeconds: 0 };
    expect(readClock(noRest, 2, started, into(40))).toMatchObject({ phase: 'work', exercise: 1 });
  });

  it('is done once the last interval ends, with no rest after it', () => {
    const total = 6 * 40 + 3 * 20 + 2 * 60;
    expect(readClock(hiit, 2, started, into(total - 1))).toMatchObject({
      phase: 'work',
      exercise: 1,
      next: null,
      count: { at: 3, of: 3 },
    });
    expect(readClock(hiit, 2, started, into(total))).toMatchObject({
      phase: 'done',
      exercise: null,
      blockMsLeft: 0,
      intervalsDone: 6,
      workMs: 6 * 40 * 1000,
      totalMs: total * 1000,
    });
  });

  it('counts the intervals done and the work and time so far', () => {
    expect(readClock(hiit, 2, started, into(70))).toMatchObject({
      intervalsDone: 1,
      workMs: 50000,
      totalMs: 70000,
    });
  });
});

describe('Tabata', () => {
  it('takes the Exercises in turn, interval by interval', () => {
    expect(readClock(tabata, 3, started, into(0))).toMatchObject({
      phase: 'work',
      exercise: 0,
      count: { at: 1, of: 8 },
      tabata: { at: 1, of: 2 },
    });
    expect(readClock(tabata, 3, started, into(20))).toMatchObject({ phase: 'rest', exercise: 1 });
    expect(readClock(tabata, 3, started, into(90))).toMatchObject({
      phase: 'work',
      exercise: 0,
      count: { at: 4, of: 8 },
    });
  });

  it('rests between Tabatas, then starts the next from the first Exercise', () => {
    // 8 intervals of 20 s with 10 s rests between them: 230 s.
    expect(readClock(tabata, 3, started, into(230))).toMatchObject({
      phase: 'round rest',
      exercise: 0,
      count: { at: 1, of: 8 },
      tabata: { at: 2, of: 2 },
      phaseMsLeft: 60000,
    });
    expect(readClock(tabata, 3, started, into(290))).toMatchObject({
      phase: 'work',
      exercise: 0,
      tabata: { at: 2, of: 2 },
    });
  });

  it('is done after the last Tabata', () => {
    expect(readClock(tabata, 3, started, into(230 + 60 + 230))).toMatchObject({
      phase: 'done',
      intervalsDone: 16,
    });
  });

  it('has no Tabata count when it runs one', () => {
    expect(readClock({ ...tabata, tabatas: 1 }, 1, started, into(0)).tabata).toBeNull();
  });
});

describe('EMOM', () => {
  it('gives each minute to the next Exercise in turn', () => {
    expect(readClock(emom, 2, started, into(0))).toMatchObject({
      phase: 'work',
      exercise: 0,
      next: 1,
      count: { at: 1, of: 10 },
      phaseMsLeft: 60000,
    });
    expect(readClock(emom, 2, started, into(185))).toMatchObject({
      phase: 'work',
      exercise: 1,
      count: { at: 4, of: 10 },
      phaseMsLeft: 55000,
      intervalsDone: 4,
    });
  });

  it('runs every 2 minutes or every 90 s', () => {
    const everyTwo = { ...emom, periodSeconds: 120 };
    expect(readClock(everyTwo, 1, started, into(130)).count).toEqual({ at: 2, of: 5 });
    const every90 = { ...emom, lengthSeconds: 540, periodSeconds: 90 };
    expect(readClock(every90, 1, started, into(100))).toMatchObject({
      count: { at: 2, of: 6 },
      phaseMsLeft: 80000,
    });
  });

  it('counts every minute once time is up', () => {
    expect(readClock(emom, 2, started, into(600))).toMatchObject({
      phase: 'done',
      intervalsDone: 10,
      totalMs: 600000,
    });
  });
});

describe('AMRAP', () => {
  it('runs one stretch of work, with no Exercise of its own', () => {
    expect(readClock(amrap, 3, started, into(125))).toMatchObject({
      phase: 'work',
      exercise: null,
      count: null,
      phaseMsLeft: 475000,
      blockMsLeft: 475000,
    });
  });

  it('is done when time is up', () => {
    expect(readClock(amrap, 3, started, into(600))).toMatchObject({
      phase: 'done',
      totalMs: 600000,
    });
  });
});

describe('pausing', () => {
  it('stops the clock where it was', () => {
    const paused = pauseClock(started, into(30));
    expect(readClock(hiit, 2, paused, into(500))).toMatchObject({
      phase: 'work',
      paused: true,
      phaseMsLeft: 10000,
    });
  });

  it('carries on from there once resumed', () => {
    const resumed = resumeClock(pauseClock(started, into(30)), into(90));
    expect(readClock(hiit, 2, resumed, into(95))).toMatchObject({
      phase: 'work',
      paused: false,
      phaseMsLeft: 5000,
      totalMs: 35000,
    });
  });

  it('is the only thing that stops it: a long gap away runs on', () => {
    expect(readClock(emom, 1, started, into(3600)).phase).toBe('done');
  });
});

describe('skipping', () => {
  it('jumps to the next interval, the work skipped not counted', () => {
    const skipped = skipPhase(hiit, 2, started, into(10));
    expect(readClock(hiit, 2, skipped, into(10))).toMatchObject({
      phase: 'rest',
      exercise: 1,
      phaseMsLeft: 20000,
    });
    expect(readClock(hiit, 2, skipped, into(30))).toMatchObject({
      phase: 'work',
      exercise: 1,
      intervalsDone: 0,
      workMs: 10000,
      totalMs: 30000,
    });
  });

  it('skips a rest to the next interval', () => {
    const skipped = skipPhase(hiit, 2, started, into(45));
    expect(readClock(hiit, 2, skipped, into(45))).toMatchObject({
      phase: 'work',
      exercise: 1,
      phaseMsLeft: 40000,
      intervalsDone: 1,
    });
  });

  it('skips the get-ready countdown, starting the block at once', () => {
    const skipped = skipPhase(hiit, 2, started, at(4));
    expect(readClock(hiit, 2, skipped, at(4))).toMatchObject({
      phase: 'work',
      phaseMsLeft: 40000,
      totalMs: 0,
    });
  });

  it('skips the last interval to the end', () => {
    const total = 6 * 40 + 3 * 20 + 2 * 60;
    const skipped = skipPhase(hiit, 2, started, into(total - 30));
    expect(readClock(hiit, 2, skipped, into(total - 30))).toMatchObject({
      phase: 'done',
      intervalsDone: 5,
    });
  });

  it('jumps to the next minute of an EMOM', () => {
    const skipped = skipPhase(emom, 2, started, into(20));
    expect(readClock(emom, 2, skipped, into(20))).toMatchObject({
      exercise: 1,
      count: { at: 2, of: 10 },
      phaseMsLeft: 60000,
    });
  });
});

describe('ending the block', () => {
  it('stops it early, keeping what was done', () => {
    const ended = endClock(started, into(130));
    expect(readClock(hiit, 2, ended, into(900))).toMatchObject({
      phase: 'done',
      intervalsDone: 2,
      totalMs: 130000,
    });
  });

  it('keeps an EMOM minute begun', () => {
    const ended = endClock(started, into(125));
    expect(readClock(emom, 1, ended, into(900)).intervalsDone).toBe(3);
  });

  it('ends where a pause left it', () => {
    const ended = endClock(pauseClock(started, into(30)), into(400));
    expect(readClock(hiit, 2, ended, into(900)).totalMs).toBe(30000);
  });
});

describe('when the block ends', () => {
  it('is when its time is up, while the clock runs', () => {
    const total = 6 * 40 + 3 * 20 + 2 * 60;
    expect(blockEndsAt(hiit, 2, started)).toEqual(into(total));
  });

  it('moves with pauses and skips', () => {
    const resumed = resumeClock(pauseClock(started, into(30)), into(90));
    expect(blockEndsAt(amrap, 1, resumed)).toEqual(into(660));
    const skipped = skipPhase(emom, 1, started, into(20));
    expect(blockEndsAt(emom, 1, skipped)).toEqual(into(560));
  });

  it('is unknown while paused, before Start and once ended', () => {
    expect(blockEndsAt(amrap, 1, pauseClock(started, into(30)))).toBeNull();
    expect(blockEndsAt(amrap, 1, notStarted)).toBeNull();
    expect(blockEndsAt(amrap, 1, endClock(started, into(30)))).toBeNull();
  });
});
