import type { Exercise } from '@/core/tracker';

import {
  builtInCategoryLine,
  describeBuiltInOrder,
  notDoneYetLine,
  startsWithLine,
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
  it("lists its latest Workout's Exercises, each once", () => {
    expect(
      startsWithLine({
        from: 'latest workout',
        exercises: exercises('Bench Press', 'Dip', 'Bench Press'),
      }),
    ).toBe('Bench Press, Dip');
  });

  it("says it isn't done yet, then lists its starting Exercises", () => {
    expect(
      startsWithLine({ from: 'starting exercises', exercises: exercises('Squat', 'Leg Press') }),
    ).toBe('Not done yet · Squat, Leg Press');
  });

  it('says it starts empty with neither', () => {
    expect(startsWithLine(null)).toBe('Not done yet: starts empty');
  });
});

describe("Next up's line for a Category not done yet", () => {
  it('lists its starting Exercises', () => {
    expect(notDoneYetLine(exercises('Deadlift', 'Pull-up'))).toBe(
      'Not done yet · Deadlift, Pull-up',
    );
  });

  it('says it starts empty without them', () => {
    expect(notDoneYetLine([])).toBe('Not done yet: starts empty');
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
        alreadyDone: false,
      }),
    ).toBe('Overhead Press, Lateral Raise');
  });

  it("says the lifter's latest Workout repeats instead, once they've done it", () => {
    expect(
      builtInCategoryLine({
        startingExercises: exercises('Overhead Press', 'Lateral Raise'),
        alreadyDone: true,
      }),
    ).toBe('Done before: repeats your latest workout');
  });
});
