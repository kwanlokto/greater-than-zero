import { createTestDatabase } from '@/core/test-database';
import { startWorkoutWith } from '@/core/test-helpers';
import { createTracker } from '@/core/tracker';

import { categoryNamed, newCategoryFor } from './new-category';
import { draftOf, splitDrafts } from './split-draft';

describe('A name typed to add a Category', () => {
  it('takes the Category the lifter has by it, whatever its capitals', async () => {
    const tracker = createTracker(createTestDatabase());
    const pull = await tracker.createCategory('Pull', ['back', 'biceps']);

    expect(await categoryNamed(tracker, ' pULL ')).toEqual({ take: pull.id });
  });

  it('opens New category for any other name, as typed but trimmed', async () => {
    const tracker = createTracker(createTestDatabase());

    expect(await categoryNamed(tracker, '  Chest & Back ')).toEqual({ make: 'Chest & Back' });
  });

  it('does nothing for a blank name', async () => {
    const tracker = createTracker(createTestDatabase());

    expect(await categoryNamed(tracker, '   ')).toBeUndefined();
  });
});

describe('New category', () => {
  it('puts the Workout it was opened for in the new Category, back past Category', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout } = await startWorkoutWith(tracker, 'Barbell Row');
    const opened = newCategoryFor({ workoutId: workout.id });

    await opened?.create(tracker, { name: 'Pull', muscleGroups: ['back', 'biceps'] });

    expect(opened?.screensBack).toBe(2);
    expect(await tracker.getWorkout(workout.id)).toMatchObject({ categoryName: 'Pull' });
  });

  it("adds the new Category to the Split's draft it was opened for, back to Add category", async () => {
    const tracker = createTracker(createTestDatabase());
    const split = await tracker.createSplit('PPL');
    const saved = await tracker.getSplit(split.id);
    if (!saved) throw new Error('No such Split');
    splitDrafts.open(split.id, draftOf(saved));
    const opened = newCategoryFor({ splitId: split.id });

    await opened?.create(tracker, { name: 'Legs', muscleGroups: ['quads'] });

    expect(opened?.screensBack).toBe(1);
    expect(splitDrafts.get(split.id)?.categories).toEqual([
      { name: 'Legs', muscleGroups: ['quads'] },
    ]);
    expect((await tracker.getSplit(split.id))?.entries).toEqual([]);
    splitDrafts.close(split.id);
  });

  it('is for nothing when opened for neither', () => {
    expect(newCategoryFor({})).toBeUndefined();
  });
});
