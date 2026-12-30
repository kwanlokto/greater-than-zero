import {
  describeSet,
  type BestAndLast,
  type Exercise,
  type MuscleGroup,
  type TrackingType,
} from '@/core/tracker';
import { formatLocalDate } from '@/dates';
import { unbroken } from '@/text';

export const muscleGroupLabels: Record<MuscleGroup, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  core: 'Core',
  'full body': 'Full body',
};

export const trackingTypeLabels: Record<TrackingType, string> = {
  weighted: 'Weighted',
  bodyweight: 'Bodyweight',
};

// "Chest · Weighted", the line under an Exercise's name.
export function exerciseDetails(exercise: Pick<Exercise, 'muscleGroup' | 'trackingType'>): string {
  return `${muscleGroupLabels[exercise.muscleGroup]} · ${trackingTypeLabels[exercise.trackingType]}`;
}

// The lines under an Exercise's name where one is chosen: what it was done at,
// "Best 80 kg × 8" and "Last 75 kg × 8, 22 Dec", or if it's never been done its
// details, and whether it's the lifter's own. "Best" rather than "Max", as it's
// the heaviest for 6 reps or more: the last can be heavier, for fewer. Where a
// line wraps, a weight and its reps stay in one piece, but not with
// "Bodyweight" before them: all of that can be wider than a narrow phone.
export function choosingLines(
  exercise: Pick<Exercise, 'muscleGroup' | 'trackingType' | 'isCustom'>,
  done: BestAndLast | undefined,
): string[] {
  if (!done) {
    const details = exerciseDetails(exercise);
    return [exercise.isCustom ? `${details} · Custom` : details];
  }
  const describe = (set: BestAndLast['best']) =>
    unbroken(describeSet(exercise.trackingType, set)).replace(/^Bodyweight\s/, 'Bodyweight ');
  return [
    `Best ${describe(done.best)}`,
    `Last ${describe(done.last)}, ${unbroken(formatLocalDate(done.last.localDate))}`,
  ];
}

// Under "Show all exercises" on Choose exercise: what the search finds in the
// muscle groups the Category's chip leaves out, by name, the first three and
// how many more.
export function otherGroupsLine(exercises: Pick<Exercise, 'name'>[]): string {
  const named = exercises.slice(0, 3).map(({ name }) => name);
  const more = exercises.length - named.length;
  return more > 0 ? `${named.join(', ')} and ${more} more` : named.join(', ');
}
