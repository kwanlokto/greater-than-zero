import type { BlockSetup } from '@/core/tracker';

import {
  draftOf,
  fieldsOf,
  newDraft,
  readDraft,
  withExerciseAdded,
  withExerciseBox,
  withExerciseMoved,
  withExerciseRemoved,
  withFormat,
  withNumber,
} from './interval-block-draft';

const burpee = { id: 'burpee', name: 'Burpee', trackingType: 'bodyweight' as const };
const swing = { id: 'swing', name: 'Kettlebell Swing', trackingType: 'weighted' as const };

describe('New interval block (S46)', () => {
  it('starts as a HIIT of 40 s work, 20 s rest, 3 rounds and 60 s between rounds', () => {
    const draft = newDraft();

    expect(draft.format).toBe('hiit');
    expect(fieldsOf('hiit').map(field => [field.label, draft.numbers.hiit[field.key]])).toEqual([
      ['Work', '40'],
      ['Rest', '20'],
      ['Rounds', '3'],
      ['Rest between rounds', '60'],
    ]);
  });

  it('starts each format at its own numbers', () => {
    const { numbers } = newDraft();

    expect(numbers.tabata).toEqual({
      work: '20',
      rest: '10',
      intervals: '8',
      tabatas: '1',
      restBetween: '60',
    });
    expect(numbers.emom).toEqual({ length: '10', every: '60' });
    expect(numbers.amrap).toEqual({ length: '10' });
  });

  it('keeps what was typed for a format while another is picked', () => {
    let draft = withNumber(newDraft(), 'rounds', '5');
    draft = withFormat(draft, 'tabata');
    draft = withFormat(draft, 'hiit');

    expect(draft.numbers.hiit.rounds).toBe('5');
  });

  it('reads as a block to add once its boxes are filled', () => {
    let draft = withExerciseAdded(newDraft(), swing, 'kg');
    draft = withExerciseAdded(draft, burpee, 'kg');
    expect(readDraft(draft)).toEqual({});

    draft = withExerciseBox(draft, 0, 'weight', '16');

    expect(readDraft(draft).values).toEqual({
      settings: {
        format: 'hiit',
        workSeconds: 40,
        restSeconds: 20,
        rounds: 3,
        restBetweenSeconds: 60,
      },
      exercises: [
        { exerciseId: 'swing', weight: 16, weightUnit: 'kg', targetReps: null },
        { exerciseId: 'burpee', weight: null, weightUnit: 'kg', targetReps: null },
      ],
    });
  });

  it('takes EMOM and AMRAP lengths in minutes, and needs their targets', () => {
    let draft = withFormat(withExerciseAdded(newDraft(), burpee, 'lb'), 'emom');
    draft = withNumber(draft, 'every', '90');
    draft = withNumber(draft, 'length', '9');
    expect(readDraft(draft)).toEqual({});

    draft = withExerciseBox(draft, 0, 'targetReps', '12');

    expect(readDraft(draft).values).toEqual({
      settings: { format: 'emom', lengthSeconds: 540, periodSeconds: 90 },
      exercises: [{ exerciseId: 'burpee', weight: null, weightUnit: 'lb', targetReps: 12 }],
    });
  });

  it("says what's wrong once the boxes are filled", () => {
    let draft = withFormat(withExerciseAdded(newDraft(), burpee, 'kg'), 'emom');
    draft = withExerciseBox(draft, 0, 'targetReps', '10');
    draft = withNumber(draft, 'every', '90');

    expect(readDraft(draft).problem).toBe('The length must be a whole number of periods');
    expect(readDraft(withNumber(newDraft(), 'rounds', '3')).problem).toBe(
      'An interval block needs at least one exercise',
    );
  });

  it('adds, moves and removes its Exercises', () => {
    let draft = withExerciseAdded(newDraft(), burpee, 'kg');
    draft = withExerciseAdded(draft, swing, 'kg');
    draft = withExerciseMoved(draft, 1, 0);
    expect(draft.exercises.map(exercise => exercise.name)).toEqual(['Kettlebell Swing', 'Burpee']);

    draft = withExerciseRemoved(draft, 0);
    expect(draft.exercises.map(exercise => exercise.name)).toEqual(['Burpee']);
  });

  it("opens on a block's setup to change it, reading back the same", () => {
    const setup: BlockSetup = {
      settings: { format: 'amrap', lengthSeconds: 720 },
      exercises: [
        { exerciseId: 'swing', weight: 35, weightUnit: 'lb', targetReps: 15 },
        { exerciseId: 'burpee', weight: null, weightUnit: 'kg', targetReps: 10 },
      ],
    };

    const draft = draftOf(setup, [swing, burpee]);

    expect(draft.format).toBe('amrap');
    expect(draft.numbers.amrap.length).toBe('12');
    expect(draft.numbers.hiit.work).toBe('40');
    expect(readDraft(draft).values).toEqual(setup);
  });
});
