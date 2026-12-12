import type { Exercise, MuscleGroup, TrackingType } from '@/core/tracker';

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

// Under "Show all exercises" on Choose exercise: what the search finds in the
// muscle groups the Category's chip leaves out, by name, the first three and
// how many more.
export function otherGroupsLine(exercises: Pick<Exercise, 'name'>[]): string {
  const named = exercises.slice(0, 3).map(({ name }) => name);
  const more = exercises.length - named.length;
  return more > 0 ? `${named.join(', ')} and ${more} more` : named.join(', ');
}
