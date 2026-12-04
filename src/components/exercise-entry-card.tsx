import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { alertPrompter } from '@/alert-prompter';
import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Chip } from '@/components/chip';
import { IconButton } from '@/components/icon-button';
import { SetFields, setPresentationFor, useSetFields } from '@/components/set-fields';
import { Toggle } from '@/components/toggle';
import {
  describeSet,
  type EntryToLog,
  type PlannedSet,
  type TrackingType,
  type WeightUnit,
  type WorkoutSet,
} from '@/core/tracker';
import { tracker } from '@/database';
import { formatLocalDate } from '@/dates';
import { actionsFor, removeExercise, type ExerciseAction } from '@/exercise-actions';
import { runOrAlert } from '@/run-or-alert';
import { minTouch, radius, space, useAppTheme } from '@/theme';
import { setCount, setLabels, unloggedLine } from '@/workout-labels';

// What a card offers goes by where its Exercise stands, and by whether it's in
// the Workout overview:
// - The current Exercise, outside the overview, is being logged: it takes
//   Sets.
// - Any other Exercise outside the overview is a finished Workout's, opened
//   from History. It's mostly read there, so the row for another Set waits
//   behind a button.
// - In the overview of a Workout in progress, an Exercise is there for
//   looking and correcting. Its Set count opens to its Sets, which can be
//   corrected or deleted, and nothing is logged or swapped, so nothing there
//   changes what comes next.
// Unless it's being logged, an Exercise with no Set says why: skipped, or
// planned.
// Telling the first two apart by the Exercise's state rests on where cards are
// shown: the Workout screen (S09) shows only the current Exercise, and a past
// Workout's screen (S11) opens only for finished Workouts, which have none.
type Props = {
  entry: EntryToLog;
  displayUnit: WeightUnit;
  inOverview?: boolean;
};

// The key to give each card. Swapping the Exercise starts its card afresh, so
// the boxes of its planned Sets don't keep numbers meant for the Exercise
// swapped out.
export function entryCardKey(entry: Pick<EntryToLog, 'id' | 'exercise'>): string {
  return `${entry.id}:${entry.exercise.id}`;
}

