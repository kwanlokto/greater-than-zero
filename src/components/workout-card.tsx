import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { FirstLineIcon } from '@/components/first-line-icon';
import { Icon } from '@/components/icon';
import { RecordedBlock, RecordedExercise } from '@/components/recorded-exercise';
import { ExercisesInGroups } from '@/components/superset-group';
import type { Workout } from '@/core/tracker';
import { space, useAppTheme } from '@/theme';
import { workoutName, workoutTimes } from '@/workout-labels';

type Props = {
  workout: Workout;
  onPress: () => void;
};

// A finished Workout as it was recorded: its name and when it took place, then
// each Exercise with its Sets a line per weight (see RecordedExercise), weights
// in the display unit, and each Interval block with what it came to, a line
// between each. Pressing it opens it, to repeat or correct.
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
        <FirstLineIcon variant="titleLarge" name="chevron_right" color={colors.onSurfaceVariant} />
      </View>
      {/* Its own box, so the card's gap isn't added either side of a line. */}
      <View>
        <ExercisesInGroups
          entries={workout.entries}
          gap={space.md}
          inCard
          divided
          renderEntry={entry => <RecordedExercise entry={entry} />}
          renderBlock={entries => <RecordedBlock entries={entries} />}
        />
      </View>
    </Card>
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
});
