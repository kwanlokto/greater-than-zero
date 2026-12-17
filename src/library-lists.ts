// What the Library lists, on its two tabs: the Splits, the lifter's and the
// built-in ones, and the Exercise library.

export const splitsTitles = {
  active: 'Active split',
  yours: 'Your splits',
  builtIn: 'Built-in splits',
} as const;

export const splitsLines = {
  active: "The active split decides what's next up on Today.",
  noneActive: "No split active. Open one and switch it on to see what's next up on Today.",
  noneYours: 'Splits you make yourself show here.',
} as const;

// The Splits tab's sections: the active Split on its own, the lifter's or a
// built-in one, as it decides what's next up; then the lifter's other Splits
// and the other built-in ones, each in the order given.
export type SplitsSections<Own, BuiltIn> = {
  // Null with none switched on.
  active: { kind: 'yours'; split: Own } | { kind: 'builtIn'; split: BuiltIn } | null;
  yours: Own[];
  builtIn: BuiltIn[];
};

export function splitsSections<
  Own extends { isActive: boolean },
  BuiltIn extends { isActive: boolean },
>(yours: Own[], builtIn: BuiltIn[]): SplitsSections<Own, BuiltIn> {
  const own = yours.find(({ isActive }) => isActive);
  const offered = builtIn.find(({ isActive }) => isActive);
  return {
    active: own
      ? { kind: 'yours', split: own }
      : offered
        ? { kind: 'builtIn', split: offered }
        : null,
    yours: yours.filter(split => split !== own),
    builtIn: builtIn.filter(split => split !== offered),
  };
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
