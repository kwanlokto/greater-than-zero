import type {
  BuiltInCategoryToPreview,
  BuiltInSplit,
  Exercise,
  Split,
  StartsWith,
} from '@/core/tracker';
import { lastDone } from '@/workout-labels';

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

// What starting a Category brings, under its name on its Split: how many
// Exercises, or that it starts empty.
export function startsWithCount({ exercises }: StartsWith): string {
  if (exercises.length === 0) return 'Starts empty';
  return exercises.length === 1 ? '1 exercise' : `${exercises.length} exercises`;
}

// Next up's line on Today: when its latest Workout was done, that the lifter
// edited it, or that it's not done yet; then what starting it brings. The
// first part comes first, so a long list of Exercises is what gets cut short.
export function nextUpLine(startsWith: StartsWith, today: string): string {
  const lead =
    startsWith.from === 'latest workout'
      ? lastDone(startsWith.workout.localDate, today)
      : startsWith.from === 'edit'
        ? 'Edited'
        : 'Not done yet';
  const { exercises } = startsWith;
  return exercises.length > 0 ? `${lead} · ${exerciseList(exercises)}` : `${lead}: starts empty`;
}

// Where the Exercises a Category's next Workout starts with come from, under
// them on the screen that edits them, or under its empty state when there are
// none.
export function startsWithSource(startsWith: StartsWith, today: string): string {
  switch (startsWith.from) {
    case 'latest workout':
      return `From your latest workout, ${lastDone(startsWith.workout.localDate, today)}`;
    case 'edit':
      return startsWith.exercises.length > 0 ? 'As you set them' : 'You took them all out';
    case 'built-in split':
      return 'From the built-in split';
    case 'nothing':
      return 'Starts empty';
  }
}

// A built-in Split's Category in its preview: what its first Workout starts
// with, unless the lifter's Category of that name starts with their own:
// their latest Workout repeated, or the Exercises they set for it, if any.
export function builtInCategoryLine({
  startingExercises,
  keepsYours,
}: Pick<BuiltInCategoryToPreview, 'startingExercises' | 'keepsYours'>): string {
  if (keepsYours?.from === 'latest workout') return 'Done before: repeats your latest workout';
  if (keepsYours?.from === 'edit') {
    return keepsYours.exercises.length > 0
      ? 'Edited: starts with your exercises'
      : 'Edited: starts empty';
  }
  return exerciseList(startingExercises);
}

// Exercises by name, in order, each once.
function exerciseList(exercises: Pick<Exercise, 'name'>[]): string {
  return [...new Set(exercises.map(({ name }) => name))].join(', ');
}
