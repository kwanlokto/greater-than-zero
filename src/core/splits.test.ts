import { createTestDatabase } from './test-database';
import {
  createCategoryCalled,
  createSplitWith,
  deleteCategoryAsOlderAppsDid,
  findBuiltInSplit,
  names,
} from './test-helpers';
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
    const push = await createCategoryCalled(tracker, 'Push');
    const pull = await createCategoryCalled(tracker, 'Pull');
    const legs = await createCategoryCalled(tracker, 'Legs');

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

  it('leave out a Category an older app deleted', async () => {
    const db = createTestDatabase();
    const tracker = createTracker(db);
    const push = await createCategoryCalled(tracker, 'Push');
    const pull = await createCategoryCalled(tracker, 'Pull');
    const ppl = await tracker.createSplit('PPL');
    const pushPull = await tracker.createSplit('Push Pull');
    for (const split of [ppl, pushPull]) {
      await tracker.addCategoryToSplit(split.id, { id: push.id });
      await tracker.addCategoryToSplit(split.id, { id: pull.id });
    }

    deleteCategoryAsOlderAppsDid(db, push.id);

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
    const push = await createCategoryCalled(tracker, 'Push');
    const split = await tracker.createSplit('PPL');
    await tracker.addCategoryToSplit(split.id, { id: push.id });

    await expect(tracker.addCategoryToSplit(split.id, { id: push.id })).rejects.toThrow(
      'Push is already in that Split',
    );
    expect(categoryNamesOf(await tracker.getSplit(split.id))).toEqual(['Push']);
  });

  it('tell screens which Categories can still be added', async () => {
    const tracker = createTracker(createTestDatabase());
    const push = await createCategoryCalled(tracker, 'Push');
    const pull = await createCategoryCalled(tracker, 'Pull');
    const split = await tracker.createSplit('PPL');
    await tracker.addCategoryToSplit(split.id, { id: push.id });

    const saved = await tracker.getSplit(split.id);

    expect(saved && canAddToSplit(saved, push.id)).toBe(false);
    expect(saved && canAddToSplit(saved, pull.id)).toBe(true);
  });

  it('take a Category by a new name, making it, so a Split can be laid out before training', async () => {
    const tracker = createTracker(createTestDatabase());
    const split = await tracker.createSplit('PPL');

    await tracker.addCategoryToSplit(split.id, { name: 'Push', muscleGroups: ['chest'] });
    await tracker.addCategoryToSplit(split.id, { name: ' Pull ', muscleGroups: ['back', 'biceps'] });

    expect(categoryNamesOf(await tracker.getSplit(split.id))).toEqual(['Push', 'Pull']);
    expect(await tracker.getCategories()).toMatchObject([
      { name: 'Pull', muscleGroups: ['back', 'biceps'] },
      { name: 'Push', muscleGroups: ['chest'] },
    ]);
    await tracker.setActiveSplit(split.id);
    expect((await tracker.getNextUp())?.name).toBe('Push');
  });

  it("don't make a Category by a name in use, whatever its capitals", async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.createCategory('Legs', ['quads']);
    const split = await tracker.createSplit('PPL');

    await expect(
      tracker.addCategoryToSplit(split.id, { name: 'legs', muscleGroups: ['back'] }),
    ).rejects.toThrow("There's already a Category called Legs");

    expect((await tracker.getSplit(split.id))?.entries).toEqual([]);
    expect(await tracker.getCategories()).toMatchObject([{ name: 'Legs', muscleGroups: ['quads'] }]);
  });

  it("don't take a new Category with no name or no muscle group, and none is made", async () => {
    const tracker = createTracker(createTestDatabase());
    const split = await tracker.createSplit('PPL');

    await expect(tracker.addCategoryToSplit(split.id, { name: '  ', muscleGroups: ['chest'] })).rejects.toThrow(
      'A Category needs a name',
    );
    await expect(tracker.addCategoryToSplit(split.id, { name: 'Abs', muscleGroups: [] })).rejects.toThrow(
      'A Category needs at least one muscle group',
    );
    await expect(tracker.addCategoryToSplit('no-such', { name: 'Push', muscleGroups: ['chest'] })).rejects.toThrow(
      'No such Split',
    );
    expect(await tracker.getCategories()).toEqual([]);
  });

  it("can't take a Category an older app deleted, or go in a deleted Split", async () => {
    const db = createTestDatabase();
    const tracker = createTracker(db);
    const push = await createCategoryCalled(tracker, 'Push');
    const pull = await createCategoryCalled(tracker, 'Pull');
    const split = await tracker.createSplit('PPL');
    const gone = await tracker.createSplit('Old');
    deleteCategoryAsOlderAppsDid(db, pull.id);
    await tracker.deleteSplit(gone.id);

    await expect(tracker.addCategoryToSplit(split.id, { id: pull.id })).rejects.toThrow(
      'No such Category',
    );
    await expect(tracker.addCategoryToSplit(gone.id, { id: push.id })).rejects.toThrow(
      'No such Split',
    );
  });

  it('read one as the list of Splits has it: its Categories in order, and nothing of their Exercises', async () => {
    const tracker = createTracker(createTestDatabase());
    const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');
    const { id } = await tracker.createSplitFromBuiltIn(pushPullLegs.id);
    await tracker.addCategoryToSplit(id, { name: 'Abs', muscleGroups: ['chest'] });

    const split = await tracker.getSplit(id);

    expect(split).toEqual((await tracker.getSplits()).find(each => each.id === id));
    expect(names(split?.entries.map(({ category }) => category) ?? [])).toEqual([
      'Push',
      'Pull',
      'Legs',
      'Abs',
    ]);
  });
});

