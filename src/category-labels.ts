import { inLibraryOrder, muscleGroups, type MuscleGroup } from '@/core/tracker';
import { muscleGroupLabels } from '@/exercise-labels';

// The muscle groups a Category trains, as the second line of its row: "Back ·
// Biceps", in the library's order, or "Every muscle group" for all ten.
export function muscleGroupsLine(groups: readonly MuscleGroup[]): string {
  const inOrder = inLibraryOrder(groups);
  if (inOrder.length === muscleGroups.length) return 'Every muscle group';
  return inOrder.map(group => muscleGroupLabels[group]).join(' · ');
}
