import type { NewCategory, Split, SplitChanges, Tracker } from '@/core/tracker';
import { createDraftStore } from '@/draft-store';
import { runOrTell, type Prompter, type Question } from '@/prompter';

// A Split as the lifter is editing it on its screen (S33), saved only by
// Save. Add category (S34) and New category (S44) add to it, so it's kept
// here rather than in one screen, by the Split's ID, while S33 is open.

// A Category in the draft: one the lifter has, by its ID and name, as
// Categories aren't renamed; or a new one, made on Save.
export type DraftCategory = { id: string; name: string } | NewCategory;

export type SplitDraft = {
  name: string;
  isActive: boolean;
  categories: DraftCategory[];
};

export function draftOf(split: Split): SplitDraft {
  return {
    name: split.name,
    isActive: split.isActive,
    categories: split.entries.map(({ category: { id, name } }) => ({ id, name })),
  };
}

// Whether Save would change anything, so leaving would lose something.
export function isChanged(draft: SplitDraft, split: Split): boolean {
  const saved = draftOf(split).categories;
  return (
    draft.name !== split.name ||
    draft.isActive !== split.isActive ||
    draft.categories.length !== saved.length ||
    draft.categories.some((category, index) => {
      const was = saved[index];
      return !('id' in category) || !('id' in was) || category.id !== was.id;
    })
  );
}

// What it is in a list: a Category the lifter has by its ID, a new one by its
// name.
export function draftCategoryKey(category: DraftCategory): string {
  return 'id' in category ? category.id : `new:${category.name.toLowerCase()}`;
}

function sameCategory(one: DraftCategory, other: DraftCategory): boolean {
  return 'id' in one && 'id' in other
    ? one.id === other.id
    : !('id' in one) && !('id' in other) && one.name.toLowerCase() === other.name.toLowerCase();
}

// Whether the Category can still go in: each one comes up once in a Split.
export function canAddToDraft(draft: SplitDraft, category: DraftCategory): boolean {
  return !draft.categories.some(each => sameCategory(each, category));
}

// The draft with the Category added after the others. Refused when it's in
// already, as Save would be.
export function withCategoryAdded(draft: SplitDraft, category: DraftCategory): SplitDraft {
  if (!canAddToDraft(draft, category)) {
    throw new Error(`${category.name} is already in this split`);
  }
  return { ...draft, categories: [...draft.categories, category] };
}

export function withCategoryRemoved(draft: SplitDraft, index: number): SplitDraft {
  return { ...draft, categories: draft.categories.filter((_, at) => at !== index) };
}

// The draft with the Category at `from` put at `to`, the ones between shifted
// along by one.
export function withCategoryMoved(draft: SplitDraft, from: number, to: number): SplitDraft {
  const categories = draft.categories.filter((_, at) => at !== from);
  categories.splice(to, 0, draft.categories[from]);
  return { ...draft, categories };
}

// What Save hands the core.
export function changesIn(draft: SplitDraft): SplitChanges {
  return {
    name: draft.name,
    isActive: draft.isActive,
    categories: draft.categories.map(category =>
      'id' in category ? { id: category.id } : category,
    ),
  };
}

// The drafts open now, by Split ID.
export const splitDrafts = createDraftStore<SplitDraft>('That split is no longer being edited');

// What Create on New category does for a Split: puts the new Category in its
// draft, to be made on Save. Refused as Save would refuse it, before the
// lifter leaves New category: a name another Category has, whatever its
// capitals, or one the draft has already.
export async function addNewCategoryToDraft(
  tracker: Tracker,
  splitId: string,
  { name: typed, muscleGroups }: NewCategory,
): Promise<void> {
  const name = typed.trim();
  if (!name) throw new Error('A Category needs a name');
  if (muscleGroups.length === 0) throw new Error('A Category needs at least one muscle group');
  const taken = await tracker.getCategoryCalled(name);
  if (taken) throw new Error(`There's already a Category called ${taken.name}`);
  splitDrafts.change(splitId, draft => withCategoryAdded(draft, { name, muscleGroups }));
}

// Save: writes the draft, then `leave` closes the screen. Refused, the
// lifter is told why and stays, the draft as it was. Says whether it saved.
export async function saveSplitDraft(
  tracker: Tracker,
  prompter: Prompter,
  split: Split,
  draft: SplitDraft,
  leave: () => void,
): Promise<boolean> {
  if (isChanged(draft, split)) {
    const saved = await runOrTell(prompter, "Couldn't save the split", () =>
      tracker.saveSplit(split.id, changesIn(draft)),
    );
    if (!saved) return false;
  }
  leave();
  return true;
}

// Leaving without Save, by the bar's arrow or the phone's back: with changes,
// asks first whether to lose them. Says whether to go.
export async function mayLeaveDraft(
  prompter: Prompter,
  split: Split,
  draft: SplitDraft,
): Promise<boolean> {
  if (!isChanged(draft, split)) return true;
  return prompter.ask(discardChanges(split.name));
}

// D23, asked on leaving a Split's screen with changes not saved: S33's, or a
// built-in Split's (S42).
export function discardChanges(splitName: string): Question {
  return {
    title: 'Discard changes?',
    message: `Your changes to ${splitName} haven't been saved.`,
    decline: 'Keep editing',
    accept: 'Discard',
    destructive: true,
  };
}
