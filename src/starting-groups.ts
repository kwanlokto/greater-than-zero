import { groupsOf } from '@/core/tracker';

// The Exercises a Category's next Workout starts with, as its screen (S43)
// lists them: in groups, each an Exercise on its own or a Superset's
// Exercises together, which move as one. Each group says where up and down
// put it, as moveExerciseInCategory counts: from 0 among the Exercises of the
// other groups. Undefined where it can't go further.
export type StartingGroup<E> = { exercises: E[]; up: number | undefined; down: number | undefined };

export function startingGroups<E extends { supersetId: string | null }>(
  exercises: E[],
): StartingGroup<E>[] {
  const groups = groupsOf(exercises);
  const starts: number[] = [];
  groups.reduce((start, group) => {
    starts.push(start);
    return start + group.length;
  }, 0);
  return groups.map((group, index) => ({
    exercises: group,
    // Before the group above it, which starts where it did.
    up: index > 0 ? starts[index - 1] : undefined,
    // After the group below it, which moves up into its place.
    down: index < groups.length - 1 ? starts[index] + groups[index + 1].length : undefined,
  }));
}

// The groups in sections, as the screen draws them: each Superset in one of
// its own, and the Exercises on their own between them together in one.
// `index` is the section's first group's place among all the groups.
export type StartingSection<E> = { superset: boolean; index: number; groups: StartingGroup<E>[] };

export function startingSections<E>(groups: StartingGroup<E>[]): StartingSection<E>[] {
  const sections: StartingSection<E>[] = [];
  groups.forEach((group, index) => {
    const superset = group.exercises.length > 1;
    const last = sections[sections.length - 1];
    if (last && !superset && !last.superset) last.groups.push(group);
    else sections.push({ superset, index, groups: [group] });
  });
  return sections;
}
