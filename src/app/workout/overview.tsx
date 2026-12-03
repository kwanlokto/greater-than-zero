import { View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { ExerciseEntryCard, entryCardKey } from '@/components/exercise-entry-card';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import type { ExerciseState } from '@/core/tracker';
import { tracker } from '@/database';
import { space } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';
import { useWorkoutInProgress } from '@/use-workout-in-progress';
import { stateTitles } from '@/workout-labels';

// The parts of the overview, in the order the lifter goes through them.
const groups: ExerciseState[] = ['done', 'current', 'to do', 'skipped'];

// The whole Workout in progress, opened from its screen's count line, for
// looking and correcting: each Exercise with its Set count, which opens to
// its Sets to correct or delete them. An Exercise can be removed, but nothing
// is logged here, and nothing here changes which Exercise comes next.
export default function WorkoutOverviewScreen() {
  const workout = useWorkoutInProgress();
  const displayUnit = useTrackerQuery(() => tracker.getDisplayUnit(), []);

  if (workout === undefined || displayUnit === undefined) return null;
  if (workout === null) {
    return (
      <Screen>
        <EmptyState icon="barbell-outline" title="No workout in progress." />
      </Screen>
    );
  }

  return (
    <Screen contentStyle={{ gap: space.lg }}>
      {workout.entries.length === 0 && (
        <EmptyState icon="barbell-outline" title="No exercises yet" />
      )}
      {groups.map(state => {
        const entries = workout.entries.filter(entry => entry.state === state);
        if (entries.length === 0) return null;
        return (
          <Section key={state} title={stateTitles[state]}>
            <View style={{ gap: space.md }}>
              {entries.map(entry => (
                <ExerciseEntryCard
                  key={entryCardKey(entry)}
                  entry={entry}
                  displayUnit={displayUnit}
                  mode="overview"
                />
              ))}
            </View>
          </Section>
        );
      })}
    </Screen>
  );
}
