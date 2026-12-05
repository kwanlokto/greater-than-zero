import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { describeSet, type ExerciseEntry, type Workout } from '@/core/tracker';
import { radius, space, useAppTheme } from '@/theme';
import { setLabels, workoutName, workoutTimes } from '@/workout-labels';

type Props = {
  workout: Workout;
  onPress: () => void;
};

// A finished Workout as it was recorded: its name and when it took place, then
// each Exercise with its Sets, weights in the display unit. Pressing it opens
// it, to repeat or correct.
export function WorkoutCard({ workout, onPress }: Props) {
  const { colors } = useAppTheme();

  return (
    <Card onPress={onPress} accessibilityHint="Opens this workout for editing" style={styles.card}>
      <View style={styles.header}>
        {/* The name sits close to the time under it, which belongs with it. */}
        <View style={styles.title}>
          <AppText variant="titleLarge">{workoutName(workout)}</AppText>
          <View style={styles.time}>
            <Icon name="schedule" size={18} color={colors.onSurfaceVariant} />
            <AppText variant="bodyMedium" tone="muted">
              {workoutTimes(workout)}
            </AppText>
          </View>
        </View>
        <Icon name="chevron_right" color={colors.onSurfaceVariant} />
      </View>
      {workout.entries.map(entry => (
        <RecordedExerciseEntry key={entry.id} entry={entry} />
      ))}
    </Card>
  );
}

// An Exercise's Sets as a wrapping row of pills, each with its label: W for a
// warm-up, then 1, 2… for working Sets.
function RecordedExerciseEntry({ entry }: { entry: ExerciseEntry }) {
  const { colors } = useAppTheme();
  const labels = setLabels(entry.sets);

  return (
    <View style={styles.entry}>
      <AppText variant="titleMedium">{entry.exercise.name}</AppText>
      {entry.state === 'skipped' ? (
        // Kept in the Workout's order for its next repeat.
        <AppText variant="bodyMedium" tone="muted">
          Skipped
        </AppText>
      ) : (
        <View style={styles.sets}>
          {entry.sets.map((set, index) => (
            <View
              key={set.id}
              style={[styles.set, { backgroundColor: colors.surfaceContainerHighest }]}
            >
              <AppText variant="labelLarge" tone="muted">
                {labels[index]}
              </AppText>
              <AppText variant="bodyMedium">
                {describeSet(entry.exercise.trackingType, set)}
              </AppText>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
  },
  title: {
    flex: 1,
    gap: space.xs,
  },
  time: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  entry: {
    gap: space.xs,
  },
  sets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.xs,
  },
  set: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space.sm,
    borderRadius: radius.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
});
