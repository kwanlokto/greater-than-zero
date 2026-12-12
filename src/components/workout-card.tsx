import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { ExercisesInGroups } from '@/components/superset-group';
import { describeSet, resultOf, type ExerciseEntry, type Workout } from '@/core/tracker';
import { blockTitle, resultLine } from '@/interval-block-labels';
import { radius, space, useAppTheme } from '@/theme';
import { setsWithDrops, workoutName, workoutTimes } from '@/workout-labels';

type Props = {
  workout: Workout;
  onPress: () => void;
};

// A finished Workout as it was recorded: its name and when it took place, then
// each Exercise with its Sets, weights in the display unit, and each Interval
// block with what it came to. Pressing it opens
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
      <ExercisesInGroups
        entries={workout.entries}
        gap={space.lg}
        inCard
        renderEntry={entry => <RecordedExerciseEntry entry={entry} />}
        renderBlock={entries => <RecordedBlock entries={entries} />}
      />
    </Card>
  );
}

// An Exercise's Sets as a wrapping row of pills, each with its label: W for a
// warm-up, then 1, 2… for working Sets. A Set's drops stand under it in its
// pill, marked D1, D2…, so the Set reads as one effort.
function RecordedExerciseEntry({ entry }: { entry: ExerciseEntry }) {
  const { colors } = useAppTheme();
  const { trackingType } = entry.exercise;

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
          {setsWithDrops(entry.sets).map(({ set, label, drops }) => (
            <View
              key={set.id}
              style={[styles.set, { backgroundColor: colors.surfaceContainerHighest }]}
            >
              {[{ set, label }, ...drops].map(line => (
                <View key={line.set.id} style={styles.setLine}>
                  <AppText variant="labelLarge" tone="muted">
                    {line.label}
                  </AppText>
                  <AppText variant="bodyMedium">{describeSet(trackingType, line.set)}</AppText>
                </View>
              ))}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

// An Interval block: its title, its Exercises, and what it came to.
function RecordedBlock({ entries }: { entries: ExerciseEntry[] }) {
  const { block } = entries[0].inBlock!;
  const result = resultOf(
    block,
    entries.map(entry => entry.inBlock!),
    new Date(),
  );

  return (
    <View style={styles.entry}>
      <AppText variant="titleMedium">{blockTitle(block.settings, entries.length)}</AppText>
      <AppText variant="bodyMedium" tone="muted">
        {entries.map(entry => entry.exercise.name).join(', ')}
      </AppText>
      <AppText variant="bodyMedium">{resultLine(result, block.settings)}</AppText>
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
  // Each pill as tall as its own lines: a Set with drops is taller.
  sets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: space.xs,
  },
  set: {
    borderRadius: radius.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  setLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space.sm,
  },
});
