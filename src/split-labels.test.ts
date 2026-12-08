import type { Exercise } from '@/core/tracker';

import {
  builtInCategoryLine,
  describeBuiltInOrder,
  nextUpLine,
  startsWithCount,
  startsWithSource,
} from './split-labels';

// Exercises for the labels that go only by their names.
function exercises(...names: string[]): Exercise[] {
  return names.map(name => ({
    id: name,
    name,
    trackingType: 'weighted',
    muscleGroup: 'chest',
    isCustom: false,
    defaultRestSeconds: null,
    minReps: 8,
    maxReps: 12,
  }));
}

describe('What starting a Category brings, under its name on a Split', () => {
  it('counts its Exercises', () => {
    expect(
      startsWithCount({ from: 'built-in split', exercises: exercises('Squat', 'Leg Press') }),
    ).toBe('2 exercises');
    expect(startsWithCount({ from: 'edit', exercises: exercises('Squat') })).toBe('1 exercise');
  });

  it('says it starts empty with none', () => {
    expect(startsWithCount({ from: 'nothing', exercises: [] })).toBe('Starts empty');
    expect(startsWithCount({ from: 'edit', exercises: [] })).toBe('Starts empty');
  });
});

describe("Next up's line on Today", () => {
  const today = '2026-12-07';

  it("says when its latest Workout was done, then that Workout's Exercises", () => {
    expect(
      nextUpLine(
        {
          from: 'latest workout',
          workout: { id: 'w', localDate: '2026-12-06' },
          exercises: exercises('Bench Press', 'Dip'),
        },
        today,
      ),
    ).toBe('yesterday · Bench Press, Dip');
  });

  it('says the lifter edited what it starts with', () => {
    expect(nextUpLine({ from: 'edit', exercises: exercises('Bench Press', 'Dip') }, today)).toBe(
      'Edited · Bench Press, Dip',
    );
    expect(nextUpLine({ from: 'edit', exercises: [] }, today)).toBe('Edited: starts empty');
  });

  it("says it's not done yet, with its starting Exercises", () => {
    expect(
      nextUpLine({ from: 'built-in split', exercises: exercises('Deadlift', 'Pull-up') }, today),
    ).toBe('Not done yet · Deadlift, Pull-up');
    expect(nextUpLine({ from: 'nothing', exercises: [] }, today)).toBe(
      'Not done yet: starts empty',
    );
  });
});

describe("Where a Category's Exercises come from, under them as the lifter edits them", () => {
  const today = '2026-12-07';

  it('names its latest Workout by when it was done', () => {
    expect(
      startsWithSource(
        {
          from: 'latest workout',
          workout: { id: 'w', localDate: '2026-12-04' },
          exercises: exercises('Squat'),
        },
        today,
      ),
    ).toBe('From your latest workout, 3 days ago');
  });

  it('says the lifter set them, or that they came with a built-in split', () => {
    expect(startsWithSource({ from: 'edit', exercises: exercises('Squat') }, today)).toBe(
      'As you set them',
    );
    expect(
      startsWithSource({ from: 'built-in split', exercises: exercises('Squat') }, today),
    ).toBe('From the built-in split');
  });

  it('says it starts empty with none of those', () => {
    expect(startsWithSource({ from: 'nothing', exercises: [] }, today)).toBe('Starts empty');
  });

  it('says the lifter took them all out, when that left none', () => {
    expect(startsWithSource({ from: 'edit', exercises: [] }, today)).toBe('You took them all out');
  });
});

describe('A built-in Split in the list to pick from', () => {
  it('shows its Categories in order', () => {
    expect(
      describeBuiltInOrder({
        id: 'ppl',
        name: 'Push / Pull / Legs',
        categories: [
          { id: 'push', name: 'Push' },
          { id: 'pull', name: 'Pull' },
          { id: 'legs', name: 'Legs' },
        ],
      }),
    ).toBe('Push → Pull → Legs');
  });
});

describe("A built-in Split's Category in its preview", () => {
  it('lists its starting Exercises', () => {
    expect(
      builtInCategoryLine({
        startingExercises: exercises('Overhead Press', 'Lateral Raise'),
        keepsYours: null,
      }),
    ).toBe('Overhead Press, Lateral Raise');
  });

  it("says the lifter's latest Workout repeats instead, once they've done it", () => {
    expect(
      builtInCategoryLine({
        startingExercises: exercises('Overhead Press', 'Lateral Raise'),
        keepsYours: {
          from: 'latest workout',
          workout: { id: 'w', localDate: '2026-12-04' },
          exercises: exercises('Dumbbell Shoulder Press'),
        },
      }),
    ).toBe('Done before: repeats your latest workout');
  });

  it('says the Exercises the lifter set start it instead', () => {
    expect(
      builtInCategoryLine({
        startingExercises: exercises('Overhead Press', 'Lateral Raise'),
        keepsYours: { from: 'edit', exercises: exercises('Arnold Press') },
      }),
    ).toBe('Edited: starts with your exercises');
  });

  it('says it starts empty instead, when the lifter took every Exercise out', () => {
    expect(
      builtInCategoryLine({
        startingExercises: exercises('Overhead Press', 'Lateral Raise'),
        keepsYours: { from: 'edit', exercises: [] },
      }),
    ).toBe('Edited: starts empty');
  });
});
