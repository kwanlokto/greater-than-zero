import {
  clockNotStarted,
  formatWeight,
  groupsOf,
  readClock,
  resultOf,
  type BlockResult,
  type ExerciseEntry,
  type BlockSettings,
  type ClockReading,
  type IntervalBlock,
  type IntervalFormat,
  type LastBlockResult,
  type Phase,
  type Weight,
} from '@/core/tracker';
import { counted } from '@/counted';
import { formatDuration } from '@/durations';

// What an Interval block's page, Past Workout (S11) and Today's Done card say
// of a block: its format and length, the phase and how far in it is, and
// what it came to.

export const formatNames: Record<IntervalFormat, string> = {
  hiit: 'HIIT',
  tabata: 'Tabata',
  emom: 'EMOM',
  amrap: 'AMRAP',
};

// What each format is, under its chip on New interval block (S46).
export const formatAbout: Record<IntervalFormat, string> = {
  hiit: 'Work and rest for each exercise in turn, round after round.',
  tabata: 'Short work and rest, the exercises in turn, interval after interval.',
  emom: "Each period, an exercise's reps, then rest until the next.",
  amrap: 'As many rounds of the exercises as you can in the time.',
};

// Whole minutes, rounded up: a Tabata's 3:50 is "4 min".
function minutes(ms: number): string {
  return `${Math.max(1, Math.ceil(ms / 60_000))} min`;
}

// "Tabata · 4 min": the format, and how long the block runs, get-ready left
// out. What a block is headed wherever it's shown.
export function blockTitle(settings: BlockSettings, exerciseCount: number): string {
  const { blockMsLeft } = readClock(settings, exerciseCount, clockNotStarted, new Date(0));
  return `${formatNames[settings.format]} · ${minutes(blockMsLeft)}`;
}

// "40 s", "90 s", "1 min", "2:30 min".
function span(seconds: number): string {
  if (seconds < 60 || (seconds < 120 && seconds % 60 !== 0)) return `${seconds} s`;
  return seconds % 60 === 0 ? `${seconds / 60} min` : `${formatDuration(seconds)} min`;
}

// "20 s rest", or "no rest" for none.
function rest(seconds: number): string {
  return seconds === 0 ? 'no rest' : `${span(seconds)} rest`;
}

// "1 min between rounds"; nothing for none, as the clock then rests between
// them as between intervals (see lineOf).
function restBetween(seconds: number, said: 'between rounds' | 'between'): string[] {
  return seconds === 0 ? [] : [`${span(seconds)} ${said}`];
}

// The block's numbers before it starts: a line for its card, short enough for
// one line there, and when it rests between rounds or has several Tabatas,
// another for under it.
export function settingsLines(settings: BlockSettings): string[] {
  switch (settings.format) {
    case 'hiit':
      return [
        [
          `${span(settings.workSeconds)} work`,
          rest(settings.restSeconds),
          counted(settings.rounds, 'round'),
        ].join(' · '),
        ...restBetween(settings.restBetweenSeconds, 'between rounds'),
      ];
    case 'tabata':
      return [
        [
          `${span(settings.workSeconds)} work`,
          rest(settings.restSeconds),
          counted(settings.intervals, 'interval'),
        ].join(' · '),
        ...(settings.tabatas > 1
          ? [
              [
                counted(settings.tabatas, 'Tabata'),
                ...restBetween(settings.restBetweenSeconds, 'between'),
              ].join(' · '),
            ]
          : []),
      ];
    case 'emom':
      return [`Every ${span(settings.periodSeconds)} for ${span(settings.lengthSeconds)}`];
    case 'amrap':
      return [`As many rounds as you can in ${span(settings.lengthSeconds)}`];
  }
}

// One of the block's Exercises, under its name: "24 kg · 15 reps", its
// weight and its target, or whichever it has.
export function partLine(weight: Weight | null, targetReps: number | null): string | undefined {
  const parts = [weight && formatWeight(weight), targetReps !== null && `${targetReps} reps`];
  const said = parts.filter(part => typeof part === 'string');
  return said.length > 0 ? said.join(' · ') : undefined;
}

// Under an EMOM minute's reps: its Exercise, and the target before it once
// the reps differ from it, so a long name loses its end, not the target.
export function periodRepsLine(name: string, reps: number, target: number): string {
  return reps === target ? name : `Target ${target} · ${name}`;
}

// What the large countdown is headed with, read from across the room.
export function phaseLabel(phase: Phase): string {
  switch (phase) {
    case 'not started':
      return 'READY';
    case 'get ready':
      return 'GET READY';
    case 'work':
      return 'WORK';
    case 'rest':
    case 'round rest':
      return 'REST';
    case 'done':
      return 'DONE';
  }
}

// How far in the block is: "Round 2 of 3", "Interval 3 of 8", "Minute 4 of
// 10", or for an EMOM of other periods "Round 4 of 6". An AMRAP counts its
// rounds done. Nothing once it's done. Which Tabata is tabataLine's.
export function countLine(
  block: Pick<IntervalBlock, 'settings' | 'roundsDone'>,
  reading: Pick<ClockReading, 'count' | 'phase'>,
): string | undefined {
  const { settings } = block;
  if (reading.phase === 'done') return undefined;
  if (settings.format === 'amrap') return `${counted(block.roundsDone, 'round')} done`;
  const { count } = reading;
  if (!count) return undefined;
  const of = `${count.at} of ${count.of}`;
  switch (settings.format) {
    case 'hiit':
      return `Round ${of}`;
    case 'tabata':
      return `Interval ${of}`;
    case 'emom':
      return periodName(settings, of);
  }
}

