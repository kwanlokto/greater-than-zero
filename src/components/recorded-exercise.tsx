import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { resultOf, type ExerciseEntry } from '@/core/tracker';
import { blockTitle, repsByExerciseLines, resultLine } from '@/interval-block-labels';
import { space } from '@/theme';
import { recordedLines, unloggedLine } from '@/workout-labels';

type Props = {
  entry: ExerciseEntry;
  // At the name's end, such as the pencil that opens it on Past Workout.
  trailing?: ReactNode;
};

// An Exercise of a finished Workout as History writes it: its name, then a
// line per weight (see recordedLines), a warm-up's muted and marked, a drop
// under its Set. One way of writing it on the Day (S12) and Past Workout
// (S11), so a Workout reads the same wherever it's looked back at.
export function RecordedExercise({ entry, trailing }: Props) {
  const lines = recordedLines(entry.exercise.trackingType, entry.sets);

  return (
    <View>
      <View style={styles.name}>
        <AppText variant="titleMedium" style={styles.grow}>
          {entry.exercise.name}
        </AppText>
        {trailing}
      </View>
      {lines.length === 0 ? (
        <AppText variant="bodyMedium" tone="muted">
          {unloggedLine(entry)}
        </AppText>
      ) : (
        lines.map((line, index) => (
          <AppText
            key={index}
            variant="bodyMedium"
            tone={line.kind === 'warm-up' ? 'muted' : undefined}
            style={styles.digits}
          >
            {line.kind === 'drop' ? `↳ ${line.text} ` : `${line.text} `}
            {line.kind !== 'working' && (
              <AppText variant="bodySmall" tone="muted">
                {line.kind === 'drop' ? 'drop' : 'warm-up'}
              </AppText>
            )}
          </AppText>
        ))
      )}
    </View>
  );
}

type BlockProps = {
  // The block's Exercises, in its order.
  entries: ExerciseEntry[];
  trailing?: ReactNode;
};

// An Interval block of a finished Workout: its title, its Exercises, what it
// came to, and each Exercise's reps where they were counted.
export function RecordedBlock({ entries, trailing }: BlockProps) {
  const { block } = entries[0].inBlock!;
  const result = resultOf(
    block,
    entries.map(entry => entry.inBlock!),
    new Date(),
  );
  const names = entries.map(entry => entry.exercise.name);
  const reps = repsByExerciseLines(result, names);

  return (
    <View>
      <View style={styles.name}>
        <AppText variant="titleMedium" style={styles.grow}>
          {blockTitle(block.settings, entries.length)}
        </AppText>
        {trailing}
      </View>
      <AppText variant="bodyMedium" tone="muted">
        {names.join(', ')}
      </AppText>
      <AppText variant="bodyMedium" style={styles.digits}>
        {resultLine(result, block.settings)}
      </AppText>
      {reps.length > 0 && (
        <AppText variant="bodyMedium" style={styles.digits}>
          {reps.join(' · ')}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  name: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.xs,
  },
  grow: {
    flex: 1,
  },
  // Equal-width digits, so a line of reps reads as a column of numbers.
  digits: {
    fontVariant: ['tabular-nums'],
  },
});
