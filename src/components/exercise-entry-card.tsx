import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { alertPrompter } from '@/alert-prompter';
import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { AssistChip, Chip } from '@/components/chip';
import { DoneLine } from '@/components/done-line';
import { Icon, type IconName } from '@/components/icon';
import { IconButton } from '@/components/icon-button';
import { ProblemLine } from '@/components/problem-line';
import { SetFields, setPresentationFor, useSetFields } from '@/components/set-fields';
import { Toggle } from '@/components/toggle';
import {
  describeSet,
  type EntryToLog,
  type LastTime,
  type PlannedSet,
  type TrackingType,
  type WeightUnit,
  type WorkoutSet,
} from '@/core/tracker';
import { tracker } from '@/database';
import { formatLocalDate } from '@/dates';
import { weightBoxOf } from '@/form-values';
import {
  actionsFor,
  removeExercise,
  takeOutOfSuperset,
  type CardPlace,
  type ExerciseAction,
} from '@/exercise-actions';
import { newSetBadge, nextSetOf, type NextSet } from '@/next-set';
import { runOrAlert } from '@/run-or-alert';
import { unbroken } from '@/text';
import { buttonHeight, minTouch, radius, ripple, space, type, useAppTheme } from '@/theme';
import { loggedSetCount, setLabels, unloggedLine } from '@/workout-labels';

// What a card offers goes by where its Exercise stands:
// - The current Exercise is being logged, one Set at a time: it shows only its
//   Next set (see next-set.ts), the first planned one or with none planned a
//   new one, and of last time only the Set that one matches. Its logged Sets
//   wait behind their count, which opens to them for correcting.
// - Any other Exercise is a finished Workout's, opened from History. It's
//   mostly read there, so the row for another Set waits behind a button.
// Unless it's being logged, an Exercise with no Set says why: skipped, or
// planned.
// Telling the two apart by the Exercise's state rests on where cards are
// shown: every Exercise of a page of the Workout screen (S09) is drawn as the
// current Exercise, which it is once it's on screen and due (see
// workoutPages), and a past Workout's screen (S11) opens only for finished
// Workouts, which have none.
type Props = {
  entry: EntryToLog;
  workoutId: string;
  displayUnit: WeightUnit;
  // Where the card is, for what its ⋯ sheet offers (see actionsFor).
  place: CardPlace;
  // On a Superset's page, its Exercises, this one among them: the logged Sets
  // the card folds are all of theirs, opened to a list for each.
  superset?: EntryToLog[];
  // On the Workout screen, Drop set (see DropSet).
  drop?: DropSet;
  // On Past Workout (S11), where it's opened from its recorded lines to be
  // corrected: Done, at its end, closes it again.
  onDone?: () => void;
  style?: StyleProp<ViewStyle>;
};

// Drop set, beside the Next set of the Exercise due: offered for the Exercise
// whose Set was logged last on the page (see dropSetOffer), which in a
// Superset may be another. Once pressed, a drop set is under way for that
// one (see EntryToLog.dropUnderWay), its Next set a drop until one is logged
// or the lifter cancels it.
export type DropSet = {
  offeredFor: EntryToLog | undefined;
  onStart: () => void;
  onCancel: () => void;
};

