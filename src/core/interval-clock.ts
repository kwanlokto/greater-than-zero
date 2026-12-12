// An Interval block's clock: where a block stands at any moment, worked out
// from its numbers and when it was started, paused, skipped and ended. Nothing
// here runs a timer or touches the database, so a reading is right whenever
// it's asked, after the app was in the background or closed: the commands in
// interval-blocks.ts save the clock's moments, and the screen reads it again
// each second.
//
// A block runs as a line of phases: 10 s to get ready, then its work and rests
// in its format's order, then done. Where it is in that line, its schedule
// time, is the time since Start, less the time paused, plus the time skipped.

import type { IntervalFormat } from './schema';

// A block's numbers, by format.
// - HIIT: `rounds` rounds, each going through the Exercises once, an
//   interval of work for each with a rest after it; the rest between rounds
//   stands in place of the rest after a round's last interval, unless it's 0.
// - Tabata: `tabatas` Tabatas of `intervals` intervals each, the Exercises in
//   turn, an interval each, from the first again in each Tabata; the rest
//   between Tabatas stands in place of the rest after one's last interval,
//   unless it's 0.
// - EMOM: a period of `periodSeconds` after another until `lengthSeconds`
//   are up, the Exercises in turn, a period each. The length is a whole number
//   of periods.
// - AMRAP: `lengthSeconds` of work, the Exercises in order, round after
//   round, as many as the lifter can.
// No rest follows the block's last interval.
export type BlockSettings =
  | {
      format: 'hiit';
      workSeconds: number;
      restSeconds: number;
      rounds: number;
      restBetweenSeconds: number;
    }
  | {
      format: 'tabata';
      workSeconds: number;
      restSeconds: number;
      intervals: number;
      tabatas: number;
      restBetweenSeconds: number;
    }
  | { format: 'emom'; lengthSeconds: number; periodSeconds: number }
  | { format: 'amrap'; lengthSeconds: number };

// Whether the format's Exercises each have a target: reps a minute in an
// EMOM, reps a round in an AMRAP.
export function takesTargets(format: IntervalFormat): boolean {
  return format === 'emom' || format === 'amrap';
}

// An EMOM's periods: as many whole ones as its length holds.
export function periodsOf(settings: Extract<BlockSettings, { format: 'emom' }>): number {
  return Math.floor(settings.lengthSeconds / settings.periodSeconds);
}

// The moments a block's clock keeps: when it was started, null before Start;
// when it was paused, null while it runs; the time paused before that, and
// the time skipped, in all and of work, with how many work intervals were
// cut short by it; and when it was ended early, null unless End block was
// pressed or the Workout finished while it ran.
export type BlockClock = {
  startedAt: Date | null;
  pausedAt: Date | null;
  pausedMs: number;
  skippedMs: number;
  skippedWorkMs: number;
  skippedIntervals: number;
  endedAt: Date | null;
};

// The clock of a block not started.
export const clockNotStarted: BlockClock = {
  startedAt: null,
  pausedAt: null,
  pausedMs: 0,
  skippedMs: 0,
  skippedWorkMs: 0,
  skippedIntervals: 0,
  endedAt: null,
};

// How long the countdown after Start lasts, to put the phone down and get
// into place.
export const getReadyMs = 10_000;

// What the block is doing: waiting for Start; counting down to the first
// work; work; a rest after it; the rest between rounds, or between Tabatas;
// or done, its time up or ended.
export type Phase = 'not started' | 'get ready' | 'work' | 'rest' | 'round rest' | 'done';

// A count of how far in a block is: the `at`th of `of`, from 1.
export type Count = { at: number; of: number };

// Where a block stands at a moment.
export type ClockReading = {
  phase: Phase;
  paused: boolean;
  // The Exercise by its place in the block, from 0: the one being done in
  // work, and the one coming up before it. Null for an AMRAP, which goes at
  // the lifter's own pace, and once it's done.
  exercise: number | null;
  // The one after that, null with none.
  next: number | null;
  // HIIT's round, Tabata's interval in its Tabata, or EMOM's period: the one
  // under way, or coming up before it. Null for an AMRAP.
  count: Count | null;
  // Which Tabata, when a block runs more than one; null otherwise.
  tabata: Count | null;
  phaseMsLeft: number;
  blockMsLeft: number;
  // HIIT and Tabata: the work intervals done to the end, not skipped. EMOM:
  // the periods begun, a period started counting. Zero for an AMRAP.
  intervalsDone: number;
  // The work done so far, and the time in the block, get-ready, pauses and
  // skips left out.
  workMs: number;
  totalMs: number;
};

// One stretch of the block's line.
type Stretch = {
  kind: Exclude<Phase, 'not started' | 'done'>;
  startMs: number;
  ms: number;
  exercise: number | null;
  count: Count | null;
  tabata: Count | null;
};

