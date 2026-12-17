// What the Library lists, on its two tabs: the lifter's Splits and the
// built-in ones, and the Exercise library.

export const splitsTitles = { yours: 'Your splits', builtIn: 'Built-in splits' } as const;

// The lifter's Splits, every one theirs to change, whether they named it or
// it came from a built-in Split: the active one first, as it decides what's
// next up, then the others in the order given.
export function yourSplits<S extends { isActive: boolean }>(splits: S[]): S[] {
  return [
    ...splits.filter(({ isActive }) => isActive),
    ...splits.filter(({ isActive }) => !isActive),
  ];
}

export type ExerciseSection<E> = { title: string; exercises: E[] };

// The Exercises a search found, the lifter's own apart from those Notch comes
// with: theirs first, as they're the few they made, each in the order found.
// A section with nothing in it is left out.
export function exerciseSections<E extends { isCustom: boolean }>(
  found: E[],
): ExerciseSection<E>[] {
  const sections = [
    { title: 'Custom exercises', exercises: found.filter(({ isCustom }) => isCustom) },
    { title: 'Built-in exercises', exercises: found.filter(({ isCustom }) => !isCustom) },
  ];
  return sections.filter(({ exercises }) => exercises.length > 0);
}
