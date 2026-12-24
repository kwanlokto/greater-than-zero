import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { IconButton } from '@/components/icon-button';
import { ProblemLine } from '@/components/problem-line';
import { SetFields, useSetFields } from '@/components/set-fields';
import { rippleRoom, SetBadge } from '@/components/set-to-log';
import { Toggle } from '@/components/toggle';
import {
  describeSet,
  type EntryToLog,
  type TrackingType,
  type WorkoutSet,
} from '@/core/tracker';
import { tracker } from '@/database';
import { runOrAlert } from '@/run-or-alert';
import { minTouch, radius, ripple, space, useAppTheme } from '@/theme';
import { setLabels } from '@/workout-labels';

type LoggedSetsProps = {
  entry: EntryToLog;
  editingSetId: string | undefined;
  onEdit: (setId: string | undefined) => void;
};

// An Exercise's logged Sets, each a row that opens to correct it, one at a
// time. A drop stands under its Set, set in from it.
export function LoggedSets({ entry, editingSetId, onEdit }: LoggedSetsProps) {
  const { trackingType } = entry.exercise;
  const labels = setLabels(entry.sets);

  return entry.sets.map((set, index) =>
    set.id === editingSetId ? (
      <SetEditor
        key={set.id}
        set={set}
        trackingType={trackingType}
        onDone={() => onEdit(undefined)}
      />
    ) : (
      <SetRow
        key={set.id}
        set={set}
        label={labels[index]}
        trackingType={trackingType}
        onPress={() => onEdit(set.id)}
      />
    ),
  );
}

type SetRowProps = {
  set: WorkoutSet;
  label: string;
  trackingType: TrackingType;
  onPress: () => void;
};

function SetRow({ set, label, trackingType, onPress }: SetRowProps) {
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens this set for correcting"
      onPress={onPress}
      android_ripple={ripple(colors.onSurface)}
      style={[styles.setRow, set.isDrop && styles.dropRow]}
    >
      <SetBadge kind="done" label={label} />
      <AppText variant="titleMedium" style={styles.setText}>
        {describeSet(trackingType, set)}
      </AppText>
      <Icon name="edit" size={20} color={colors.onSurfaceVariant} />
    </Pressable>
  );
}

type SetEditorProps = {
  set: WorkoutSet;
  trackingType: TrackingType;
  onDone: () => void;
};

// Corrects a logged Set in its own unit, including whether it's a warm-up,
// which a drop never is; or deletes it, and its drops with it. Nothing
// changes until Save.
function SetEditor({ set, trackingType, onDone }: SetEditorProps) {
  const { colors } = useAppTheme();
  const edit = useSetFields(trackingType, set.weightUnit, set);

  async function save() {
    const { values } = edit;
    if (!values) return;
    if (await runOrAlert("Couldn't correct the Set", () => tracker.editSet(set.id, values))) {
      onDone();
    }
  }

  async function remove() {
    if (await runOrAlert("Couldn't delete the Set", () => tracker.deleteSet(set.id))) onDone();
  }

  return (
    <View style={[styles.editor, { backgroundColor: colors.surfaceContainerHigh }]}>
      <View style={styles.inputs}>
        <SetFields {...edit.fields} />
      </View>
      {!set.isDrop && (
        <View style={styles.warmUp}>
          <AppText style={styles.setText}>Warm-up</AppText>
          <Toggle
            accessibilityLabel="Warm-up"
            value={edit.isWarmUp}
            onValueChange={edit.setIsWarmUp}
          />
        </View>
      )}
      {/* Save last, at the end, as in a dialog; Delete at the start, apart. */}
      <View style={styles.editorActions}>
        <IconButton icon="delete" label="Delete" tone="danger" tonal onPress={remove} />
        <Button variant="outlined" label="Cancel" onPress={onDone} style={styles.editorAction} />
        <Button label="Save" disabled={!edit.values} onPress={save} style={styles.editorAction} />
      </View>
      {/* Under the buttons, so they don't move while a number is typed. */}
      {edit.problem && <ProblemLine problem={edit.problem} />}
    </View>
  );
}

const styles = StyleSheet.create({
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: minTouch,
    ...rippleRoom,
  },
  // A drop, set in under its Set by half a badge.
  dropRow: {
    marginLeft: space.lg - space.sm,
  },
  setText: {
    flex: 1,
  },
  inputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  editor: {
    borderRadius: radius.md,
    padding: space.md,
    gap: space.md,
  },
  warmUp: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: minTouch,
  },
  editorActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  editorAction: {
    flex: 1,
  },
});
