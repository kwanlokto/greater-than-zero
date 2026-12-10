import type { NewCategory, Tracker } from '@/core/tracker';
import { addNewCategoryToDraft } from '@/split-draft';

// What Add does with a name typed on Category (S40) or Add category (S34):
// the lifter's Category of that name, whatever its capitals, is taken by its
// ID; any other opens New category (S44), for the muscle groups it trains.
// Undefined for a blank name.
export async function categoryNamed(
  tracker: Tracker,
  typed: string,
): Promise<{ take: string } | { make: string } | undefined> {
  const name = typed.trim();
  if (!name) return undefined;
  const named = await tracker.getCategoryCalled(name);
  return named ? { take: named.id } : { make: name };
}

// What New category was opened for: a Workout to put the new Category in,
// or a Split being edited to add it to, made when the Split is saved (see
// SplitDraft). Create does that, then goes back past Category to
// the Workout, or to Add category, open for more. Undefined when it was
// opened for neither.
export function newCategoryFor({ workoutId, splitId }: { workoutId?: string; splitId?: string }) {
  if (workoutId !== undefined) {
    return {
      create: (tracker: Tracker, wanted: NewCategory): Promise<unknown> =>
        tracker.setWorkoutCategory(workoutId, wanted),
      screensBack: 2,
    };
  }
  if (splitId !== undefined) {
    return {
      create: (tracker: Tracker, wanted: NewCategory): Promise<unknown> =>
        addNewCategoryToDraft(tracker, splitId, wanted),
      screensBack: 1,
    };
  }
  return undefined;
}
