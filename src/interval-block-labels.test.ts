import { createTestDatabase } from '@/core/test-database';
import { clockAt, findExerciseByName, startWorkoutWith } from '@/core/test-helpers';
import { createTracker, type BlockResult, type BlockSettings } from '@/core/tracker';

import {
  blockLines,
  blockTitle,
  countLine,
  exerciseAfter,
  exerciseNow,
  lastResultLine,
  partLine,
  periodRepsLine,
  phaseLabel,
  repsByExerciseLines,
  resultLine,
  resultSummary,
  settingsLines,
  tabataLine,
} from './interval-block-labels';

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
  tabatas: 1,
  restBetweenSeconds: 60,
};
const emom: BlockSettings = { format: 'emom', lengthSeconds: 600, periodSeconds: 60 };
const amrap: BlockSettings = { format: 'amrap', lengthSeconds: 600 };

describe("A block's title", () => {
  it('names the format and how long it runs, in whole minutes rounded up', () => {
    expect(blockTitle(tabata, 2)).toBe('Tabata · 4 min');
    expect(blockTitle(hiit, 2)).toBe('HIIT · 7 min');
    expect(blockTitle(emom, 2)).toBe('EMOM · 10 min');
    expect(blockTitle(amrap, 3)).toBe('AMRAP · 10 min');
  });
});

describe("A block's numbers", () => {
  it('are said in a line for each format', () => {
    expect(settingsLines(hiit)).toEqual([
      '40 s work · 20 s rest · 3 rounds',
      '1 min between rounds',
    ]);
    // With none between rounds, the rest between them is the usual one.
    expect(settingsLines({ ...hiit, restBetweenSeconds: 0 })).toEqual([
      '40 s work · 20 s rest · 3 rounds',
    ]);
    expect(settingsLines({ ...hiit, restSeconds: 0, restBetweenSeconds: 0 })).toEqual([
      '40 s work · no rest · 3 rounds',
    ]);
    expect(settingsLines(tabata)).toEqual(['20 s work · 10 s rest · 8 intervals']);
    expect(settingsLines({ ...tabata, tabatas: 3 })).toEqual([
      '20 s work · 10 s rest · 8 intervals',
      '3 Tabatas · 1 min between',
    ]);
    expect(settingsLines({ ...tabata, tabatas: 2, restBetweenSeconds: 0 })).toEqual([
      '20 s work · 10 s rest · 8 intervals',
      '2 Tabatas',
    ]);
    expect(settingsLines(emom)).toEqual(['Every 1 min for 10 min']);
    expect(settingsLines({ ...emom, periodSeconds: 90, lengthSeconds: 540 })).toEqual([
      'Every 90 s for 9 min',
    ]);
    expect(settingsLines(amrap)).toEqual(['As many rounds as you can in 10 min']);
  });

  it("give each Exercise's weight and target, if it has them", () => {
    expect(partLine({ value: 24, unit: 'kg' }, 15)).toBe('24 kg · 15 reps');
    expect(partLine(null, 10)).toBe('10 reps');
    expect(partLine({ value: 35, unit: 'lb' }, null)).toBe('35 lb');
    expect(partLine(null, null)).toBeUndefined();
  });
});

describe('The running block', () => {
  it('heads its countdown plainly', () => {
    expect(phaseLabel('work')).toBe('WORK');
    expect(phaseLabel('round rest')).toBe('REST');
    expect(phaseLabel('get ready')).toBe('GET READY');
  });

  it("names an EMOM minute's Exercise, and its target first once the reps differ from it", () => {
    expect(periodRepsLine('Burpee', 10, 10)).toBe('Burpee');
    expect(periodRepsLine('Burpee', 8, 10)).toBe('Target 10 · Burpee');
  });

  it('says how far in it is, for each format', () => {
    const at = { at: 2, of: 3 };
    const reading = { phase: 'work' as const, count: at };
    expect(countLine({ settings: hiit, roundsDone: 0 }, reading)).toBe('Round 2 of 3');
    expect(countLine({ settings: tabata, roundsDone: 0 }, reading)).toBe('Interval 2 of 3');
    expect(countLine({ settings: emom, roundsDone: 0 }, reading)).toBe('Minute 2 of 3');
    expect(countLine({ settings: { ...emom, periodSeconds: 90 }, roundsDone: 0 }, reading)).toBe(
      'Round 2 of 3',
    );
    expect(countLine({ settings: amrap, roundsDone: 4 }, { ...reading, count: null })).toBe(
      '4 rounds done',
    );
  });

  it('says which Tabata, on a line of its own, when there are more than one', () => {
    expect(tabataLine({ tabata: { at: 1, of: 2 } })).toBe('Tabata 1 of 2');
    expect(tabataLine({ tabata: null })).toBeUndefined();
  });

  it('names the Exercise being done, or the one coming in a rest', () => {
    const names = ['Burpee', 'Box Jump'];
    expect(exerciseNow(names, { phase: 'work', exercise: 0 })).toBe('Burpee');
    expect(exerciseNow(names, { phase: 'rest', exercise: 1 })).toBe('Next: Box Jump');
    expect(exerciseNow(names, { phase: 'get ready', exercise: 0 })).toBe('Next: Burpee');
    expect(exerciseNow(names, { phase: 'work', exercise: null })).toBeUndefined();
    expect(exerciseNow(names, { phase: 'done', exercise: null })).toBeUndefined();
  });

  it('names the Exercise after that one, or says it is the last', () => {
    const names = ['Burpee', 'Box Jump'];
    expect(exerciseAfter(names, { phase: 'work', exercise: 0, next: 1 })).toBe('Then Box Jump');
    expect(exerciseAfter(names, { phase: 'rest', exercise: 1, next: 0 })).toBe('Then Burpee');
    expect(exerciseAfter(names, { phase: 'work', exercise: 1, next: null })).toBe('Last one');
    expect(exerciseAfter(names, { phase: 'work', exercise: null, next: null })).toBeUndefined();
  });
});

