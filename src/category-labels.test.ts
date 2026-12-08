import { muscleGroups } from '@/core/tracker';

import { muscleGroupsLine } from './category-labels';

describe("A Category's muscle groups, on its row", () => {
  it('name its one group', () => {
    expect(muscleGroupsLine(['back'])).toBe('Back');
  });

  // A no-break space before each dot keeps it on the line of the group before
  // it, so a wrapped line never starts with one.
  it("name several in the library's order, however they came", () => {
    expect(muscleGroupsLine(['biceps', 'back'])).toBe('Back\u00a0· Biceps');
    expect(muscleGroupsLine(['triceps', 'chest', 'shoulders'])).toBe(
      'Chest\u00a0· Shoulders\u00a0· Triceps',
    );
  });

  it('say every muscle group when it has all ten', () => {
    expect(muscleGroupsLine([...muscleGroups].reverse())).toBe('Every muscle group');
  });
});
