import type {
  BuiltInSplit,
  BuiltInSplitToPreview,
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
// Workout's Exercises, which starting it repeats; else, as it isn't done yet,
// its starting Exercises, or that it starts empty.
export function startsWithLine(startsWith: StartsWith): string {
  if (startsWith?.from === 'latest workout') return exerciseList(startsWith.exercises);
  return notDoneYetLine(startsWith?.exercises ?? []);
}

// Next up's line for a Category not done yet: what starting it brings.
export function notDoneYetLine(startingExercises: Exercise[]): string {
  if (startingExercises.length === 0) return 'Not done yet: starts empty';
  return `Not done yet · ${exerciseList(startingExercises)}`;
}

// A built-in Split's Category in its preview: what its first Workout starts
// with, unless the lifter has done a Category of that name, which repeats
// their latest instead.
export function builtInCategoryLine({
  startingExercises,
  alreadyDone,
}: Pick<BuiltInSplitToPreview['categories'][number], 'startingExercises' | 'alreadyDone'>): string {
  if (alreadyDone) return 'Done before: repeats your latest workout';
  return exerciseList(startingExercises);
}

// Exercises by name, in order, each once.
function exerciseList(exercises: Pick<Exercise, 'name'>[]): string {
  return [...new Set(exercises.map(({ name }) => name))].join(', ');
}
