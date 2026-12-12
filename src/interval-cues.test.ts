import { readClock, type BlockClock, type BlockSettings } from '@/core/tracker';

import { cueBetween } from './interval-cues';

const startedAt = new Date('2026-12-12T09:00:00');
const at = (seconds: number) => new Date(startedAt.getTime() + seconds * 1000);

// 10 s to get ready, then 20 s work, 10 s rest and 20 s work: over at 60 s.
const hiit: BlockSettings = {
  format: 'hiit',
  workSeconds: 20,
  restSeconds: 10,
  rounds: 2,
  restBetweenSeconds: 0,
};
const emom: BlockSettings = { format: 'emom', lengthSeconds: 180, periodSeconds: 60 };

const running: BlockClock = {
  startedAt,
  pausedAt: null,
  pausedMs: 0,
  skippedMs: 0,
  skippedWorkMs: 0,
  skippedIntervals: 0,
  endedAt: null,
};

// The cue due between readings of a block's clock at two times, in seconds
// from Start.
function cue(settings: BlockSettings, from: number, to: number, clock = running) {
  const read = (seconds: number) => readClock(settings, 1, clock, at(seconds));
  return cueBetween(read(from), read(to));
}

describe('Cues', () => {
  it('marks each change of phase', () => {
    expect(cue(hiit, 9.8, 10.1)).toBe('change');
    expect(cue(hiit, 29.9, 30.2)).toBe('change');
    expect(cue(hiit, 39.9, 40)).toBe('change');
  });

  it('marks each new EMOM period, as work follows work', () => {
    expect(cue(emom, 69.5, 70.2)).toBe('change');
    expect(cue(emom, 129.9, 130)).toBe('change');
  });

  it('ticks as each of the last three seconds of a phase begins', () => {
    expect(cue(hiit, 26.9, 27.1)).toBe('tick');
    expect(cue(hiit, 27.9, 28)).toBe('tick');
    expect(cue(hiit, 28.6, 29.2)).toBe('tick');
    expect(cue(hiit, 6.9, 7.1)).toBe('tick');
  });

  it('is quiet in between', () => {
    expect(cue(hiit, 12, 13)).toBeNull();
    expect(cue(hiit, 26, 26.9)).toBeNull();
    expect(cue(hiit, 27.1, 27.9)).toBeNull();
  });

  it('marks the end once the time is up', () => {
    expect(cue(hiit, 59.9, 60.1)).toBe('end');
    expect(cue(hiit, 60.1, 75)).toBeNull();
  });

  it('marks the end of a block ended early', () => {
    const before = readClock(hiit, 1, running, at(15));
    const after = readClock(hiit, 1, { ...running, endedAt: at(15) }, at(15));

    expect(cueBetween(before, after)).toBe('end');
  });

  it('gives one cue when a long time has passed, or a phase was skipped: the latest', () => {
    expect(cue(hiit, 12, 45)).toBe('change');
    expect(cue(hiit, 12, 200)).toBe('end');
  });

  it('is quiet while paused, and on first reading', () => {
    const paused = { ...running, pausedAt: at(25) };
    const skippedWhilePaused = { ...paused, skippedMs: 5000, skippedWorkMs: 5000 };

    const before = readClock(hiit, 1, paused, at(25));
    const after = readClock(hiit, 1, skippedWhilePaused, at(40));

    expect(cueBetween(before, after)).toBeNull();
    expect(cueBetween(undefined, readClock(hiit, 1, running, at(30)))).toBeNull();
  });

  it('is quiet as Start is pressed, the get-ready under way', () => {
    const notStarted = readClock(hiit, 1, { ...running, startedAt: null }, at(0));

    expect(cueBetween(notStarted, readClock(hiit, 1, running, at(0)))).toBeNull();
  });
});
