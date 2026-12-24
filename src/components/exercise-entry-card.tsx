import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Chip } from '@/components/chip';
import { ExerciseHeading, ReadyToGoHeavierChip } from '@/components/exercise-heading';
import { HistoryLine } from '@/components/history-line';
import { LoggedSets } from '@/components/logged-sets';
import { setPresentationFor, useSetFields } from '@/components/set-fields';
import { RepeatLastSet, SetHeading, SetToLogRow } from '@/components/set-to-log';
import type { EntryToLog, WeightUnit } from '@/core/tracker';
import { tracker } from '@/database';
import { newSetBadge } from '@/next-set';
import { runOrAlert } from '@/run-or-alert';
import { space, useAppTheme } from '@/theme';
import { lastTimeLine, unloggedLine } from '@/workout-labels';

type Props = {
  entry: EntryToLog;
  workoutId: string;
  displayUnit: WeightUnit;
  // Done, at its end, closes it again. An Exercise with no Set has none, as
  // it has no recorded lines to close to.
  onDone?: () => void;
  style?: StyleProp<ViewStyle>;
};

// One Exercise of a finished Workout, on Past Workout (S11), opened from its
// recorded lines to be corrected: its Sets, each open to correction, and a row
// to log another one, which waits behind a button, so a stray tap can't add a
// Set to History. With no Set it says why: skipped, or planned. One being
// logged is drawn on the Workout screen instead (see NextSetCard).
export function ExerciseEntryCard({ entry, workoutId, displayUnit, onDone, style }: Props) {
  const [editingSetId, setEditingSetId] = useState<string>();
  const [adding, setAdding] = useState(false);
  const lastTime = lastTimeLine(entry, entry.lastTime?.sets ?? []);
  // At its end, beside Add a set.
  const doneButton = onDone && (
    <Button variant="text" size="small" label="Done" onPress={onDone} style={styles.done} />
  );

  return (
    <Card style={[styles.card, style]}>
      <View style={styles.header}>
        <ExerciseHeading entry={entry} workoutId={workoutId} place="finished" />
      </View>
      {lastTime !== null && <HistoryLine text={lastTime} />}
      {entry.readyToGoHeavier && <ReadyToGoHeavierChip exerciseId={entry.exercise.id} />}
      {entry.sets.length === 0 ? (
        <AppText variant="bodyMedium" tone="muted">
          {unloggedLine(entry)}
        </AppText>
      ) : (
        <View style={styles.sets}>
          <LoggedSets entry={entry} editingSetId={editingSetId} onEdit={setEditingSetId} />
        </View>
      )}
      {adding ? (
        <>
          <AnotherSet entry={entry} displayUnit={displayUnit} />
          {doneButton && <View style={styles.lastRow}>{doneButton}</View>}
        </>
      ) : (
        <View style={styles.lastRow}>
          <Button
            variant="text"
            size="small"
            icon="add"
            label="Add a set or warm-up"
            onPress={() => setAdding(true)}
            style={styles.reveal}
          />
          {doneButton}
        </View>
      )}
    </Card>
  );
}

// The row for another Set. After logging, the weight and the warm-up mark
// stay; reps clear, so a stray tap can't log a duplicate Set. "Repeat last
// set" is for repeating one.
function AnotherSet({ entry, displayUnit }: Pick<Props, 'entry' | 'displayUnit'>) {
  const { colors } = useAppTheme();
  const { trackingType } = entry.exercise;
  const next = useSetFields(trackingType, displayUnit);
  const { hint } = setPresentationFor[trackingType];

  async function logSet() {
    const { values } = next;
    if (!values) return;
    // In the unit its box showed.
    const logged = await runOrAlert("Couldn't log the Set", () =>
      tracker.logSet(entry.id, values, next.fields.unit),
    );
    if (logged) next.clearReps();
  }

  return (
    <View style={[styles.another, { borderTopColor: colors.outlineVariant }]}>
      <SetHeading heading="Add a set" look="muted" problem={next.problem} />
      <SetToLogRow
        kind="new"
        badge={newSetBadge(next.isWarmUp)}
        fields={next.fields}
        logLabel={next.isWarmUp ? 'Log warm-up' : 'Log set'}
        disabled={!next.values}
        onLog={logSet}
      />
      <View style={styles.options}>
        <Chip
          label="Warm-up"
          selected={next.isWarmUp}
          onPress={() => next.setIsWarmUp(!next.isWarmUp)}
        />
        {entry.sets.length > 0 && <RepeatLastSet entryId={entry.id} />}
      </View>
      {hint && (
        <AppText variant="bodySmall" tone="muted">
          {hint}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  sets: {
    gap: space.sm,
  },
  // Set apart from the Sets above it.
  another: {
    gap: space.sm,
    paddingTop: space.md,
    borderTopWidth: 1,
  },
  options: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  reveal: {
    alignSelf: 'flex-start',
    marginLeft: -space.md,
  },
  // Add a set at its start and Done at its end, each a text button whose
  // label lines up with the card's edge.
  lastRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  done: {
    marginLeft: 'auto',
    marginRight: -space.md,
  },
});