// One Exercise in a Workout: its Sets, each open to correction, the Sets still
// planned, and a row to log another one.
export function ExerciseEntryCard({ entry, displayUnit, inOverview = false }: Props) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { trackingType } = entry.exercise;
  // See Props for what this goes by.
  const logging = !inOverview && entry.state === 'current';
  const [editingSetId, setEditingSetId] = useState<string>();
  const [menuOpen, setMenuOpen] = useState(false);
  // In the overview, Sets show once the lifter opens them.
  const [showingSets, setShowingSets] = useState(false);
  const setsShown = entry.sets.length > 0 && (!inOverview || showingSets);
  // While Sets are still planned, the row for another one waits behind a
  // button, so a long Workout is less to scroll through. In a finished
  // Workout it waits there too, so a stray tap can't add a Set to History.
  const [addingAnother, setAddingAnother] = useState(false);
  // After logging, the weight and the warm-up mark stay; reps clear, so a stray
  // tap can't log a duplicate Set. "Same as last set" is for repeating one.
  const next = useSetFields(trackingType, displayUnit);
  const labels = setLabels(entry.sets, entry.plannedSets);
  const { hint } = setPresentationFor[trackingType];
  const hasPlanned = entry.plannedSets.length > 0;
  const addRowFolded = (hasPlanned || !logging) && !addingAnother;

  async function logSet() {
    const { values } = next;
    if (!values) return;
    // In the unit its box showed.
    const logged = await runOrAlert("Couldn't log the Set", () =>
      tracker.logSet(entry.id, values, next.fields.unit),
    );
    if (logged) {
      next.clearReps();
    }
  }

  // navigate, not push, so a double tap opens the chooser once.
  const swap = () =>
    router.navigate({ pathname: '/workout/choose-exercise', params: { swapEntryId: entry.id } });

  // The Exercise's own screens, a tap from its card: where its rest length and
  // rep range are kept, and how it has progressed. Back returns here.
  const openSettings = () =>
    router.navigate({ pathname: '/exercises/[id]', params: { id: entry.exercise.id } });
  const openProgress = () =>
    router.navigate({
      pathname: '/progress/[exerciseId]',
      params: { exerciseId: entry.exercise.id },
    });

  // The ⋯ sheet. Which actions it offers, and removing the Exercise, are
  // decided in exercise-actions.ts; how each looks and where it goes is here.
  const sheet: Record<ExerciseAction, Omit<SheetAction, 'label'>> = {
    'Swap exercise': { icon: 'swap-horizontal', onPress: swap },
    'Rest and rep range': { icon: 'timer-outline', onPress: openSettings },
    Progress: { icon: 'stats-chart-outline', onPress: openProgress },
    'Remove exercise': {
      icon: 'trash-outline',
      destructive: true,
      onPress: () => void removeExercise(tracker, alertPrompter, entry),
    },
  };
  const actions: SheetAction[] = actionsFor(entry, { inOverview }).map(label => ({
    label,
    ...sheet[label],
  }));

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <AppText variant="heading" style={styles.name}>
          {entry.exercise.name}
        </AppText>
        <IconButton
          icon="ellipsis-horizontal"
          label={`More for ${entry.exercise.name}`}
          onPress={() => setMenuOpen(true)}
          style={styles.more}
        />
      </View>
      {!inOverview && <LastTimeLine entry={entry} />}
      {!inOverview && <ReadyToGoHeavierLine entry={entry} onPress={openSettings} />}
      {!logging && entry.sets.length === 0 && (
        <AppText variant="caption" tone="muted">
          {unloggedLine(entry)}
        </AppText>
      )}
      {inOverview && entry.sets.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showingSets }}
          accessibilityHint={showingSets ? 'Hides its sets' : 'Shows its sets, to correct them'}
          onPress={() => setShowingSets(!showingSets)}
          style={({ pressed }) => [styles.setCount, pressed && styles.pressed]}
        >
          <AppText variant="label" tone="muted">
            {setCount(entry.sets.length)}
          </AppText>
          <Ionicons
            name={showingSets ? 'chevron-up' : 'chevron-down'}
            size={16}
            color={colors.textMuted}
          />
        </Pressable>
      )}
      {(setsShown || (hasPlanned && !inOverview)) && (
        <View style={styles.sets}>
          {setsShown &&
            entry.sets.map((set, index) =>
              set.id === editingSetId ? (
                <SetEditor
                  key={set.id}
                  set={set}
                  trackingType={trackingType}
                  onDone={() => setEditingSetId(undefined)}
                />
              ) : (
                <SetRow
                  key={set.id}
                  set={set}
                  label={labels[index]}
                  trackingType={trackingType}
                  onPress={() => setEditingSetId(set.id)}
                />
              ),
            )}
          {!inOverview &&
            entry.plannedSets.map((planned, index) => (
              <PlannedSetRow
                key={planned.id}
                planned={planned}
                label={labels[entry.sets.length + index]}
                trackingType={trackingType}
                // The next one to do stands out.
                isNext={index === 0}
              />
            ))}
        </View>
      )}
      {inOverview ? null : addRowFolded ? (
        <Button
          variant="ghost"
          size="small"
          icon="add"
          label="Add a set or warm-up"
          onPress={() => setAddingAnother(true)}
          style={styles.reveal}
        />
      ) : (
        <View style={[styles.another, { borderTopColor: colors.border }]}>
          <AppText variant="overline" tone="muted">
            {hasPlanned ? 'Add another set' : 'Add a set'}
          </AppText>
          <View style={styles.inputs}>
            <SetBadge kind="new" label={next.isWarmUp ? 'W' : '+'} />
            <SetFields {...next.fields} />
            <Button
              variant={hasPlanned ? 'tonal' : 'primary'}
              label="Log"
              accessibilityLabel={next.isWarmUp ? 'Log warm-up' : 'Log set'}
              disabled={!next.values}
              onPress={logSet}
              style={styles.log}
            />
          </View>
          {next.problem && <SetProblem problem={next.problem} />}
          <View style={styles.options}>
            <Chip
              label="Warm-up"
              selected={next.isWarmUp}
              onPress={() => next.setIsWarmUp(!next.isWarmUp)}
            />
            {entry.sets.length > 0 && (
              <Button
                variant="ghost"
                size="small"
                icon="copy-outline"
                label="Same as last set"
                onPress={async () => {
                  await runOrAlert("Couldn't copy the last Set", () =>
                    tracker.logSameAsLastSet(entry.id),
                  );
                }}
              />
            )}
          </View>
          {hint && (
            <AppText variant="caption" tone="muted">
              {hint}
            </AppText>
          )}
        </View>
      )}
      <ActionSheet
        visible={menuOpen}
        title={entry.exercise.name}
        actions={actions}
        onClose={() => setMenuOpen(false)}
      />
    </Card>
  );
}

type SetBadgeProps = {
  // done: a logged Set. planned: one still to do. new: the row for another.
  kind: 'done' | 'planned' | 'new';
  // Its number among the working Sets, or W for a warm-up.
  label: string;
};

// The mark at the start of each Set's row, lining the rows up.
function SetBadge({ kind, label }: SetBadgeProps) {
  const { colors } = useAppTheme();
  const done = kind === 'done';

  return (
    <View
      importantForAccessibility={kind === 'new' ? 'no-hide-descendants' : 'auto'}
      accessibilityElementsHidden={kind === 'new'}
      style={[
        styles.badge,
        done
          ? { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }
          : { borderColor: colors.border },
      ]}
    >
      <AppText variant="label" style={{ color: done ? colors.onPrimarySoft : colors.textMuted }}>
        {label}
      </AppText>
    </View>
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
      android_ripple={{ color: colors.pressed }}
      style={({ pressed }) => [styles.setRow, pressed && styles.pressed]}
    >
      <SetBadge kind="done" label={label} />
      <AppText variant="bodyStrong" style={styles.setText}>
        {describeSet(trackingType, set)}
      </AppText>
      <Ionicons name="create-outline" size={20} color={colors.textFaint} />
    </Pressable>
  );
}