// The block's line of phases, get-ready first. A rest goes with the work that
// follows it: its Exercise and count are what's coming.
function lineOf(settings: BlockSettings, exerciseCount: number): Stretch[] {
  const line: Stretch[] = [];
  let at = 0;
  const add = (stretch: Omit<Stretch, 'startMs'>) => {
    if (stretch.ms <= 0) return;
    line.push({ ...stretch, startMs: at });
    at += stretch.ms;
  };
  // The work in order, each with what it's counted as, and whether it ends a
  // round (or a Tabata), so the rest between rounds follows it.
  const work: { exercise: number; count: Count; tabata: Count | null; endsRound: boolean }[] = [];
  let workMs = 0;
  let restMs = 0;
  let restBetweenMs = 0;
  if (settings.format === 'hiit') {
    ({ workMs, restMs, restBetweenMs } = msOf(settings));
    for (let round = 1; round <= settings.rounds; round++) {
      for (let exercise = 0; exercise < exerciseCount; exercise++) {
        const count = { at: round, of: settings.rounds };
        work.push({ exercise, count, tabata: null, endsRound: exercise === exerciseCount - 1 });
      }
    }
  } else if (settings.format === 'tabata') {
    ({ workMs, restMs, restBetweenMs } = msOf(settings));
    for (let tabata = 1; tabata <= settings.tabatas; tabata++) {
      for (let interval = 0; interval < settings.intervals; interval++) {
        work.push({
          exercise: interval % exerciseCount,
          count: { at: interval + 1, of: settings.intervals },
          tabata: settings.tabatas > 1 ? { at: tabata, of: settings.tabatas } : null,
          endsRound: interval === settings.intervals - 1,
        });
      }
    }
  } else if (settings.format === 'emom') {
    workMs = settings.periodSeconds * 1000;
    const periods = periodsOf(settings);
    for (let period = 0; period < periods; period++) {
      const count = { at: period + 1, of: periods };
      work.push({ exercise: period % exerciseCount, count, tabata: null, endsRound: false });
    }
  }

  const first = work[0];
  add({
    kind: 'get ready',
    ms: getReadyMs,
    exercise: first?.exercise ?? null,
    count: first?.count ?? null,
    tabata: first?.tabata ?? null,
  });
  if (settings.format === 'amrap') {
    const ms = settings.lengthSeconds * 1000;
    add({ kind: 'work', ms, exercise: null, count: null, tabata: null });
    return line;
  }
  work.forEach((each, index) => {
    const coming = work[index - 1];
    if (coming) {
      const betweenRounds = coming.endsRound && restBetweenMs > 0;
      add({
        kind: betweenRounds ? 'round rest' : 'rest',
        ms: betweenRounds ? restBetweenMs : restMs,
        exercise: each.exercise,
        count: each.count,
        tabata: each.tabata,
      });
    }
    add({ kind: 'work', ms: workMs, ...each });
  });
  return line;
}

function msOf(settings: { workSeconds: number; restSeconds: number; restBetweenSeconds: number }) {
  return {
    workMs: settings.workSeconds * 1000,
    restMs: settings.restSeconds * 1000,
    restBetweenMs: settings.restBetweenSeconds * 1000,
  };
}

function endOf(line: Stretch[]): number {
  const last = line[line.length - 1];
  return last ? last.startMs + last.ms : 0;
}

// Where the block is in its line at `now`, capped at its end: the time since
// Start, to when it was ended or paused, less the time paused, plus the time
// skipped.
function scheduleMs(line: Stretch[], clock: BlockClock, now: Date): number {
  if (!clock.startedAt) return 0;
  const until = clock.endedAt ?? clock.pausedAt ?? now;
  const ran = until.getTime() - clock.startedAt.getTime() - clock.pausedMs + clock.skippedMs;
  return Math.min(Math.max(0, ran), endOf(line));
}

function isDone(line: Stretch[], clock: BlockClock, at: number): boolean {
  return clock.endedAt !== null || at >= endOf(line);
}

// The stretch under way at `at`; undefined once the line is over.
function stretchAt(line: Stretch[], at: number): Stretch | undefined {
  return line.find(stretch => at >= stretch.startMs && at < stretch.startMs + stretch.ms);
}

// The Exercise of the work after the stretch at `index`'s own work.
function nextExercise(line: Stretch[], index: number): number | null {
  const own =
    line[index].kind === 'work'
      ? index
      : line.findIndex((stretch, at) => at > index && stretch.kind === 'work');
  const after = line.find((stretch, at) => at > own && stretch.kind === 'work');
  return after?.exercise ?? null;
}

