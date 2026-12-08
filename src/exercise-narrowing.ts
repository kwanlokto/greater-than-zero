import { muscleGroups, type Category, type MuscleGroup } from '@/core/tracker';
import { muscleGroupLabels } from '@/exercise-labels';

// A chip over Choose exercise's list, and the muscle groups it lists:
// undefined for every Exercise in the library.
export type NarrowingChip = {
  key: string;
  label: string;
  muscleGroups?: MuscleGroup[];
};

// The chips Choose exercise offers, the one picked as it opens, and whether
// a Category narrowed it.
export type Narrowing = { chips: NarrowingChip[]; firstKey: string; byCategory: boolean };

const all = 'all';

function groupChip(group: MuscleGroup): NarrowingChip {
  return { key: group, label: muscleGroupLabels[group], muscleGroups: [group] };
}

// What Choose exercise starts narrowed to for a Category's Workout or its
// Exercises: the Category, all its groups at once, then each of them, then
// every Exercise for the odd extra. A Category of one group starts on that
// group. With no Category, or one of every group, there's nothing to narrow,
// so it's All and a chip for each group, as the library has.
export function narrowingFor(category: Pick<Category, 'name' | 'muscleGroups'> | null): Narrowing {
  const groups = category?.muscleGroups ?? [];
  if (category === null || groups.length === 0 || groups.length === muscleGroups.length) {
    return {
      chips: [{ key: all, label: 'All' }, ...muscleGroups.map(groupChip)],
      firstKey: all,
      byCategory: false,
    };
  }
  const everything = { key: all, label: 'All exercises' };
  if (groups.length === 1) {
    return { chips: [groupChip(groups[0]), everything], firstKey: groups[0], byCategory: true };
  }
  return {
    chips: [
      { key: 'category', label: category.name, muscleGroups: [...groups] },
      ...groups.map(groupChip),
      everything,
    ],
    firstKey: 'category',
    byCategory: true,
  };
}

// The muscle group a new Exercise made from the list starts with: the one
// group it lists, if it's narrowed to one.
export function startingGroupFor(chip: NarrowingChip): MuscleGroup | undefined {
  return chip.muscleGroups?.length === 1 ? chip.muscleGroups[0] : undefined;
}

// The muscle group handed to New exercise as a route parameter, if it is one.
export function muscleGroupFrom(value: string | undefined): MuscleGroup | undefined {
  return muscleGroups.find(group => group === value);
}

// Whether a list a Category narrowed, finding nothing, offers every Exercise
// instead: only when the whole library has some to find, so the lifter
// doesn't make an Exercise they already have.
export function offersAllExercises({
  narrowing,
  chip,
  listed,
  inLibrary,
}: {
  narrowing: Narrowing;
  chip: NarrowingChip;
  listed: number;
  inLibrary: number;
}): boolean {
  return narrowing.byCategory && chip.muscleGroups !== undefined && listed === 0 && inLibrary > 0;
}
