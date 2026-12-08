import type {
  BuiltInCategoryToPreview,
  BuiltInSplit,
  Exercise,
  Split,
  StartsWith,
} from '@/core/tracker';

// "Push → Pull → Legs", under a Split's name.
export function describeCategoryOrder({ entries }: Pick<Split, 'entries'>): string {
  if (entries.length === 0) return 'No categories yet';
  return inOrder(entries.map(({ category }) => category.name));
}

// The same, under a built-in Split's name in the list to pick from.
export function describeBuiltInOrder({ categories }: BuiltInSplit): string {
  return inOrder(categories.map(({ name }) => name));
}

function inOrder(names: string[]): string {
  return names.join(' → ');
}

// What starting a Category brings, under its name on its Split: its latest
// Workout's Exercises, which starting it repeats, or its starting Exercises,
// or that it starts empty.
export function startsWithLine({ exercises }: StartsWith): string {
  return exercises.length > 0 ? exerciseList(exercises) : 'Starts empty';
}

// Next up's line for a Category not done yet: what starting it brings.
export function notDoneYetLine(startingExercises: Exercise[]): string {
  if (startingExercises.length === 0) return 'Not done yet: starts empty';
  return `Not done yet · ${exerciseList(startingExercises)}`;
}

// A built-in Split's Category in its preview: what its first Workout starts
// with, unless the lifter's Category of that name starts with their own:
// their latest Workout repeated, or the Exercises they set for it.
export function builtInCategoryLine({
  startingExercises,
  keepsYours,
}: Pick<BuiltInCategoryToPreview, 'startingExercises' | 'keepsYours'>): string {
  if (keepsYours === 'latest workout') return 'Done before: repeats your latest workout';
  if (keepsYours === 'edit') return 'Edited: starts with your exercises';
  return exerciseList(startingExercises);
}

// Exercises by name, in order, each once.
function exerciseList(exercises: Pick<Exercise, 'name'>[]): string {
  return [...new Set(exercises.map(({ name }) => name))].join(', ');
}
