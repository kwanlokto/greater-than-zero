import type { BuiltInSplitToPick, Exercise, Split, StartsWith } from '@/core/tracker';
import { lastDone } from '@/workout-labels';

// "Push → Pull → Legs", under a Split's name.
export function describeCategoryOrder({ entries }: Pick<Split, 'entries'>): string {
  return categoryOrderLine(entries.map(({ category }) => category.name));
}

// The same of the Categories' names, for a Split being edited.
export function categoryOrderLine(names: string[]): string {
  return names.length === 0 ? 'No categories yet' : inOrder(names);
}

// The same, under a built-in Split's name in the list to pick from. None for
// a Split whose one Category has its name, such as Full Body.
export function describeBuiltInOrder({ name, categories }: BuiltInSplitToPick): string | undefined {
  const names = categories.map(category => category.name);
  return names.length === 1 && names[0] === name ? undefined : inOrder(names);
}

function inOrder(names: string[]): string {
  return names.map(unbrokenAnd).join(arrow);
}

// A no-break space before each arrow and each "&", so a line that wraps
// never starts with one.
const arrow = '\u00a0→ ';

function unbrokenAnd(name: string): string {
  return name.replaceAll(' & ', '\u00a0& ');
}

// The active Split's order line under Next up on Today: in pieces, each a
// Category's name or the arrow between two, so the one next up can stand
// out; and the same as TalkBack says it, with no arrows to read out.
export type NextUpOrder = {
  pieces: { text: string; isNext: boolean }[];
  spoken: string;
};

// It wraps as inOrder does.
export function nextUpOrder(names: string[], nextIndex: number): NextUpOrder {
  return {
    pieces: names.flatMap((name, index) => [
      ...(index > 0 ? [{ text: arrow, isNext: false }] : []),
      { text: unbrokenAnd(name), isNext: index === nextIndex },
    ]),
    spoken: `${names.join(', ')}. ${names[nextIndex]} is next.`,
  };
}

// Under the Workout done today on Today: what's next, and from which Split.
export function nextUpIn(splitName: string, categoryName: string): string {
  return `Next up in ${splitName}: ${categoryName}`;
}

// The title and the line of Today's Start a workout card, when nothing is
// next up: there's no Split switched on, or the one that is has no
// Categories; and what to do about it, which tapping the card opens.
export function nothingNextUp(activeSplit: { name: string } | null): {
  title: string;
  detail: string;
} {
  return activeSplit
    ? { title: `${activeSplit.name} is empty`, detail: 'Add categories to have one next up' }
    : { title: 'No split active', detail: "A split decides what's next up" };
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
    case 'nothing':
      return 'Starts empty';
  }
}

// Exercises by name, in order, each once.
function exerciseList(exercises: Pick<Exercise, 'name'>[]): string {
  return [...new Set(exercises.map(({ name }) => name))].join(', ');
}
