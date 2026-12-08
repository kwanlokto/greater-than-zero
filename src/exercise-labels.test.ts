import { otherMatchesLine } from './exercise-labels';

describe("A search a Category's list found nothing for", () => {
  it('says how many other Exercises match', () => {
    expect(otherMatchesLine(1)).toBe('1 other exercise matches.');
    expect(otherMatchesLine(3)).toBe('3 other exercises match.');
  });
});