// Where the block stands at `now` (see ClockReading).
export function readClock(
  settings: BlockSettings,
  exerciseCount: number,
  clock: BlockClock,
  now: Date,
): ClockReading {
  const line = lineOf(settings, exerciseCount);
  const at = scheduleMs(line, clock, now);
  const done = clock.startedAt !== null && isDone(line, clock, at);
  const workBefore = line.filter(stretch => stretch.kind === 'work');
  const workMs = workBefore.reduce(
    (sum, stretch) => sum + Math.min(stretch.ms, Math.max(0, at - stretch.startMs)),
    0,
  );
  const intervalsDone =
    settings.format === 'amrap'
      ? 0
      : settings.format === 'emom'
        ? workBefore.filter(stretch => (done ? stretch.startMs < at : stretch.startMs <= at)).length
        : workBefore.filter(stretch => stretch.startMs + stretch.ms <= at).length -
          clock.skippedIntervals;
  const ready = line[0].ms;
  const sofar = {
    intervalsDone: clock.startedAt ? Math.max(0, intervalsDone) : 0,
    workMs: Math.max(0, workMs - clock.skippedWorkMs),
    totalMs: Math.max(0, at - ready - clock.skippedMs),
    blockMsLeft: endOf(line) - (clock.startedAt ? at : ready),
  };
  if (done) {
    return {
      phase: 'done',
      paused: false,
      exercise: null,
      next: null,
      count: null,
      tabata: null,
      phaseMsLeft: 0,
      ...sofar,
      blockMsLeft: 0,
    };
  }
  // Before Start, it reads as it will once the get-ready is over.
  const index = clock.startedAt ? line.indexOf(stretchAt(line, at)!) : 1;
  const stretch = line[index];
  return {
    phase: clock.startedAt ? stretch.kind : 'not started',
    paused: clock.pausedAt !== null,
    exercise: stretch.exercise,
    next: settings.format === 'amrap' ? null : nextExercise(line, index),
    count: stretch.count,
    tabata: stretch.tabata,
    phaseMsLeft: clock.startedAt ? stretch.startMs + stretch.ms - at : stretch.ms,
    ...sofar,
  };
}

// When the block's time is up, as its clock runs now: null before Start,
// while it's paused, and once it's ended.
export function blockEndsAt(
  settings: BlockSettings,
  exerciseCount: number,
  clock: BlockClock,
): Date | null {
  if (!clock.startedAt || clock.pausedAt || clock.endedAt) return null;
  const end = endOf(lineOf(settings, exerciseCount));
  return new Date(clock.startedAt.getTime() + clock.pausedMs - clock.skippedMs + end);
}

// Whether the block is over at `now`: ended, or its time up.
export function isOver(
  settings: BlockSettings,
  exerciseCount: number,
  clock: BlockClock,
  now: Date,
): boolean {
  return readClock(settings, exerciseCount, clock, now).phase === 'done';
}

// The clock started at `now`.
export function startClock(now: Date): BlockClock {
  return { ...clockNotStarted, startedAt: now };
}

// The clock paused at `now`; as it was when it's paused already.
export function pauseClock(clock: BlockClock, now: Date): BlockClock {
  return clock.pausedAt ? clock : { ...clock, pausedAt: now };
}

// The clock running again from `now`, the pause counted; as it was when it
// isn't paused.
export function resumeClock(clock: BlockClock, now: Date): BlockClock {
  if (!clock.pausedAt) return clock;
  return {
    ...clock,
    pausedAt: null,
    pausedMs: clock.pausedMs + (now.getTime() - clock.pausedAt.getTime()),
  };
}

// The clock moved on to the next phase at `now`, the time left in this one
// skipped: work skipped isn't counted as done. Skipping the get-ready starts
// the block at once, as if Start had been pressed 10 s before.
export function skipPhase(
  settings: BlockSettings,
  exerciseCount: number,
  clock: BlockClock,
  now: Date,
): BlockClock {
  const line = lineOf(settings, exerciseCount);
  const at = scheduleMs(line, clock, now);
  const stretch = stretchAt(line, at);
  if (!clock.startedAt || !stretch || isDone(line, clock, at)) return clock;
  const left = stretch.startMs + stretch.ms - at;
  if (stretch.kind === 'get ready') {
    return { ...clock, startedAt: new Date(clock.startedAt.getTime() - left) };
  }
  const work = stretch.kind === 'work';
  return {
    ...clock,
    skippedMs: clock.skippedMs + left,
    skippedWorkMs: clock.skippedWorkMs + (work ? left : 0),
    skippedIntervals: clock.skippedIntervals + (work ? 1 : 0),
  };
}

// The clock ended at `now`, where it was, a pause counted up to then.
export function endClock(clock: BlockClock, now: Date): BlockClock {
  return { ...resumeClock(clock, now), endedAt: now };
}