describe("A block's result", () => {
  const amrapResult = {
    format: 'amrap' as const,
    rounds: 6,
    extraReps: 4,
    totalMs: 600_000,
    repsByExercise: [64, 60],
  };

  it('is said in a line, the periods of an EMOM by minute unless they are longer or shorter', () => {
    expect(
      resultLine(
        {
          format: 'tabata',
          intervalsDone: 8,
          workMs: 160_000,
          totalMs: 230_000,
          repsByExercise: [null],
        },
        tabata,
      ),
    ).toBe('8 intervals · 2:40 work · 3:50 in all');
    const emomResult: BlockResult = {
      format: 'emom',
      periodsDone: 10,
      periods: 10,
      totalReps: 98,
      onTarget: 9,
      repsByExercise: [98],
      byPeriod: [],
    };
    expect(resultLine(emomResult, emom)).toBe('10 minutes · 98 reps · 9 of 10 on target');
    expect(resultLine(emomResult, { format: 'emom', lengthSeconds: 900, periodSeconds: 90 })).toBe(
      '10 rounds · 98 reps · 9 of 10 on target',
    );
    expect(resultLine(amrapResult, amrap)).toBe('6 rounds + 4 · 10:00');
  });

  it('is summed up to beat next time', () => {
    expect(lastResultLine({ localDate: '2026-12-10', result: amrapResult })).toBe(
      'Last time: 6 rounds + 4',
    );
    expect(resultSummary({ ...amrapResult, extraReps: null })).toBe('6 rounds');
    expect(
      resultSummary({
        format: 'hiit',
        intervalsDone: 6,
        workMs: 0,
        totalMs: 0,
        repsByExercise: [30, null],
      }),
    ).toBe('6 intervals · 30 reps');
    expect(lastResultLine(null)).toBeUndefined();
  });

  it("gives each Exercise's reps where there are some", () => {
    expect(repsByExerciseLines(amrapResult, ['Burpee', 'Box Jump'])).toEqual([
      'Burpee: 64 reps',
      'Box Jump: 60 reps',
    ]);
    expect(
      repsByExerciseLines(
        { format: 'hiit', intervalsDone: 6, workMs: 0, totalMs: 0, repsByExercise: [null, 1] },
        ['Burpee', 'Box Jump'],
      ),
    ).toEqual(['Box Jump: 1 rep']);
  });
});

describe("A done Workout's blocks", () => {
  it("each have a line of what they came to, in the Workout's order", async () => {
    const clock = clockAt('2026-12-12T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const { workout, entry: squat } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(squat.id, { weight: 100, reps: 5 }, 'kg');
    await tracker.endExercise(squat.id);
    const exercises = [];
    for (const name of ['Burpee', 'Jumping Jack']) {
      const { id } = await findExerciseByName(tracker, name);
      exercises.push({ exerciseId: id, weight: null, weightUnit: 'kg' as const, targetReps: 10 });
    }
    const block = await tracker.addIntervalBlock(workout.id, { settings: amrap, exercises });
    await tracker.startIntervalBlock(block.id);
    clock.setTime('2026-12-12T18:11:00-05:00');
    await tracker.setAmrapResult(block.id, { rounds: 6, extraReps: 4 });
    await tracker.finishWorkout(workout.id);

    const done = await tracker.getWorkout(workout.id);

    expect(blockLines(done!.entries, clock.now())).toEqual(['AMRAP · 10 min: 6 rounds + 4']);
  });
});