// One Exercise in a Workout: its Sets, each open to correction, its next Set
// while it's being logged, and a row to log another one.
export function ExerciseEntryCard({
  entry,
  workoutId,
  displayUnit,
  place,
  superset,
  drop,
  onDone,
  style,
}: Props) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { trackingType } = entry.exercise;
  // See Props for what this goes by.
  const logging = entry.state === 'current';
  const [editingSetId, setEditingSetId] = useState<string>();
  const [menuOpen, setMenuOpen] = useState(false);
  // While the Exercise is being logged, its Sets show once the lifter opens
  // them, and are folded each time its card is drawn afresh.
  const folded = logging;
  const [showingSets, setShowingSets] = useState(false);
  // In a Superset, every one of its Exercises' Sets, a list for each.
  const logged = superset ?? [entry];
  const loggedCount = logged.reduce((count, each) => count + each.sets.length, 0);
  const setsShown = loggedCount > 0 && (!folded || showingSets);
  const dropping = logging && entry.dropUnderWay;
  // In a finished Workout the row for another Set waits behind a button, so a
  // stray tap can't add a Set to History.
  const [addingAnother, setAddingAnother] = useState(false);
  // The unit of the new Set's weight: the display unit, until the plan is
  // done and its box starts at the last working Set's weight, which keeps that
  // Set's unit from then on.
  const [startedIn, setStartedIn] = useState<WeightUnit>();
  // The row for a new Set. After logging, the weight and the warm-up mark
  // stay; reps clear, so a stray tap can't log a duplicate Set. "Repeat last
  // set" is for repeating one.
  const next = useSetFields(trackingType, startedIn ?? displayUnit);
  // Being logged, the one Set to log, its heading, badge and Last time: a
  // drop, once Drop set is pressed.
  const nextSet = logging ? nextSetOf(entry, { isWarmUp: next.isWarmUp }) : undefined;
  // With nothing planned, the row for a new Set is the Next set: once every
  // planned Set is done, it's there for a Set more, under a line saying so.
  // While Sets are planned there's none: they're logged one at a time. A drop
  // has a row of its own.
  const newNext = nextSet && !nextSet.planned && !dropping ? nextSet : undefined;
  const showsNewRow = newNext !== undefined || !logging;
  // Beside the Next set's heading: Drop set, or, while a drop is the Next
  // set, the way back from it.
  const dropButton = dropping ? (
    <HeadingButton icon="close" label="Cancel drop" onPress={() => drop?.onCancel()} />
  ) : drop?.offeredFor ? (
    <HeadingButton
      icon="trending_down"
      label="Drop set"
      accessibilityLabel={`Drop set of ${drop.offeredFor.exercise.name}`}
      onPress={drop.onStart}
    />
  ) : undefined;
  const addRowFolded = !logging && !addingAnother;
  // At its end on Past Workout, beside Add a set, closing it.
  const doneButton = onDone && (
    <Button variant="text" size="small" label="Done" onPress={onDone} style={styles.done} />
  );
  // Once the plan is done, the row for a Set more starts at the last working
  // Set's weight, in its unit (see NextSet.startsFrom).
  const startsFrom = nextSet?.startsFrom;
  const { onChangeWeight } = next.fields;
  useEffect(() => {
    if (!startsFrom) return;
    onChangeWeight(weightBoxOf(startsFrom.weight));
    setStartedIn(startsFrom.weightUnit);
    // Only as the plan comes to be done: from then on the box keeps what's
    // typed in it, in that unit.
  }, [nextSet?.planDone]);
  const { hint } = setPresentationFor[trackingType];
  // Last time's Sets, to beat: being logged, only the one the Next set
  // matches, and none when nothing matches it.
  const lastTimeShown = logging
    ? nextSet?.lastTime
      ? [nextSet.lastTime]
      : []
    : (entry.lastTime?.sets ?? []);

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

  // The Exercise's own screens, a tap from its card: where its rest length and
  // rep range are kept, and how it has progressed. Back returns here.
  // navigate, not push, so a double tap opens one.
  const openSettings = () =>
    router.navigate({ pathname: '/exercises/[id]', params: { id: entry.exercise.id } });
  // The same screen, with its note's box focused to type in.
  const openNote = () =>
    router.navigate({
      pathname: '/exercises/[id]',
      params: { id: entry.exercise.id, focus: 'note' },
    });
  const openProgress = () =>
    router.navigate({
      pathname: '/progress/[exerciseId]',
      params: { exerciseId: entry.exercise.id },
    });

  // Choose exercise, for one to do in turn with this one: one still to do
  // in the Workout, or from the library.
  const openSupersetWith = () =>
    router.navigate({
      pathname: '/workout/choose-exercise',
      params: { supersetWith: entry.id, workoutId },
    });

  // The ⋯ sheet. Which actions it offers, and removing the Exercise, are
  // decided in exercise-actions.ts; how each looks and where it goes is here.
  const sheet: Record<ExerciseAction, Omit<SheetAction, 'label'>> = {
    'Add note': { icon: 'edit_note', onPress: openNote },
    'Edit note': { icon: 'edit_note', onPress: openNote },
    'Superset with…': { icon: 'link', onPress: openSupersetWith },
    'Take out of superset': {
      icon: 'link_off',
      onPress: () => void takeOutOfSuperset(tracker, alertPrompter, entry),
    },
    Progress: { icon: 'monitoring', onPress: openProgress },
    'Remove exercise': {
      icon: 'delete',
      destructive: true,
      onPress: () => void removeExercise(tracker, alertPrompter, entry),
    },
  };
  const actions: SheetAction[] = actionsFor(entry, place).map(label => ({
    label,
    ...sheet[label],
  }));

  return (
    <Card prominent={logging} style={[styles.card, style]}>
      <View style={styles.header}>
        {/* Opens the Exercise, where its rest length and rep range are kept,
            as the Workout's title opens its Category. */}
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Opens this exercise's rest length and rep range"
          onPress={openSettings}
          android_ripple={ripple(colors.onSurface)}
          style={styles.name}
        >
          <AppText variant="titleLarge" style={styles.nameText}>
            {entry.exercise.name}
          </AppText>
          <Icon name="tune" size={20} color={colors.primary} />
        </Pressable>
        <IconButton
          icon="more_vert"
          label={`More for ${entry.exercise.name}`}
          tone="muted"
          onPress={() => setMenuOpen(true)}
          style={styles.more}
        />
      </View>
      {logging && entry.exercise.note !== null && <NoteLine note={entry.exercise.note} />}
      <LastTimeLine entry={entry} sets={lastTimeShown} oneLine={logging} />
      <ReadyToGoHeavierLine entry={entry} onPress={openSettings} />
      {!logging && entry.sets.length === 0 && (
        <AppText variant="bodyMedium" tone="muted">
          {unloggedLine(entry)}
        </AppText>
      )}
      {folded && loggedCount > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showingSets }}
          accessibilityHint={showingSets ? 'Hides its sets' : 'Shows its sets, to correct them'}
          onPress={() => setShowingSets(!showingSets)}
          android_ripple={ripple(colors.onSurface)}
          style={styles.setCount}
        >
          <AppText variant="labelLarge" tone="muted">
            {loggedSetCount(loggedCount)}
          </AppText>
          <Icon
            name={showingSets ? 'keyboard_arrow_up' : 'keyboard_arrow_down'}
            size={20}
            color={colors.onSurfaceVariant}
          />
        </Pressable>
      )}
      {/* Being logged, the count's line is there before the first Set too, so
          logging it doesn't push the next Set down under the lifter's thumb. */}
      {logging && loggedCount === 0 && (
        <View style={styles.setCount}>
          <AppText variant="labelLarge" tone="muted">
            {loggedSetCount(0)}
          </AppText>
        </View>
      )}
      {setsShown &&
        logged.map(
          each =>
            each.sets.length > 0 && (
              <View key={each.id} style={styles.sets}>
                {/* In a Superset, each Exercise's Sets under its name. */}
                {superset && (
                  <AppText variant="titleSmall" tone="muted">
                    {each.exercise.name}
                  </AppText>
                )}
                <LoggedSets
                  entry={each}
                  editingSetId={editingSetId}
                  onEdit={setEditingSetId}
                />
              </View>
            ),
        )}
      {nextSet?.planned && (
        <NextPlannedSet
          // Made afresh for each planned Set, so its boxes hold its own numbers
          // and a second tap can't log or skip the one after it.
          key={nextSet.planned.id}
          planned={nextSet.planned}
          heading={nextSet.heading}
          badge={nextSet.badge}
          trackingType={trackingType}
          beside={dropButton}
        />
      )}
      {dropping && nextSet && (
        <NewDrop
          // Made afresh for each drop, starting from the Set before it.
          key={entry.sets.length}
          entryId={entry.id}
          nextSet={nextSet}
          trackingType={trackingType}
          displayUnit={displayUnit}
          beside={dropButton}
        />
      )}
      {/* Above the row for a Set more: what's left is a Set more, or Done. */}
      {nextSet?.planDone && <DoneLine label="All planned sets done" />}
      {!showsNewRow ? null : addRowFolded ? (
        <View style={styles.lastRow}>
          <Button
            variant="text"
            size="small"
            icon="add"
            label="Add a set or warm-up"
            onPress={() => setAddingAnother(true)}
            style={styles.reveal}
          />
          {doneButton}
        </View>
      ) : (
        <View
          style={[
            styles.another,
            // Set apart from the Sets of a finished Workout; as the next Set,
            // it's the card's main row.
            !newNext && [styles.anotherApart, { borderTopColor: colors.outlineVariant }],
          ]}
        >
          <SetHeading
            heading={newNext?.heading ?? 'Add a set'}
            muted={!newNext}
            problem={next.problem}
            beside={dropButton}
          />
          <View style={styles.inputs}>
            <SetBadge kind="new" label={newSetBadge(next.isWarmUp)} />
            <SetFields {...next.fields} />
            <Button
              label="Log"
              accessibilityLabel={next.isWarmUp ? 'Log warm-up' : 'Log set'}
              disabled={!next.values}
              onPress={logSet}
              style={styles.log}
            />
          </View>
          <View style={styles.options}>
            <Chip
              label="Warm-up"
              selected={next.isWarmUp}
              onPress={() => next.setIsWarmUp(!next.isWarmUp)}
            />
            {entry.sets.length > 0 && (
              <Button
                variant="text"
                size="small"
                icon="content_copy"
                label="Repeat last set"
                onPress={async () => {
                  await runOrAlert("Couldn't copy the last Set", () =>
                    tracker.logSameAsLastSet(entry.id),
                  );
                }}
              />
            )}
          </View>
          {hint && (
            <AppText variant="bodySmall" tone="muted">
              {hint}
            </AppText>
          )}
        </View>
      )}
      {!addRowFolded && doneButton && <View style={styles.lastRow}>{doneButton}</View>}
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

