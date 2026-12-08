import { muscleGroups } from '@/core/tracker';

import { muscleGroupsLine } from './category-labels';

describe("A Category's muscle groups, on its row", () => {
  it('name its one group', () => {
    expect(muscleGroupsLine(['back'])).toBe('Back');
  });

  it("name several in the library's order, however they came", () => {
    expect(muscleGroupsLine(['biceps', 'back'])).toBe('Back · Biceps');
    expect(muscleGroupsLine(['triceps', 'chest', 'shoulders'])).toBe('Chest · Shoulders · Triceps');
  });

  it('say every muscle group when it has all ten', () => {
    expect(muscleGroupsLine([...muscleGroups].reverse())).toBe('Every muscle group');
  });
});
