import type { ExerciseState } from '@/core/tracker';

// What Choose exercise (S10) lists and why, worked out in one place, so the
// list says what it leaves out rather than guessing from counts:
// ExerciseBrowser only draws it.

type Listable = { id: string };

// One of the Workout's own Exercises, as the chooser lists it, and the
// Interval block it's in, null for none.
export type ListedEntry<Exercise extends Listable> = {
  id: string;
  exercise: Exercise;
  state: ExerciseState;
  intervalBlockId: string | null;
};

// What the list holds besides the library, as the chooser was opened for:
// - 'library': nothing else, as the Exercises tab and adding or swapping in
//   a Workout have it
// - 'next': choosing what's next in the Workout in progress, with its own
//   Exercises; or an Exercise to superset with, when `inSuperset` names the
//   entries of the Superset, or the Exercise, it's for. Those are in it
//   already, so they're neither to do nor in the library.
// - 'category': choosing for a Category, with those its next Workout starts
//   with already, each there once
// An Exercise in an Interval block isn't the Workout's or the Category's own
// here: it's done with its block, which is set up on S46, and the same
// Exercise can still go in on its own.
export type ListFor<Exercise extends Listable> =
  | { kind: 'library' }
  | { kind: 'next'; entries: ListedEntry<Exercise>[]; inSuperset?: string[] }
  | {
      kind: 'category';
      name: string;
      exercises: (Listable & { intervalBlockId: string | null })[];
    };

export type ExerciseList<Exercise extends Listable> = {
  // The Exercise being done, when the search typed finds it: it can't be
  // chosen, so it's said rather than left out.
  doingNow: Exercise | null;
  // The Workout's own still to do, in its order.
  toDo: ListedEntry<Exercise>[];
  // The Category's own the search found, named when they're all it found
  // under the chip picked.
  alreadyIn: { category: string; exercises: Exercise[] } | null;
  // What can be chosen from the library under the chip picked.
  library: Exercise[];
  // Whether the library gets a title, set apart from what comes above it.
  libraryTitled: boolean;
  // What the search typed finds only in the muscle groups the Category's
  // chip leaves out, to show them all.
  otherGroups: Exercise[];
  // Nothing found anywhere, so a new Exercise is the way on.
  nothingFound: boolean;
};

// The list from what the search found under the chip picked (`found`) and in
// every muscle group (`searched`), whether something is typed, and whether a
// Category's chip narrows it. The Workout's own Exercises are listed whatever
// they train: a Category narrows only the library. The current Exercise is
// never in the library, as it's being done; a done one stays there, to do
// again.
export function exerciseList<Exercise extends Listable>({
  found,
  searched,
  typed,
  narrowedByCategory,
  listFor,
}: {
  found: Exercise[];
  searched: Exercise[];
  typed: boolean;
  narrowedByCategory: boolean;
  listFor: ListFor<Exercise>;
}): ExerciseList<Exercise> {
  const isSearched = (exercise: Listable) => searched.some(({ id }) => id === exercise.id);
  const isFound = (exercise: Listable) => found.some(({ id }) => id === exercise.id);
  const inSuperset = (listFor.kind === 'next' && listFor.inSuperset) || [];
  const isInSuperset = ({ id }: Listable) => inSuperset.includes(id);
  const onTheirOwn = <E extends { intervalBlockId: string | null }>(list: E[]) =>
    list.filter(each => each.intervalBlockId === null);
  const entries = listFor.kind === 'next' ? onTheirOwn(listFor.entries) : [];
  const inCategory = listFor.kind === 'category' ? onTheirOwn(listFor.exercises) : [];
  // The Exercises listed, or left out, as the Workout's or the Category's own.
  const own = [
    ...entries
      .filter(entry => entry.state !== 'done' || isInSuperset(entry))
      .map(({ exercise }) => exercise.id),
    ...inCategory.map(({ id }) => id),
  ];
  const isOwn = (exercise: Listable) => own.includes(exercise.id);

  const current = entries.find(({ state }) => state === 'current')?.exercise;
  const doingNow = typed && current && isSearched(current) ? current : null;
  const toDo = entries.filter(
    entry => entry.state === 'to do' && !isInSuperset(entry) && isSearched(entry.exercise),
  );
  const library = found.filter(exercise => !isOwn(exercise));
  const ownFound = found.filter(isOwn);
  const alreadyIn =
    listFor.kind === 'category' && library.length === 0 && ownFound.length > 0
      ? { category: listFor.name, exercises: ownFound }
      : null;
  const otherGroups =
    typed && narrowedByCategory
      ? searched.filter(exercise => !isOwn(exercise) && !isFound(exercise))
      : [];
  const above = doingNow !== null || toDo.length > 0;

  return {
    doingNow,
    toDo,
    alreadyIn,
    library,
    libraryTitled: above && library.length > 0,
    otherGroups,
    nothingFound: !above && alreadyIn === null && library.length === 0 && otherGroups.length === 0,
  };
}