// The mark at the start of each Set's row, lining the rows up: outlined until
// the Set is logged, then filled in the colour of what's done.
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
          ? { backgroundColor: colors.tertiaryContainer, borderColor: 'transparent' }
          : { borderColor: colors.outlineVariant },
      ]}
    >
      <AppText
        variant="labelLarge"
        style={{ color: done ? colors.onTertiaryContainer : colors.onSurfaceVariant }}
      >
        {label}
      </AppText>
    </View>
  );
}

type LoggedSetsProps = {
  entry: EntryToLog;
  editingSetId: string | undefined;
  onEdit: (setId: string | undefined) => void;
};

// An Exercise's logged Sets, each a row that opens to correct it, one at a
// time. A drop stands under its Set, set in from it.
function LoggedSets({ entry, editingSetId, onEdit }: LoggedSetsProps) {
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

type NextPlannedSetProps = {
  planned: PlannedSet;
  // Where it stands, e.g. "Set 2 of 4", and its row's mark (see NextSet).
  heading: string;
  badge: string;
  trackingType: TrackingType;
  // Beside its heading: Drop set, when it's offered.
  beside?: ReactNode;
};

// The current Exercise's next Set while Sets are planned: the first planned
// one, pre-filled from the Set it repeats, in that Set's unit. Logging it
// confirms it, with any numbers changed on the day; skipping it drops it.
// Either way the next planned Set takes its place, or with none left, the row
// for a Set more.
function NextPlannedSet({ planned, heading, badge, trackingType, beside }: NextPlannedSetProps) {
  const fields = useSetFields(trackingType, planned.weightUnit, planned);
  // One tap does it: once logged or skipped, the row gives way to the next.
  const acting = useRef(false);

  async function act(failureTitle: string, command: () => Promise<void>) {
    if (acting.current) return;
    acting.current = true;
    if (!(await runOrAlert(failureTitle, command))) acting.current = false;
  }

  function confirm() {
    const { values } = fields;
    if (!values) return;
    void act("Couldn't log the Set", () => tracker.confirmPlannedSet(planned.id, values));
  }

  function skip() {
    void act("Couldn't skip the Set", () => tracker.skipPlannedSet(planned.id));
  }

  return (
    <View style={styles.next}>
      <SetHeading heading={heading} problem={fields.problem} beside={beside} />
      <View style={styles.inputs}>
        <SetBadge kind="planned" label={badge} />
        <SetFields {...fields.fields} />
        <Button
          label="Log"
          accessibilityLabel={planned.isWarmUp ? 'Log warm-up' : `Log set ${badge}`}
          disabled={!fields.values}
          onPress={confirm}
          style={styles.log}
        />
      </View>
      <Button
        variant="text"
        size="small"
        label="Skip set"
        accessibilityLabel={planned.isWarmUp ? 'Skip warm-up' : `Skip set ${badge}`}
        onPress={skip}
        style={styles.reveal}
      />
    </View>
  );
}

type SetHeadingProps = {
  heading: string;
  muted?: boolean;
  // Why the row under it can't be logged yet, said in the heading's place
  // while it holds, so nothing under the row moves as the lifter types.
  problem?: string;
  // At the line's end: a HeadingButton.
  beside?: ReactNode;
};

// What a row for a Set is, e.g. "Set 2 of 3", over its boxes. A problem is
// laid over the heading, which keeps its place unseen, so the line is as tall
// with either, at any font size.
function SetHeading({ heading, muted = false, problem, beside }: SetHeadingProps) {
  return (
    <View style={styles.headingLine}>
      <SetHeadingText heading={heading} muted={muted} problem={problem} />
      {beside}
    </View>
  );
}

function SetHeadingText({ heading, muted, problem }: Omit<SetHeadingProps, 'beside'>) {
  return (
    <View style={styles.setText}>
      <AppText
        variant="titleSmall"
        tone={muted ? 'muted' : 'default'}
        numberOfLines={1}
        importantForAccessibility={problem ? 'no' : 'auto'}
        accessibilityElementsHidden={problem !== undefined}
        style={problem !== undefined && styles.unseen}
      >
        {heading}
      </AppText>
      {problem !== undefined && (
        <View style={[StyleSheet.absoluteFill, styles.overHeading]}>
          <ProblemLine problem={problem} oneLine />
        </View>
      )}
    </View>
  );
}

type HeadingButtonProps = {
  icon: IconName;
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
};

// A small text button at the end of a Set's heading line, drawn into the
// line's own height so the line is as tall with it as without.
function HeadingButton(props: HeadingButtonProps) {
  return (
    <View style={styles.headingButton}>
      <Button variant="text" size="small" {...props} />
    </View>
  );
}

type NewDropProps = {
  entryId: string;
  // The drop: its heading, badge, and the weight it starts at (see NextSet).
  nextSet: NextSet;
  trackingType: TrackingType;
  // Its unit when the Set it drops from has no weight to start from.
  displayUnit: WeightUnit;
  // Beside its heading: the way back from it.
  beside: ReactNode;
};

// The Next set once Drop set is pressed: a drop of the Set logged last,
// started 20% lighter in that Set's unit, the reps left to type. Logged, it's
// a drop, as the Workout has one under way; Drop set is offered again after
// it, for a drop of the drop.
function NewDrop({ entryId, nextSet, trackingType, displayUnit, beside }: NewDropProps) {
  const { startsFrom } = nextSet;
  const fields = useSetFields(trackingType, startsFrom?.weightUnit ?? displayUnit);
  const { onChangeWeight } = fields.fields;
  useEffect(() => {
    if (startsFrom) onChangeWeight(weightBoxOf(startsFrom.weight));
  }, []);
  const acting = useRef(false);

  async function log() {
    const { values } = fields;
    if (!values || acting.current) return;
    acting.current = true;
    const logged = await runOrAlert("Couldn't log the drop", () =>
      tracker.logSet(entryId, { ...values, isWarmUp: false }, fields.fields.unit),
    );
    if (!logged) acting.current = false;
  }

  return (
    <View style={styles.next}>
      <SetHeading heading={nextSet.heading} problem={fields.problem} beside={beside} />
      <View style={styles.inputs}>
        <SetBadge kind="new" label={nextSet.badge} />
        <SetFields {...fields.fields} />
        <Button
          label="Log"
          accessibilityLabel="Log drop"
          disabled={!fields.values}
          onPress={log}
          style={styles.log}
        />
      </View>
    </View>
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

// The Exercise's note, under its name while it's being logged: two lines at
// most, ending in "…" when there's more, which a tap shows and another hides.
// It starts with two lines for each Exercise that comes up (see
// entryCardKey). Whether there's more is measured from an unseen copy laid
// out in full, against the two lines shown: a note that fits takes no tap.
function NoteLine({ note }: { note: string }) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [fullHeight, setFullHeight] = useState(0);
  // Measured only while two lines show, so it's still known once opened.
  const [twoLinesHeight, setTwoLinesHeight] = useState(0);
  const runsOver = fullHeight > twoLinesHeight + 1;

  const line = (
    <>
      <View style={styles.lineIcon}>
        <Icon name="sticky_note_2" size={18} color={colors.onSurfaceVariant} />
      </View>
      <View style={styles.setText}>
        <AppText
          variant="bodyMedium"
          tone="muted"
          numberOfLines={open ? undefined : 2}
          onLayout={event => {
            if (!open) setTwoLinesHeight(event.nativeEvent.layout.height);
          }}
        >
          {note}
        </AppText>
        <AppText
          variant="bodyMedium"
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          onLayout={event => setFullHeight(event.nativeEvent.layout.height)}
          style={styles.unseenCopy}
        >
          {note}
        </AppText>
      </View>
    </>
  );

  // A note that fits is read as text, not as a button that does nothing.
  if (!runsOver) {
    return (
      <View accessible accessibilityLabel={`Note: ${note}`} style={styles.note}>
        {line}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Note: ${note}`}
      accessibilityState={{ expanded: open }}
      accessibilityHint={open ? 'Shows two lines of it' : 'Shows all of it'}
      onPress={() => setOpen(!open)}
      android_ripple={ripple(colors.onSurface)}
      style={styles.note}
    >
      {line}
    </Pressable>
  );
}

// Working Sets from the Exercise's finished Workout before this one, to beat:
// `sets`, chosen from them by the card. Nothing when it wasn't done before.
// With none chosen, e.g. for a warm-up, just when that was: the line stays,
// so the Set under it doesn't move as the lifter goes from Set to Set. For the
// same reason it's kept to one line while Sets are being logged, its text
// shrinking a little to fit.
type LastTimeLineProps = { entry: EntryToLog; sets: LastTime['sets']; oneLine: boolean };

function LastTimeLine({ entry, sets, oneLine }: LastTimeLineProps) {
  const { colors } = useAppTheme();
  const { lastTime, exercise } = entry;
  if (!lastTime) return null;

  // Each Set stays in one piece where the line wraps.
  const describe = (set: LastTime['sets'][number]) => unbroken(describeSet(exercise.trackingType, set));
  const when = `Last time, ${formatLocalDate(lastTime.localDate)}`;
  return (
    <View style={styles.lastTime}>
      <View style={styles.lineIcon}>
        <Icon name="history" size={18} color={colors.onSurfaceVariant} />
      </View>
      <AppText
        variant="bodyMedium"
        tone="muted"
        numberOfLines={oneLine ? 1 : undefined}
        adjustsFontSizeToFit={oneLine}
        minimumFontScale={0.8}
        style={styles.setText}
      >
        {sets.length === 0 ? when : `${when}: ${sets.map(describe).join(', ')}`}
      </AppText>
    </View>
  );
}

// Shown when every working Set of the Exercise's last session reached the top
// of its rep range. Tapping it opens the Exercise, where that range is kept
// and the rule is spelled out, so the hint explains itself.
function ReadyToGoHeavierLine({ entry, onPress }: { entry: EntryToLog; onPress: () => void }) {
  if (!entry.readyToGoHeavier) return null;

  return (
    <AssistChip
      label="Ready to go heavier"
      icon="trending_up"
      done
      accessibilityHint="Opens this exercise's rep range, which the hint goes by"
      onPress={onPress}
      style={styles.ready}
    />
  );
}

// A tappable line with no shape of its own gets one for its ripple, reaching
// a little past its text on either side, so the ripple doesn't run right up to
// it, while the text stays where it was.
const rippleRoom = {
  borderRadius: radius.sm,
  overflow: 'hidden',
  paddingHorizontal: space.sm,
  marginHorizontal: -space.sm,
} as const;

const styles = StyleSheet.create({
  card: {
    gap: space.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  // Its own width, up to what the ⋯ button leaves, so its ripple fits it.
  name: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    flexShrink: 1,
    marginRight: 'auto',
    minHeight: minTouch,
    marginVertical: -space.sm,
    ...rippleRoom,
  },
  nameText: {
    flexShrink: 1,
  },
  setCount: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.sm,
    minHeight: minTouch,
    marginVertical: -space.sm,
    ...rippleRoom,
  },
  // Its icon lines up with the card's edge; the touch area runs past it.
  more: {
    marginRight: -space.md,
    marginVertical: -space.sm,
  },
  lastTime: {
    flexDirection: 'row',
    gap: space.sm,
  },
  // Laid out as Last time is. A note running past two lines is at least two
  // lines high, which the padding makes a touch 48 high, without moving it.
  note: {
    flexDirection: 'row',
    gap: space.sm,
    paddingVertical: space.xs,
    marginVertical: -space.xs,
    ...rippleRoom,
  },
  // The note in full, laid out at the width of the one shown, to measure.
  unseenCopy: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    opacity: 0,
    pointerEvents: 'none',
  },
  // Level with the first line of the text beside it: an 18 icon in its line.
  lineIcon: {
    paddingTop: (type.bodyMedium.lineHeight - 18) / 2,
  },
  ready: {
    alignSelf: 'flex-start',
  },
  sets: {
    gap: space.sm,
  },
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
  headingLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  // A small button's height taken out of the line it sits in; its touch area
  // reaches past it, and the text button's own padding lines its label up
  // with the card's edge.
  headingButton: {
    marginVertical: -(buttonHeight.small - type.titleSmall.lineHeight) / 2,
    marginRight: -space.md,
  },
  setText: {
    flex: 1,
  },
  badge: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    borderWidth: 1,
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
  next: {
    gap: space.sm,
  },
  unseen: {
    opacity: 0,
  },
  overHeading: {
    justifyContent: 'center',
  },
  another: {
    gap: space.sm,
  },
  anotherApart: {
    paddingTop: space.md,
    borderTopWidth: 1,
  },
  options: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
