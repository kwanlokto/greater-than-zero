import { createTestDatabase } from './test-database';
import {
  clockAt,
  createCategoryCalled,
  createSplitWith,
  deleteCategoryAsOlderAppsDid,
  doCategoryWorkout,
  doWorkout,
  startNextUp,
  startTestWorkout,
  startWorkoutWith,
} from './test-helpers';
import { createTracker, type Tracker } from './tracker';

async function nextUpName(tracker: Tracker) {
  return (await tracker.getNextUp())?.name ?? null;
}

describe('Next up', () => {
  it("is the active Split's first Category before any Workout in one of them", async () => {
    const tracker = createTracker(createTestDatabase());
    const { split } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);

    await tracker.setActiveSplit(split.id);

    expect(await nextUpName(tracker)).toBe('Push');
  });

  it('moves along to the Category after each one done, wrapping around at the end', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      split,
      categories: [push, pull, legs],
    } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    await tracker.setActiveSplit(split.id);

    await doCategoryWorkout(tracker, push.id);
    expect(await nextUpName(tracker)).toBe('Pull');
    await doCategoryWorkout(tracker, pull.id);
    expect(await nextUpName(tracker)).toBe('Legs');
    await doCategoryWorkout(tracker, legs.id);
    expect(await nextUpName(tracker)).toBe('Push');
  });

  it('follows a Workout done out of order', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      split,
      categories: [push, , legs],
    } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    await tracker.setActiveSplit(split.id);

    await doCategoryWorkout(tracker, legs.id);
    expect(await nextUpName(tracker)).toBe('Push');
    await doCategoryWorkout(tracker, push.id);
    await doCategoryWorkout(tracker, legs.id);
    expect(await nextUpName(tracker)).toBe('Push');
  });

  it('stays put for Workouts in no Category, or in one outside the Split', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      split,
      categories: [push],
    } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    const arms = await createCategoryCalled(tracker, 'Arms');
    await tracker.setActiveSplit(split.id);
    await doCategoryWorkout(tracker, push.id);

    await doWorkout(tracker, 'Squat', [{ weight: 100, reps: 5 }]);
    await doCategoryWorkout(tracker, arms.id);

    expect(await nextUpName(tracker)).toBe('Pull');
  });

  it('is read from History, so Workouts done before the Split was switched on count', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      split,
      categories: [push],
    } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    await doCategoryWorkout(tracker, push.id);

    await tracker.setActiveSplit(split.id);

    expect(await nextUpName(tracker)).toBe('Pull');
  });

  it('counts Workouts done before their Category joined the Split', async () => {
    const tracker = createTracker(createTestDatabase());
    const { split } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull']);
    const legs = await createCategoryCalled(tracker, 'Legs');
    await tracker.setActiveSplit(split.id);
    await doCategoryWorkout(tracker, legs.id);
    expect(await nextUpName(tracker)).toBe('Push');

    await tracker.addCategoryToSplit(split.id, { id: legs.id });

    // Legs was the last one done, and it's the last in the Split.
    expect(await nextUpName(tracker)).toBe('Push');
    await tracker.moveCategoryInSplit(
      (await tracker.getSplit(split.id))!.entries[2].id,
      0,
    );
    expect(await nextUpName(tracker)).toBe('Push');
  });

  it('counts a Workout given its Category afterwards', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      split,
      categories: [push],
    } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    await tracker.setActiveSplit(split.id);
    const workout = await doWorkout(tracker, 'Bench Press', [{ weight: 60, reps: 10 }]);
    expect(await nextUpName(tracker)).toBe('Push');

    await tracker.setWorkoutCategory(workout.id, { id: push.id });

    expect(await nextUpName(tracker)).toBe('Pull');
  });

  it('goes by the one done before, when the last one done has left the Split', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      split,
      categories: [push, pull],
      entries: [, pullEntry],
    } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    await tracker.setActiveSplit(split.id);
    await doCategoryWorkout(tracker, push.id);
    await doCategoryWorkout(tracker, pull.id);

    await tracker.removeCategoryFromSplit(pullEntry.id);

    // Push is the last one done that's still in it.
    expect(await nextUpName(tracker)).toBe('Legs');
  });

  it('goes back to the first Category when an older app deleted the only one done', async () => {
    const db = createTestDatabase();
    const tracker = createTracker(db);
    const {
      split,
      categories: [, pull],
    } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    await tracker.setActiveSplit(split.id);
    await doCategoryWorkout(tracker, pull.id);

    deleteCategoryAsOlderAppsDid(db, pull.id);

    expect(await nextUpName(tracker)).toBe('Push');
  });

  it('follows the Categories in their current order', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      split,
      categories: [push],
      entries: [, , legsEntry],
    } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    await tracker.setActiveSplit(split.id);
    await doCategoryWorkout(tracker, push.id);

    await tracker.moveCategoryInSplit(legsEntry.id, 1);

    expect(await nextUpName(tracker)).toBe('Legs');
  });

  it('reads the same History whichever Split is switched on', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      split: ppl,
      categories: [push],
    } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    const {
      split: upperLower,
      categories: [upper],
    } = await createSplitWith(tracker, 'Upper Lower', ['Upper', 'Lower']);
    await tracker.setActiveSplit(ppl.id);
    await doCategoryWorkout(tracker, push.id);
    await doCategoryWorkout(tracker, upper.id);

    expect(await nextUpName(tracker)).toBe('Pull');
    await tracker.setActiveSplit(upperLower.id);
    expect(await nextUpName(tracker)).toBe('Lower');
    await tracker.setActiveSplit(ppl.id);
    expect(await nextUpName(tracker)).toBe('Pull');
  });

  it('counts a Category two Splits share toward both', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      split: ppl,
      categories: [, , legs],
    } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    const { split: legsFirst } = await createSplitWith(tracker, 'Legs first', ['Upper']);
    await tracker.addCategoryToSplit(legsFirst.id, { id: legs.id });
    await tracker.setActiveSplit(ppl.id);
    await doCategoryWorkout(tracker, legs.id);

    expect(await nextUpName(tracker)).toBe('Push');
    await tracker.setActiveSplit(legsFirst.id);
    expect(await nextUpName(tracker)).toBe('Upper');
  });

  it('counts only finished Workouts still recorded', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      split,
      categories: [push, pull, legs],
    } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    await tracker.setActiveSplit(split.id);
    await doCategoryWorkout(tracker, push.id);
    const { workout: deleted } = await doCategoryWorkout(tracker, pull.id);
    const discarded = await startTestWorkout(tracker, { categoryId: pull.id });
    await tracker.discardWorkout(discarded.id);

    await tracker.deleteWorkout(deleted.id);
    await startTestWorkout(tracker, { categoryId: legs.id });

    expect(await nextUpName(tracker)).toBe('Pull');
  });

  it('goes by the order Workouts go in, so one backfilled afterwards may not be the last', async () => {
    const clock = clockAt('2026-09-28T18:00:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const {
      split,
      categories: [push, , legs],
    } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    await tracker.setActiveSplit(split.id);
    await doCategoryWorkout(tracker, push.id);
    clock.setTime('2026-09-29T20:00:00');

    // Onto an earlier date.
    await doCategoryWorkout(tracker, legs.id, { localDate: '2026-09-27' });
    expect(await nextUpName(tracker)).toBe('Pull');

    // Onto the same date, where backfilled Workouts come first.
    await doCategoryWorkout(tracker, legs.id, { localDate: '2026-09-28' });
    expect(await nextUpName(tracker)).toBe('Pull');
  });

  it("doesn't count a Workout still in progress", async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      split,
      categories: [push],
    } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    await tracker.setActiveSplit(split.id);

    const { entry } = await startWorkoutWith(tracker, 'Bench Press', { categoryId: push.id });
    await tracker.logSet(entry.id, { weight: 60, reps: 10 }, 'kg');

    expect(await nextUpName(tracker)).toBe('Push');
  });

  it('is nothing with no active Split', async () => {
    const tracker = createTracker(createTestDatabase());
    const { categories } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    // The first Split made is active, so switch it off.
    await tracker.setActiveSplit(null);
    await doCategoryWorkout(tracker, categories[0].id);

    expect(await nextUpName(tracker)).toBeNull();
  });

  it('is nothing once the active Split is deleted', async () => {
    const tracker = createTracker(createTestDatabase());
    const { split } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    await tracker.setActiveSplit(split.id);

    await tracker.deleteSplit(split.id);

    expect(await nextUpName(tracker)).toBeNull();
  });

  it('is nothing when the active Split has no Categories', async () => {
    const tracker = createTracker(createTestDatabase());
    const { split, entries } = await createSplitWith(tracker, 'PPL', ['Push']);
    await tracker.setActiveSplit(split.id);

    await tracker.removeCategoryFromSplit(entries[0].id);

    expect(await nextUpName(tracker)).toBeNull();
  });

  it('comes with its latest finished Workout, and starts by repeating it', async () => {
    const clock = clockAt('2026-09-27T18:00:00-04:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const {
      split,
      categories: [push, pull],
    } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull']);
    await tracker.setActiveSplit(split.id);
    await doCategoryWorkout(tracker, pull.id);
    clock.setTime('2026-09-28T18:00:00-04:00');
    const { workout: latestPull } = await doCategoryWorkout(tracker, pull.id);
    clock.setTime('2026-09-29T18:00:00-04:00');
    await doCategoryWorkout(tracker, push.id);

    const nextUp = await tracker.getNextUp();

    expect(nextUp).toMatchObject({
      id: pull.id,
      name: 'Pull',
      startsWith: { from: 'latest workout', workout: { id: latestPull.id, localDate: '2026-09-28' } },
    });
    const started = await startNextUp(tracker);
    const workout = await tracker.getWorkout(started.id);
    expect(workout?.categoryName).toBe('Pull');
    expect(workout?.entries[0].plannedSets).toHaveLength(1);
  });

  it('starts empty, in its Category, when none in it has been finished and it has no starting Exercises', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      split,
      categories: [push],
    } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull']);
    await tracker.setActiveSplit(split.id);
    // A discarded Workout in it was never finished.
    const discarded = await startTestWorkout(tracker, { categoryId: push.id });
    await tracker.discardWorkout(discarded.id);

    const nextUp = await tracker.getNextUp();

    expect(nextUp).toMatchObject({
      id: push.id,
      startsWith: { from: 'nothing', exercises: [] },
    });
    const started = await startNextUp(tracker);
    expect(await tracker.getWorkout(started.id)).toMatchObject({
      categoryName: 'Push',
      entries: [],
    });
  });
});