type PlannedSetRowProps = {
  planned: PlannedSet;
  label: string;
  trackingType: TrackingType;
  isNext: boolean;
};

// A planned Set, pre-filled from the Set it repeats, in that Set's unit.
// Logging it confirms it, with any numbers changed on the day.
function PlannedSetRow({ planned, label, trackingType, isNext }: PlannedSetRowProps) {
  const fields = useSetFields(trackingType, planned.weightUnit, planned);

  async function confirm() {
    const { values } = fields;
    if (!values) return;
    await runOrAlert("Couldn't log the Set", () => tracker.confirmPlannedSet(planned.id, values));
  }

  return (
    <>
      <View style={styles.inputs}>
        <SetBadge kind="planned" label={label} />
        <SetFields {...fields.fields} />
        <Button
          variant={isNext ? 'primary' : 'tonal'}
          label="Log"
          accessibilityLabel={planned.isWarmUp ? 'Log warm-up' : `Log set ${label}`}
          disabled={!fields.values}
          onPress={confirm}
          style={styles.log}
        />
      </View>
      {fields.problem && <SetProblem problem={fields.problem} />}
    </>
  );
}

// Why a Set's row can't be logged yet, under it.
function SetProblem({ problem }: { problem: string }) {
  return (
    <AppText variant="caption" tone="danger">
      {problem}
    </AppText>
  );
}

type SetEditorProps = {
  set: WorkoutSet;
  trackingType: TrackingType;
  onDone: () => void;
};

// Corrects a logged Set in its own unit, including whether it's a warm-up; or
// deletes it. Nothing changes until Save.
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
    <View style={[styles.editor, { borderColor: colors.primary }]}>
      <View style={styles.inputs}>
        <SetFields {...edit.fields} />
      </View>
      {edit.problem && <SetProblem problem={edit.problem} />}
      <View style={styles.warmUp}>
        <AppText style={styles.setText}>Warm-up</AppText>
        <Toggle
          accessibilityLabel="Warm-up"
          value={edit.isWarmUp}
          onValueChange={edit.setIsWarmUp}
        />
      </View>
      <View style={styles.editorActions}>
        <Button label="Save" disabled={!edit.values} onPress={save} style={styles.editorAction} />
        <Button variant="secondary" label="Cancel" onPress={onDone} style={styles.editorAction} />
        <IconButton icon="trash-outline" label="Delete" tone="danger" filled onPress={remove} />
      </View>
    </View>
  );
}

// The Exercise's working Sets from the finished Workout before this one, to
// beat. Nothing when it wasn't done before.
function LastTimeLine({ entry }: { entry: EntryToLog }) {
  const { colors } = useAppTheme();
  const { lastTime, exercise } = entry;
  if (!lastTime) return null;

  const describe = (set: WorkoutSet) => describeSet(exercise.trackingType, set);
  return (
    <View style={styles.lastTime}>
      <Ionicons
        name="time-outline"
        size={16}
        color={colors.textMuted}
        style={styles.lastTimeIcon}
      />
      <AppText variant="caption" tone="muted" style={styles.setText}>
        Last time, {formatLocalDate(lastTime.localDate)}: {lastTime.sets.map(describe).join(', ')}
      </AppText>
    </View>
  );
}

// Shown when every working Set of the Exercise's last session reached the top
// of its rep range. Tapping it opens the Exercise, where that range is kept
// and the rule is spelled out, so the hint explains itself.
function ReadyToGoHeavierLine({ entry, onPress }: { entry: EntryToLog; onPress: () => void }) {
  const { colors } = useAppTheme();
  if (!entry.readyToGoHeavier) return null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens this exercise's rep range, which the hint goes by"
      // Drawn as a pill; touched like a button 48 high.
      hitSlop={10}
      onPress={onPress}
      style={({ pressed }) => [
        styles.ready,
        { backgroundColor: colors.primarySoft },
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name="trending-up" size={16} color={colors.onPrimarySoft} />
      <AppText variant="label" style={{ color: colors.onPrimarySoft }}>
        Ready to go heavier
      </AppText>
      <Ionicons name="chevron-forward" size={14} color={colors.onPrimarySoft} />
    </Pressable>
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
  name: {
    flex: 1,
  },
  setCount: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    minHeight: minTouch,
    marginVertical: -space.sm,
  },
  // Its icon lines up with the card's edge; the touch area runs past it.
  more: {
    marginRight: -space.md,
    marginVertical: -space.sm,
  },
  lastTime: {
    flexDirection: 'row',
    gap: space.xs,
  },
  lastTimeIcon: {
    marginTop: 1,
  },
  ready: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  sets: {
    gap: space.sm,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: minTouch,
  },
  setText: {
    flex: 1,
  },
  pressed: {
    opacity: 0.6,
  },
  badge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  log: {
    width: 68,
    paddingHorizontal: 0,
  },
  reveal: {
    alignSelf: 'flex-start',
    marginLeft: -space.md,
  },
  another: {
    gap: space.sm,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  options: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  editor: {
    borderWidth: 1.5,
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
