import { describeEaten, eatenParts } from '@/food-labels';

describe('What was eaten of a macro', () => {
  it('is the amount, then the target it counts against', () => {
    const calories = { eaten: 701.4, target: 2400, left: 1698.6 };

    expect(eatenParts('calories', calories)).toEqual(['701', '/ 2400 kcal']);
    expect(describeEaten('calories', calories)).toBe('701 / 2400 kcal');
  });

  it('is the amount and its unit with no target set', () => {
    const protein = { eaten: 29.46, target: null, left: null };

    expect(eatenParts('protein', protein)).toEqual(['29.5', 'g']);
    expect(describeEaten('protein', protein)).toBe('29.5 g');
  });
});
