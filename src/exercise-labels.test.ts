import type { BestAndLast, Exercise } from './core/tracker';
import { choosingLines, otherGroupsLine } from './exercise-labels';

describe('The lines under an Exercise to choose', () => {
  // The clock is read only to know this year.
  beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 11, 29, 9, 0) }));
  afterEach(() => jest.useRealTimers());

  const benchPress = { muscleGroup: 'chest', trackingType: 'weighted', isCustom: false } as const;
  const pullUp = { muscleGroup: 'back', trackingType: 'bodyweight', isCustom: false } as const;
  const kg = (weight: number | null, reps: number): BestAndLast['best'] => ({
    weight,
    weightUnit: 'kg',
    reps,
    displayWeight: weight === null ? null : { value: weight, unit: 'kg' },
  });
  // The lines with plain spaces: a Set and a date have ones that don't break.
  const linesOf = (
    exercise: Pick<Exercise, 'muscleGroup' | 'trackingType' | 'isCustom'>,
    done?: BestAndLast,
  ) => choosingLines(exercise, done).map(line => line.replaceAll('\u00a0', ' '));

  it('are its best Set, then its last with the date', () => {
    const done = { best: kg(80, 8), last: { ...kg(75, 8), localDate: '2026-12-22' } };

    expect(linesOf(benchPress, done)).toEqual(['Best 80 kg × 8', 'Last 75 kg × 8, 22 Dec']);
    expect(linesOf({ ...benchPress, isCustom: true }, done)).toHaveLength(2);
  });

  it('say added weight, or bodyweight alone, and the year of a date in another', () => {
    const done = { best: kg(10, 6), last: { ...kg(null, 12), localDate: '2025-12-22' } };

    expect(linesOf(pullUp, done)).toEqual([
      'Best Bodyweight + 10 kg × 6',
      'Last Bodyweight × 12, 22 Dec 2025',
    ]);
  });

  it('break only before the date', () => {
    const [best, last] = choosingLines(benchPress, {
      best: kg(80, 8),
      last: { ...kg(75, 8), localDate: '2026-12-22' },
    });

    expect(best.split(' ')).toHaveLength(2);
    expect(last.split(' ')).toHaveLength(3);
  });

  it('break after "Bodyweight" too, as a narrow phone has no room for the whole Set', () => {
    const [best] = choosingLines(pullUp, {
      best: kg(22.5, 6),
      last: { ...kg(22.5, 6), localDate: '2026-12-22' },
    });

    expect(best.split(' ').slice(0, 2)).toEqual(['Best', 'Bodyweight']);
    expect(best.split(' ')).toHaveLength(3);
  });

  it("are its details while it's never been done, with the lifter's own marked", () => {
    expect(linesOf(benchPress)).toEqual(['Chest · Weighted']);
    expect(linesOf({ ...benchPress, isCustom: true })).toEqual(['Chest · Weighted · Custom']);
  });
});


describe("What a search finds outside a Category's muscle groups", () => {
  it('is named, up to three, then how many more', () => {
    const named = (...names: string[]) => names.map(name => ({ name }));

    expect(otherGroupsLine(named('Dumbbell Row'))).toBe('Dumbbell Row');
    expect(otherGroupsLine(named('Dumbbell Row', 'Seated Cable Row'))).toBe(
      'Dumbbell Row, Seated Cable Row',
    );
    expect(otherGroupsLine(named('A', 'B', 'C'))).toBe('A, B, C');
    expect(otherGroupsLine(named('A', 'B', 'C', 'D', 'E'))).toBe('A, B, C and 2 more');
  });
});
