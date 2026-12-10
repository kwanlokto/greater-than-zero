import { createTestDatabase } from '@/core/test-database';
import { createCategoryCalled, createSplitWith } from '@/core/test-helpers';
import { createTracker, type Split, type Tracker } from '@/core/tracker';
import { scriptedPrompter } from '@/scripted-prompter';
import {
  addNewCategoryToDraft,
  canAddToDraft,
  draftOf,
  isChanged,
  mayLeaveDraft,
  saveSplitDraft,
  splitDrafts,
  withCategoryAdded,
  withCategoryMoved,
  withCategoryRemoved,
} from '@/split-draft';

async function pplSplit(tracker: Tracker): Promise<Split> {
  const { split } = await createSplitWith(tracker, 'PPL', ['Push', 'Pull', 'Legs']);
  const saved = await tracker.getSplit(split.id);
  if (!saved) throw new Error('No such Split');
  return saved;
}

function namesIn(draft: { categories: { name: string }[] } | undefined) {
  return draft?.categories.map(({ name }) => name);
}

afterEach(() => splitDrafts.close('split'));

describe("A Split's draft", () => {
  it('starts as the Split is saved, unchanged', async () => {
    const split = await pplSplit(createTracker(createTestDatabase()));
    const draft = draftOf(split);

    expect(draft).toMatchObject({ name: 'PPL', isActive: true });
    expect(namesIn(draft)).toEqual(['Push', 'Pull', 'Legs']);
    expect(isChanged(draft, split)).toBe(false);
  });

  it('is changed by a new name, switching it, or any change to its Categories', async () => {
    const split = await pplSplit(createTracker(createTestDatabase()));
    const draft = draftOf(split);

    expect(isChanged({ ...draft, name: 'PPL ' }, split)).toBe(true);
    expect(isChanged({ ...draft, isActive: false }, split)).toBe(true);
    expect(isChanged(withCategoryRemoved(draft, 1), split)).toBe(true);
    expect(isChanged(withCategoryMoved(draft, 0, 2), split)).toBe(true);
    expect(
      isChanged(withCategoryAdded(draft, { name: 'Abs', muscleGroups: ['chest'] }), split),
    ).toBe(true);
    expect(isChanged(withCategoryMoved(withCategoryMoved(draft, 0, 2), 2, 0), split)).toBe(false);
  });

  it('moves a Category, shifting the ones between, and removes one', async () => {
    const draft = draftOf(await pplSplit(createTracker(createTestDatabase())));

    expect(namesIn(withCategoryMoved(draft, 2, 0))).toEqual(['Legs', 'Push', 'Pull']);
    expect(namesIn(withCategoryMoved(draft, 0, 1))).toEqual(['Pull', 'Push', 'Legs']);
    expect(namesIn(withCategoryRemoved(draft, 1))).toEqual(['Push', 'Legs']);
  });

  it('takes each Category once: one the lifter has by its ID, a new one by its name', async () => {
    const tracker = createTracker(createTestDatabase());
    const split = await pplSplit(tracker);
    const draft = withCategoryAdded(draftOf(split), { name: 'Abs', muscleGroups: ['chest'] });
    const push = split.entries[0].category;

    expect(canAddToDraft(draft, { id: push.id, name: 'Push' })).toBe(false);
    expect(canAddToDraft(draft, { name: 'ABS', muscleGroups: ['chest'] })).toBe(false);
    expect(() => withCategoryAdded(draft, { id: push.id, name: 'Push' })).toThrow(
      'Push is already in this split',
    );
    const arms = await createCategoryCalled(tracker, 'Arms');
    expect(namesIn(withCategoryAdded(draft, { id: arms.id, name: 'Arms' }))).toEqual([
      'Push',
      'Pull',
      'Legs',
      'Abs',
      'Arms',
    ]);
  });
});

