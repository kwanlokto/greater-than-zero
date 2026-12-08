import { muscleGroups } from '@/core/tracker';

import {
  muscleGroupFrom,
  narrowingFor,
  offersAllExercises,
  startingGroupFor,
} from './exercise-narrowing';

// What each chip reads, and the muscle groups it lists: 'all' for every one.
function chipsOf(narrowing: ReturnType<typeof narrowingFor>) {
  return narrowing.chips.map(({ label, muscleGroups: groups }) => [label, groups ?? 'all']);
}

function firstOf(narrowing: ReturnType<typeof narrowingFor>) {
  return narrowing.chips.find(chip => chip.key === narrowing.firstKey)?.label;
}

describe('Choose exercise, for a Category of several muscle groups', () => {
  const pull = narrowingFor({ name: 'Pull', muscleGroups: ['back', 'biceps'] });

  it('offers the Category, each of its groups, then all exercises', () => {
    expect(chipsOf(pull)).toEqual([
      ['Pull', ['back', 'biceps']],
      ['Back', ['back']],
      ['Biceps', ['biceps']],
      ['All exercises', 'all'],
    ]);
  });

  it('starts on the Category, all its groups at once', () => {
    expect(firstOf(pull)).toBe('Pull');
  });
});

describe('Choose exercise, for a Category of one muscle group', () => {
  const chest = narrowingFor({ name: 'Chest Day', muscleGroups: ['chest'] });

  it('offers that group, then all exercises, and starts on the group', () => {
    expect(chipsOf(chest)).toEqual([
      ['Chest', ['chest']],
      ['All exercises', 'all'],
    ]);
    expect(firstOf(chest)).toBe('Chest');
  });
});

describe('Choose exercise with nothing to narrow', () => {
  const asToday = [['All', 'all'], ...muscleGroups.map(group => [expect.any(String), [group]])];

  it('is as it was for a Workout in no Category, starting on All', () => {
    const none = narrowingFor(null);

    expect(chipsOf(none)).toEqual(asToday);
    expect(firstOf(none)).toBe('All');
  });

  it('is as it was for a Category of every muscle group', () => {
    const everything = narrowingFor({ name: 'Full Body', muscleGroups: [...muscleGroups] });

    expect(chipsOf(everything)).toEqual(asToday);
    expect(firstOf(everything)).toBe('All');
  });
});

describe('A new exercise made from Choose exercise', () => {
  it('starts with the muscle group when the list is narrowed to one', () => {
    expect(startingGroupFor({ key: 'biceps', label: 'Biceps', muscleGroups: ['biceps'] })).toBe(
      'biceps',
    );
  });

  it('is handed the group as a route parameter, taken only when it is one', () => {
    expect(muscleGroupFrom('biceps')).toBe('biceps');
    expect(muscleGroupFrom('arms')).toBeUndefined();
    expect(muscleGroupFrom(undefined)).toBeUndefined();
  });

  it('starts with none when the list has several groups, or all of them', () => {
    expect(
      startingGroupFor({ key: 'category', label: 'Pull', muscleGroups: ['back', 'biceps'] }),
    ).toBeUndefined();
    expect(startingGroupFor({ key: 'all', label: 'All exercises' })).toBeUndefined();
  });
});

describe("A list a Category narrowed that found nothing", () => {
  const pull = narrowingFor({ name: 'Pull', muscleGroups: ['back', 'biceps'] });
  const [pullChip, backChip, , everything] = pull.chips;

  it('offers all exercises when the library has some to find', () => {
    expect(offersAllExercises({ narrowing: pull, chip: pullChip, listed: 0, inLibrary: 2 })).toBe(
      true,
    );
    expect(offersAllExercises({ narrowing: pull, chip: backChip, listed: 0, inLibrary: 2 })).toBe(
      true,
    );
  });

  it("doesn't when it lists some, when the library has none either, or when it's every exercise", () => {
    expect(offersAllExercises({ narrowing: pull, chip: pullChip, listed: 1, inLibrary: 3 })).toBe(
      false,
    );
    expect(offersAllExercises({ narrowing: pull, chip: pullChip, listed: 0, inLibrary: 0 })).toBe(
      false,
    );
    expect(
      offersAllExercises({ narrowing: pull, chip: everything, listed: 0, inLibrary: 0 }),
    ).toBe(false);
  });

  it("doesn't when no Category narrowed it, as the library's own chips never did", () => {
    const none = narrowingFor(null);
    const [, chestChip] = none.chips;

    expect(offersAllExercises({ narrowing: none, chip: chestChip, listed: 0, inLibrary: 2 })).toBe(
      false,
    );
  });
});
