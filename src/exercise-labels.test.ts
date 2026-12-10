import { otherGroupsLine } from './exercise-labels';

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
