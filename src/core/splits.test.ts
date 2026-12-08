import { createTestDatabase } from './test-database';
import { createSplitWith, names } from './test-helpers';
import { canAddToSplit, createTracker, type Split, type Tracker } from './tracker';

function categoryNamesOf(split: Split | undefined) {
  return split?.entries.map(({ category }) => category.name);
}

async function activeSplitNames(tracker: Tracker) {
  return names((await tracker.getSplits()).filter(split => split.isActive));
}

describe('Splits', () => {
  it('hold a name and Categories, in the order they were added', async () => {
    const tracker = createTracker(createTestDatabase());
    const push = await tracker.createCategory('Push');
    const pull = await tracker.createCategory('Pull');
    const legs = await tracker.createCategory('Legs');

    const split = await tracker.createSplit('PPL');
    for (const category of [push, pull, legs]) {
      await tracker.addCategoryToSplit(split.id, { id: category.id });
    }

    const saved = await tracker.getSplit(split.id);
    expect(saved?.name).toBe('PPL');
    expect(categoryNamesOf(saved)).toEqual(['Push', 'Pull', 'Legs']);
  });

  it('can be renamed, but not to a blank name', async () => {
    const tracker = createTracker(createTestDatabase());
    const split = await tracker.createSplit('PPL');

    await tracker.renameSplit(split.id, '  Push Pull Legs ');
    await expect(tracker.renameSplit(split.id, '')).rejects.toThrow(
      'A Split needs a name',
    );

    expect((await tracker.getSplit(split.id))?.name).toBe('Push Pull Legs');
  });

  it("can't be made with a name in use, whatever its capitals, until that Split is deleted", async () => {
    const tracker = createTracker(createTestDatabase());
    const arnold = await tracker.createSplit('Arnold');

    await expect(tracker.createSplit('arnold')).rejects.toThrow(
      "There's already a Split called Arnold",
    );
    await expect(tracker.createSplit('  ARNOLD ')).rejects.toThrow(
      "There's already a Split called Arnold",
    );
    expect(names(await tracker.getSplits())).toEqual(['Arnold']);

    await tracker.deleteSplit(arnold.id);
    await tracker.createSplit('arnold');
    expect(names(await tracker.getSplits())).toEqual(['arnold']);
  });

  it("can't be renamed to another Split's name, but can change its own name's capitals", async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.createSplit('Arnold');
    const ppl = await tracker.createSplit('PPL');

    await expect(tracker.renameSplit(ppl.id, 'ARNOLD')).rejects.toThrow(
      "There's already a Split called Arnold",
    );
    expect(names(await tracker.getSplits())).toEqual(['Arnold', 'PPL']);

    await tracker.renameSplit(ppl.id, 'ppl');
    expect(names(await tracker.getSplits())).toEqual(['Arnold', 'ppl']);
  });

  it('can have Categories removed, keeping the rest in order', async () => {
    const tracker = createTracker(createTestDatabase());
    const { split, entries } = await createSplitWith(tracker, 'PPL', [
      'Push',
      'Pull',
      'Legs',
    ]);

    await tracker.removeCategoryFromSplit(entries[1].id);

    expect(categoryNamesOf(await tracker.getSplit(split.id))).toEqual(['Push', 'Legs']);
    await expect(tracker.removeCategoryFromSplit(entries[1].id)).rejects.toThrow(
      'No such Category in a Split',
    );
  });

  it('can have a Category moved to another place, shifting the ones between', async () => {
    const tracker = createTracker(createTestDatabase());
    const { split, entries } = await createSplitWith(tracker, 'PPL', [
      'Push',
      'Pull',
      'Legs',
      'Arms',
    ]);

    await tracker.moveCategoryInSplit(entries[3].id, 1);
    expect(categoryNamesOf(await tracker.getSplit(split.id))).toEqual([
      'Push',
      'Arms',
      'Pull',
      'Legs',
    ]);

    await tracker.moveCategoryInSplit(entries[0].id, 3);
    expect(categoryNamesOf(await tracker.getSplit(split.id))).toEqual([
      'Arms',
      'Pull',
      'Legs',
      'Push',
    ]);
    await expect(tracker.moveCategoryInSplit(entries[0].id, 4)).rejects.toThrow(
      'No such place in the Split',
    );
  });

  it('are listed by name until deleted', async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.createSplit('upper lower');
    const ppl = await tracker.createSplit('PPL');
    await tracker.createSplit('Arnold split');

    await tracker.deleteSplit(ppl.id);

    expect(names(await tracker.getSplits())).toEqual(['Arnold split', 'upper lower']);
    expect(await tracker.getSplit(ppl.id)).toBeUndefined();
    await expect(tracker.deleteSplit(ppl.id)).rejects.toThrow('No such Split');
  });

  it('lose a Category when it is deleted', async () => {
    const tracker = createTracker(createTestDatabase());
    const push = await tracker.createCategory('Push');
    const pull = await tracker.createCategory('Pull');
    const ppl = await tracker.createSplit('PPL');
    const pushPull = await tracker.createSplit('Push Pull');
    for (const split of [ppl, pushPull]) {
      await tracker.addCategoryToSplit(split.id, { id: push.id });
      await tracker.addCategoryToSplit(split.id, { id: pull.id });
    }

    await tracker.deleteCategory(push.id);

    expect((await tracker.getSplits()).map(categoryNamesOf)).toEqual([['Pull'], ['Pull']]);
  });

  it('are active when made while none is, so next up shows without finding a switch', async () => {
    const tracker = createTracker(createTestDatabase());

    await tracker.createSplit('PPL');

    expect(await activeSplitNames(tracker)).toEqual(['PPL']);
  });

  it("start inactive when made while another is active, so a second one doesn't change what's next", async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.createSplit('PPL');

    await tracker.createSplit('Upper Lower');

    expect(await activeSplitNames(tracker)).toEqual(['PPL']);
  });

  it('are active when made after the active one was switched off or deleted', async () => {
    const tracker = createTracker(createTestDatabase());
    const ppl = await tracker.createSplit('PPL');
    await tracker.setActiveSplit(null);
    await tracker.createSplit('Upper Lower');
    expect(await activeSplitNames(tracker)).toEqual(['Upper Lower']);

    await tracker.deleteSplit(ppl.id);
    await tracker.setActiveSplit(null);
    await tracker.createSplit('Full Body');
    expect(await activeSplitNames(tracker)).toEqual(['Full Body']);
  });

  it('have at most one active', async () => {
    const tracker = createTracker(createTestDatabase());
    const ppl = await tracker.createSplit('PPL');
    const upperLower = await tracker.createSplit('Upper Lower');
    expect(await activeSplitNames(tracker)).toEqual(['PPL']);

    await tracker.setActiveSplit(upperLower.id);
    expect(await activeSplitNames(tracker)).toEqual(['Upper Lower']);

    await tracker.setActiveSplit(ppl.id);
    expect(await activeSplitNames(tracker)).toEqual(['PPL']);

    await tracker.setActiveSplit(null);
    expect(await activeSplitNames(tracker)).toEqual([]);
  });

  it('leave none active when the active one is deleted', async () => {
    const tracker = createTracker(createTestDatabase());
    const ppl = await tracker.createSplit('PPL');
    const upperLower = await tracker.createSplit('Upper Lower');
    await tracker.setActiveSplit(ppl.id);

    await tracker.deleteSplit(ppl.id);

    expect(await activeSplitNames(tracker)).toEqual([]);
    await expect(tracker.setActiveSplit(ppl.id)).rejects.toThrow('No such Split');
    await tracker.setActiveSplit(upperLower.id);
    expect(await activeSplitNames(tracker)).toEqual(['Upper Lower']);
  });

  it('need a name', async () => {
    const tracker = createTracker(createTestDatabase());

    await expect(tracker.createSplit('   ')).rejects.toThrow('A Split needs a name');
    expect(await tracker.getSplits()).toEqual([]);
  });

  it('hold each Category once', async () => {
    const tracker = createTracker(createTestDatabase());
    const push = await tracker.createCategory('Push');
    const split = await tracker.createSplit('PPL');
    await tracker.addCategoryToSplit(split.id, { id: push.id });

    await expect(tracker.addCategoryToSplit(split.id, { id: push.id })).rejects.toThrow(
      'Push is already in that Split',
    );
    expect(categoryNamesOf(await tracker.getSplit(split.id))).toEqual(['Push']);
  });

  it('tell screens which Categories can still be added', async () => {
    const tracker = createTracker(createTestDatabase());
    const push = await tracker.createCategory('Push');
    const pull = await tracker.createCategory('Pull');
    const split = await tracker.createSplit('PPL');
    await tracker.addCategoryToSplit(split.id, { id: push.id });

    const saved = await tracker.getSplit(split.id);

    expect(saved && canAddToSplit(saved, push.id)).toBe(false);
    expect(saved && canAddToSplit(saved, pull.id)).toBe(true);
  });

  it('take a Category by a new name, making it, so a Split can be laid out before training', async () => {
    const tracker = createTracker(createTestDatabase());
    const split = await tracker.createSplit('PPL');

    await tracker.addCategoryToSplit(split.id, { name: 'Push' });
    await tracker.addCategoryToSplit(split.id, { name: ' Pull ' });

    expect(categoryNamesOf(await tracker.getSplit(split.id))).toEqual(['Push', 'Pull']);
    expect(names(await tracker.getCategories())).toEqual(['Pull', 'Push']);
    await tracker.setActiveSplit(split.id);
    expect((await tracker.getNextUp())?.name).toBe('Push');
  });

  it('take the Category there already when a name is in use, whatever its capitals', async () => {
    const tracker = createTracker(createTestDatabase());
    const legs = await tracker.createCategory('Legs');
    const split = await tracker.createSplit('PPL');

    await tracker.addCategoryToSplit(split.id, { name: 'legs' });

    const [entry] = (await tracker.getSplit(split.id))?.entries ?? [];
    expect(entry.category).toEqual({ id: legs.id, name: 'Legs' });
    expect(names(await tracker.getCategories())).toEqual(['Legs']);
    await expect(tracker.addCategoryToSplit(split.id, { name: 'LEGS' })).rejects.toThrow(
      'Legs is already in that Split',
    );
  });

  it("don't take a Category with no name, and none is made", async () => {
    const tracker = createTracker(createTestDatabase());
    const split = await tracker.createSplit('PPL');

    await expect(tracker.addCategoryToSplit(split.id, { name: '  ' })).rejects.toThrow(
      'A Category needs a name',
    );
    await expect(tracker.addCategoryToSplit('no-such', { name: 'Push' })).rejects.toThrow(
      'No such Split',
    );
    expect(await tracker.getCategories()).toEqual([]);
  });

  it("can't take a deleted Category, or go in a deleted Split", async () => {
    const tracker = createTracker(createTestDatabase());
    const push = await tracker.createCategory('Push');
    const pull = await tracker.createCategory('Pull');
    const split = await tracker.createSplit('PPL');
    const gone = await tracker.createSplit('Old');
    await tracker.deleteCategory(pull.id);
    await tracker.deleteSplit(gone.id);

    await expect(tracker.addCategoryToSplit(split.id, { id: pull.id })).rejects.toThrow(
      'No such Category',
    );
    await expect(tracker.addCategoryToSplit(gone.id, { id: push.id })).rejects.toThrow(
      'No such Split',
    );
  });

  it("say what each Category starts with: its latest Workout's Exercises, else its starting ones, else none", async () => {
    const tracker = createTracker(createTestDatabase());
    const [pushPullLegs] = await tracker.getBuiltInSplitsToPick();
    const { id } = await tracker.createSplitFromBuiltIn(pushPullLegs.id);
    await tracker.addCategoryToSplit(id, { name: 'Abs' });
    // Push done once, with only Bench Press kept.
    const push = await tracker.startWorkout((await tracker.getNextUp())?.start);
    const [bench, ...others] = (await tracker.getWorkout(push.id))?.entries ?? [];
    for (const entry of others) await tracker.removeExerciseFromWorkout(entry.id);
    await tracker.logSet(bench.id, { weight: 80, reps: 6 }, 'kg');
    await tracker.finishWorkout(push.id);

    const split = await tracker.getSplit(id);

    expect(
      split?.entries.map(({ category, startsWith }) => [
        category.name,
        startsWith.from,
        names(startsWith.exercises).slice(0, 2),
      ]),
    ).toEqual([
      ['Push', 'latest workout', ['Bench Press']],
      ['Pull', 'built-in split', ['Deadlift', 'Pull-up']],
      ['Legs', 'built-in split', ['Squat', 'Romanian Deadlift']],
      ['Abs', 'nothing', []],
    ]);
  });
});