// "Tabata 2 of 3", after the count, for a block of more than one Tabata.
export function tabataLine(reading: Pick<ClockReading, 'tabata'>): string | undefined {
  const { tabata } = reading;
  return tabata ? `Tabata ${tabata.at} of ${tabata.of}` : undefined;
}

// What an EMOM's periods are called: minutes, or rounds when they're longer
// or shorter.
function periodWord(settings: BlockSettings): string {
  return settings.format === 'emom' && settings.periodSeconds !== 60 ? 'round' : 'minute';
}

// "Minute 4", or for an EMOM of other periods "Round 4"; "Minute 4 of 10".
export function periodName(settings: BlockSettings, which: number | string): string {
  const word = periodWord(settings);
  return `${word[0].toUpperCase()}${word.slice(1)} ${which}`;
}

// The Exercise being done, by name, or in a rest or the get-ready "Next: Box
// Jump", the one coming. Nothing for an AMRAP, done at the lifter's pace,
// nor once the block is done.
export function exerciseNow(
  names: string[],
  reading: Pick<ClockReading, 'phase' | 'exercise'>,
): string | undefined {
  const { phase, exercise } = reading;
  if (exercise === null || phase === 'done') return undefined;
  return phase === 'work' ? names[exercise] : `Next: ${names[exercise]}`;
}

// Under exerciseNow's, the Exercise after it, "Then Burpee", or "Last one".
export function exerciseAfter(
  names: string[],
  reading: Pick<ClockReading, 'phase' | 'exercise' | 'next'>,
): string | undefined {
  const { phase, exercise, next } = reading;
  if (exercise === null || phase === 'done') return undefined;
  return next === null ? 'Last one' : `Then ${names[next]}`;
}

// The countdown: the time left in the phase, as "0:35".
export function countdown(reading: Pick<ClockReading, 'phaseMsLeft'>): string {
  return formatDuration(reading.phaseMsLeft / 1000);
}

// What a block came to in a line: "8 intervals · 2:40 work · 3:50 in all",
// "10 minutes · 98 reps · 9 of 10 on target", "6 rounds + 4 · 10:00".
export function resultLine(result: BlockResult, settings: BlockSettings): string {
  switch (result.format) {
    case 'hiit':
    case 'tabata':
      return [
        counted(result.intervalsDone, 'interval'),
        `${formatDuration(result.workMs / 1000)} work`,
        `${formatDuration(result.totalMs / 1000)} in all`,
      ].join(' · ');
    case 'emom':
      return [
        counted(result.periodsDone, periodWord(settings)),
        counted(result.totalReps, 'rep'),
        `${result.onTarget} of ${result.periodsDone} on target`,
      ].join(' · ');
    case 'amrap':
      return [roundsAndReps(result), formatDuration(result.totalMs / 1000)].join(' · ');
  }
}

// "6 rounds + 4", or "6 rounds" with no reps over given.
function roundsAndReps(result: Extract<BlockResult, { format: 'amrap' }>): string {
  const rounds = counted(result.rounds, 'round');
  return result.extraReps ? `${rounds} + ${result.extraReps}` : rounds;
}

// What a block came to in a few words, to beat: "6 rounds + 4", "98 reps",
// "8 intervals", or with reps typed "8 intervals · 120 reps".
export function resultSummary(result: BlockResult): string {
  switch (result.format) {
    case 'hiit':
    case 'tabata': {
      const typed = result.repsByExercise.filter((reps): reps is number => reps !== null);
      const reps = typed.reduce((sum, each) => sum + each, 0);
      const intervals = counted(result.intervalsDone, 'interval');
      return typed.length > 0 ? `${intervals} · ${counted(reps, 'rep')}` : intervals;
    }
    case 'emom':
      return counted(result.totalReps, 'rep');
    case 'amrap':
      return roundsAndReps(result);
  }
}

// "Last time: 6 rounds + 4", under the block before it's done again.
export function lastResultLine(last: LastBlockResult | null): string | undefined {
  return last ? `Last time: ${resultSummary(last.result)}` : undefined;
}

// Each Exercise's reps in the block, "Burpee: 30 reps", for EMOM and AMRAP
// always and for HIIT and Tabata where some were typed.
export function repsByExerciseLines(result: BlockResult, names: string[]): string[] {
  return result.repsByExercise.flatMap((reps, index) =>
    reps === null ? [] : [`${names[index]}: ${counted(reps, 'rep')}`],
  );
}

// The Interval blocks the entries are in, each once.
export function blockIdsOf(entries: Pick<ExerciseEntry, 'inBlock'>[]): Set<string> {
  return new Set(entries.flatMap(entry => (entry.inBlock ? [entry.inBlock.block.id] : [])));
}

// Each Interval block of a Workout and what it came to, a line each, under
// the Workout on Today's Done card: "Tabata · 4 min: 8 intervals · 120 reps".
export function blockLines(
  entries: Pick<ExerciseEntry, 'id' | 'supersetId' | 'intervalBlockId' | 'inBlock'>[],
  now: Date,
): string[] {
  return groupsOf(entries).flatMap(group => {
    const block = group[0].inBlock?.block;
    if (!block) return [];
    const result = resultOf(block, group.map(entry => entry.inBlock!), now);
    return [`${blockTitle(block.settings, group.length)}: ${resultSummary(result)}`];
  });
}