describe('New category, opened for a Split being edited', () => {
  it('puts the new Category in the draft, and makes nothing until Save', async () => {
    const tracker = createTracker(createTestDatabase());
    const split = await pplSplit(tracker);
    splitDrafts.open('split', draftOf(split));

    await addNewCategoryToDraft(tracker, 'split', { name: ' Abs ', muscleGroups: ['chest'] });

    expect(namesIn(splitDrafts.get('split'))).toEqual(['Push', 'Pull', 'Legs', 'Abs']);
    expect(await tracker.getCategoryCalled('Abs')).toBeUndefined();
  });

  it('refuses a name another Category has, or one in the draft, as Save would', async () => {
    const tracker = createTracker(createTestDatabase());
    const split = await pplSplit(tracker);
    splitDrafts.open('split', draftOf(split));
    await addNewCategoryToDraft(tracker, 'split', { name: 'Abs', muscleGroups: ['chest'] });

    await expect(
      addNewCategoryToDraft(tracker, 'split', { name: 'pull', muscleGroups: ['back'] }),
    ).rejects.toThrow("There's already a Category called Pull");
    await expect(
      addNewCategoryToDraft(tracker, 'split', { name: 'abs', muscleGroups: ['chest'] }),
    ).rejects.toThrow('abs is already in this split');
    await expect(
      addNewCategoryToDraft(tracker, 'split', { name: 'Arms', muscleGroups: [] }),
    ).rejects.toThrow('A Category needs at least one muscle group');
    expect(namesIn(splitDrafts.get('split'))).toEqual(['Push', 'Pull', 'Legs', 'Abs']);
  });

  it('is refused once the Split is no longer being edited', async () => {
    const tracker = createTracker(createTestDatabase());

    await expect(
      addNewCategoryToDraft(tracker, 'split', { name: 'Abs', muscleGroups: ['chest'] }),
    ).rejects.toThrow('That split is no longer being edited');
  });
});

describe('Save', () => {
  it('writes the draft, new Categories made, then leaves', async () => {
    const tracker = createTracker(createTestDatabase());
    const split = await pplSplit(tracker);
    const draft = withCategoryAdded(withCategoryRemoved(draftOf(split), 0), {
      name: 'Abs',
      muscleGroups: ['chest'],
    });
    const { prompter, told } = scriptedPrompter();
    const leave = jest.fn();

    expect(
      await saveSplitDraft(tracker, prompter, split, { ...draft, name: 'Upper' }, leave),
    ).toBe(true);

    expect(leave).toHaveBeenCalled();
    expect(told).toEqual([]);
    const saved = await tracker.getSplit(split.id);
    expect(saved?.name).toBe('Upper');
    expect(saved?.entries.map(({ category }) => category.name)).toEqual(['Pull', 'Legs', 'Abs']);
  });

  it('only leaves when nothing changed', async () => {
    const tracker = createTracker(createTestDatabase());
    const split = await pplSplit(tracker);
    const saveSplit = jest.spyOn(tracker, 'saveSplit');
    const leave = jest.fn();

    await saveSplitDraft(tracker, scriptedPrompter().prompter, split, draftOf(split), leave);

    expect(saveSplit).not.toHaveBeenCalled();
    expect(leave).toHaveBeenCalled();
  });

  it('stays when refused, telling the lifter why', async () => {
    const tracker = createTracker(createTestDatabase());
    const split = await pplSplit(tracker);
    await tracker.createSplit('Arnold');
    const { prompter, told } = scriptedPrompter();
    const leave = jest.fn();

    expect(
      await saveSplitDraft(tracker, prompter, split, { ...draftOf(split), name: 'arnold' }, leave),
    ).toBe(false);

    expect(leave).not.toHaveBeenCalled();
    expect(told).toEqual([
      { title: "Couldn't save the split", message: "There's already a Split called Arnold" },
    ]);
  });
});

describe('Leaving without Save', () => {
  it("goes without asking when there's nothing to lose", async () => {
    const split = await pplSplit(createTracker(createTestDatabase()));
    const { prompter, asked } = scriptedPrompter();

    expect(await mayLeaveDraft(prompter, split, draftOf(split))).toBe(true);
    expect(asked).toEqual([]);
  });

  it('asks first whether to discard the changes, and goes only if so', async () => {
    const split = await pplSplit(createTracker(createTestDatabase()));
    const changed = { ...draftOf(split), isActive: false };
    const { prompter, asked } = scriptedPrompter([false, true]);

    expect(await mayLeaveDraft(prompter, split, changed)).toBe(false);
    expect(await mayLeaveDraft(prompter, split, changed)).toBe(true);
    expect(asked[0]).toEqual({
      title: 'Discard changes?',
      message: "Your changes to PPL haven't been saved.",
      decline: 'Keep editing',
      accept: 'Discard',
      destructive: true,
    });
  });
});