describe('Saving a Split as it was edited', () => {
  it('writes its name, whether it is active and its Categories in order, all at once', async () => {
    const tracker = createTracker(createTestDatabase());
    const { split, categories } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
    const [push, pull] = categories;
    const other = await tracker.createSplit('Arnold');
    await tracker.setActiveSplit(other.id);

    await tracker.saveSplit(split.id, {
      name: ' Push Pull ',
      isActive: true,
      categories: [{ id: pull.id }, { name: 'Abs', muscleGroups: ['chest'] }, { id: push.id }],
    });

    const saved = await tracker.getSplit(split.id);
    expect(saved?.name).toBe('Push Pull');
    expect(categoryNamesOf(saved)).toEqual(['Pull', 'Abs', 'Push']);
    expect(await activeSplitNames(tracker)).toEqual(['Push Pull']);
    expect((await tracker.getCategoryCalled('Abs'))?.muscleGroups).toEqual(['chest']);
  });

  it('keeps the entries of the Categories it keeps, and removes the others', async () => {
    const tracker = createTracker(createTestDatabase());
    const { split, categories, entries } = await createSplitWith(tracker, 'PPL', [
      'Push',
      'Pull',
      'Legs',
    ]);
    const [push, , legs] = categories;

    await tracker.saveSplit(split.id, {
      name: 'PPL',
      isActive: true,
      categories: [{ id: legs.id }, { id: push.id }],
    });

    expect((await tracker.getSplit(split.id))?.entries.map(({ id }) => id)).toEqual([
      entries[2].id,
      entries[0].id,
    ]);
  });

  it('can leave it with no Categories, or switched off', async () => {
    const tracker = createTracker(createTestDatabase());
    const { split } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull']);

    await tracker.saveSplit(split.id, { name: 'PPL', isActive: false, categories: [] });

    expect(await tracker.getSplit(split.id)).toMatchObject({ isActive: false, entries: [] });
    expect(await tracker.getNextUp()).toBeNull();
  });

  it('is refused whole, changing nothing, when any part breaks a rule', async () => {
    const tracker = createTracker(createTestDatabase());
    const { split, categories } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull']);
    const [push, pull] = categories;
    await tracker.createSplit('Arnold');
    const save = (changes: Partial<Parameters<Tracker['saveSplit']>[1]>) =>
      tracker.saveSplit(split.id, {
        name: 'Renamed',
        isActive: true,
        categories: [{ name: 'Legs', muscleGroups: ['quads'] }, { id: push.id }],
        ...changes,
      });

    await expect(save({ name: ' ' })).rejects.toThrow('A Split needs a name');
    await expect(save({ name: 'arnold' })).rejects.toThrow("There's already a Split called Arnold");
    const legs = { name: 'Legs', muscleGroups: ['quads' as const] };
    await expect(save({ categories: [legs, { id: push.id }, { id: push.id }] })).rejects.toThrow(
      'Push is in the Split twice',
    );
    await expect(
      save({ categories: [legs, { name: 'pull', muscleGroups: ['back'] }] }),
    ).rejects.toThrow("There's already a Category called Pull");

    expect(await tracker.getSplit(split.id)).toMatchObject({
      name: 'PPL',
      entries: [{ category: { id: push.id } }, { category: { id: pull.id } }],
    });
    expect(await tracker.getCategoryCalled('Legs')).toBeUndefined();
  });

  it('is refused for a deleted Split', async () => {
    const tracker = createTracker(createTestDatabase());
    const split = await tracker.createSplit('PPL');
    await tracker.deleteSplit(split.id);

    await expect(
      tracker.saveSplit(split.id, { name: 'PPL', isActive: false, categories: [] }),
    ).rejects.toThrow('No such Split');
  });
});
