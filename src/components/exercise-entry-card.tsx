import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { alertPrompter } from '@/alert-prompter';
import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { AssistChip, Chip } from '@/components/chip';
import { Icon } from '@/components/icon';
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
import { actionsFor, removeExercise, type ExerciseAction } from '@/exercise-actions';
import { newSetBadge, nextSetOf } from '@/next-set';
import { runOrAlert } from '@/run-or-alert';
import { unbroken } from '@/text';
import { minTouch, radius, ripple, space, type, useAppTheme } from '@/theme';
import { loggedSetCount, setCount, setLabels, unloggedLine } from '@/workout-labels';

// What a card offers goes by where its Exercise stands, and by whether it's in
// the Workout overview:
// - The current Exercise, outside the overview, is being logged, one Set at a
//   time: it shows only its Next set (see next-set.ts), the first planned one
//   or with none planned a new one, and of last time only the Set that one
//   matches. Its logged Sets wait behind their count.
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

// One Exercise in a Workout: its Sets, each open to correction, its next Set
// while it's being logged, and a row to log another one.
export function ExerciseEntryCard({ entry, displayUnit, inOverview = false }: Props) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { trackingType } = entry.exercise;
  // See Props for what this goes by.
  const logging = !inOverview && entry.state === 'current';
  const [editingSetId, setEditingSetId] = useState<string>();
  const [menuOpen, setMenuOpen] = useState(false);
  // In the overview, and while the Exercise is being logged, its Sets show
  // once the lifter opens them. Each Exercise that comes up starts afresh
  // (see entryCardKey), so they're folded then.
  const folded = inOverview || logging;
  const [showingSets, setShowingSets] = useState(false);
  const setsShown = entry.sets.length > 0 && (!folded || showingSets);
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
  // Being logged, the one Set to log, its heading, badge and Last time.
  const nextSet = logging ? nextSetOf(entry, next) : undefined;
  // With nothing planned, the row for a new Set is the Next set: once every
  // planned Set is done, it's there for a Set more, under a line saying so.
  // While Sets are planned there's none: they're logged one at a time. The
  // overview logs nothing.
  const newNext = nextSet && !nextSet.planned ? nextSet : undefined;
  const showsNewRow = newNext !== undefined || (!logging && !inOverview);
  const addRowFolded = !logging && !addingAnother;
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
  const labels = setLabels(entry.sets);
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

  // navigate, not push, so a double tap opens the chooser once.
  const swap = () =>
    router.navigate({ pathname: '/workout/choose-exercise', params: { swapEntryId: entry.id } });

  // The Exercise's own screens, a tap from its card: where its rest length and
  // rep range are kept, and how it has progressed. Back returns here.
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

  // The ⋯ sheet. Which actions it offers, and removing the Exercise, are
  // decided in exercise-actions.ts; how each looks and where it goes is here.
  const sheet: Record<ExerciseAction, Omit<SheetAction, 'label'>> = {
    'Swap exercise': { icon: 'swap_horiz', onPress: swap },
    'Add note': { icon: 'edit_note', onPress: openNote },
    'Edit note': { icon: 'edit_note', onPress: openNote },
    'Rest and rep range': { icon: 'timer', onPress: openSettings },
    Progress: { icon: 'monitoring', onPress: openProgress },
    'Remove exercise': {
      icon: 'delete',
      destructive: true,
      onPress: () => void removeExercise(tracker, alertPrompter, entry),
    },
  };
  const actions: SheetAction[] = actionsFor(entry, { inOverview }).map(label => ({
    label,
    ...sheet[label],
  }));

  return (
    <Card prominent={logging} style={styles.card}>
      <View style={styles.header}>
        <AppText variant="titleLarge" style={styles.name}>
          {entry.exercise.name}
        </AppText>
        <IconButton
          icon="more_vert"
          label={`More for ${entry.exercise.name}`}
          tone="muted"
          onPress={() => setMenuOpen(true)}
          style={styles.more}
        />
      </View>
      {logging && entry.exercise.note !== null && <NoteLine note={entry.exercise.note} />}
      {!inOverview && <LastTimeLine entry={entry} sets={lastTimeShown} oneLine={logging} />}
      {!inOverview && <ReadyToGoHeavierLine entry={entry} onPress={openSettings} />}
      {!logging && entry.sets.length === 0 && (
        <AppText variant="bodyMedium" tone="muted">
          {unloggedLine(entry)}
        </AppText>
      )}
      {folded && entry.sets.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: showingSets }}
          accessibilityHint={showingSets ? 'Hides its sets' : 'Shows its sets, to correct them'}
          onPress={() => setShowingSets(!showingSets)}
          android_ripple={ripple(colors.onSurface)}
          style={styles.setCount}
        >
          <AppText variant="labelLarge" tone="muted">
            {inOverview ? setCount(entry.sets.length) : loggedSetCount(entry.sets.length)}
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
      {logging && entry.sets.length === 0 && (
        <View style={styles.setCount}>
          <AppText variant="labelLarge" tone="muted">
            {loggedSetCount(0)}
          </AppText>
        </View>
      )}
      {setsShown && (
        <View style={styles.sets}>
          {entry.sets.map((set, index) =>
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
        </View>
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
        />
      )}
      {nextSet?.planDone && <PlanDoneLine />}
      {!showsNewRow ? null : addRowFolded ? (
        <Button
          variant="text"
          size="small"
          icon="add"
          label="Add a set or warm-up"
          onPress={() => setAddingAnother(true)}
          style={styles.reveal}
        />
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
      style={styles.setRow}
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
};

// The current Exercise's next Set while Sets are planned: the first planned
// one, pre-filled from the Set it repeats, in that Set's unit. Logging it
// confirms it, with any numbers changed on the day; skipping it drops it.
// Either way the next planned Set takes its place, or with none left, the row
// for a Set more.
function NextPlannedSet({ planned, heading, badge, trackingType }: NextPlannedSetProps) {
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
      <SetHeading heading={heading} problem={fields.problem} />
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
};

// What a row for a Set is, e.g. "Set 2 of 3", over its boxes. A problem is
// laid over the heading, which keeps its place unseen, so the line is as tall
// with either, at any font size.
function SetHeading({ heading, muted = false, problem }: SetHeadingProps) {
  return (
    <View>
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
    <View style={[styles.editor, { backgroundColor: colors.surfaceContainerHigh }]}>
      <View style={styles.inputs}>
        <SetFields {...edit.fields} />
      </View>
      <View style={styles.warmUp}>
        <AppText style={styles.setText}>Warm-up</AppText>
        <Toggle
          accessibilityLabel="Warm-up"
          value={edit.isWarmUp}
          onValueChange={edit.setIsWarmUp}
        />
      </View>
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

// Above the row for a Set more, once the current Exercise's plan is done (see
// NextSet.planDone): what's left is a Set more, or Done.
function PlanDoneLine() {
  const { colors } = useAppTheme();

  return (
    <View style={styles.planDone}>
      <Icon name="check_circle" filled size={18} color={colors.tertiary} />
      <AppText variant="labelLarge" tone="done">
        All planned sets done
      </AppText>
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
  name: {
    flex: 1,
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
  planDone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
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