// The Split Next up comes from, as Today names it: its name and its
// Categories in order.
describe('The active Split', () => {
  async function activeSplitAsToday(tracker: Tracker) {
    const split = await tracker.getActiveSplit();
    return split && { name: split.name, order: split.entries.map(({ category }) => category.name) };
  }

  it('is the one switched on, with its Categories in order', async () => {
    const tracker = createTracker(createTestDatabase());
    await createSplitWith(tracker, 'Upper & Lower', ['Upper', 'Lower']);
    const { split } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);

    await tracker.setActiveSplit(split.id);

    expect(await activeSplitAsToday(tracker)).toEqual({
      name: 'PPL',
      order: ['Push', 'Pull', 'Legs'],
    });
  });

  // Next up is nothing then, so Today tells an empty Split from none by this.
  it('is there with no Categories', async () => {
    const tracker = createTracker(createTestDatabase());
    const split = await tracker.createSplit('Bro Split');

    await tracker.setActiveSplit(split.id);

    expect(await activeSplitAsToday(tracker)).toEqual({ name: 'Bro Split', order: [] });
  });

  it('is nothing before any Split, with every one switched off, and once the active one is deleted', async () => {
    const tracker = createTracker(createTestDatabase());
    expect(await tracker.getActiveSplit()).toBeNull();

    const { split } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    await tracker.setActiveSplit(null);
    expect(await tracker.getActiveSplit()).toBeNull();

    await tracker.setActiveSplit(split.id);
    await tracker.deleteSplit(split.id);
    expect(await tracker.getActiveSplit()).toBeNull();
  });

  it('follows a switch to another Split, and what Save writes to it', async () => {
    const tracker = createTracker(createTestDatabase());
    const { split: ppl } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    const {
      split: upperLower,
      categories: [, lower],
    } = await createSplitWith(tracker, 'Upper & Lower', ['Upper', 'Lower']);
    await tracker.setActiveSplit(ppl.id);

    await tracker.setActiveSplit(upperLower.id);
    expect(await activeSplitAsToday(tracker)).toEqual({
      name: 'Upper & Lower',
      order: ['Upper', 'Lower'],
    });

    // Renamed, Lower moved first and a new Category added, Upper taken out.
    await tracker.saveSplit(upperLower.id, {
      name: 'Legs first',
      isActive: true,
      categories: [{ id: lower.id }, { name: 'Curls', muscleGroups: ['biceps'] }],
    });
    expect(await activeSplitAsToday(tracker)).toEqual({
      name: 'Legs first',
      order: ['Lower', 'Curls'],
    });
  });
});
