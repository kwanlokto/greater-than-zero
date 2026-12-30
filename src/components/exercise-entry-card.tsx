import { useRouter } from 'expo-router';
import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { alertPrompter } from '@/alert-prompter';
import { ActionSheet, type SheetAction } from '@/components/action-sheet';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { AssistChip, Chip, chosenGrowth } from '@/components/chip';
import { DoneLine } from '@/components/done-line';
import { FirstLineIcon } from '@/components/first-line-icon';
import { Icon, type IconName } from '@/components/icon';
import { IconButton } from '@/components/icon-button';
import { useCloseKeypad } from '@/components/keypad';
import { ProblemLine } from '@/components/problem-line';
import { ScrollingText } from '@/components/scrolling-text';
import { SetFields, SetToLog, setPresentationFor, useSetFields } from '@/components/set-fields';
import { Toggle } from '@/components/toggle';
import {
  canAddWarmUp,
  describeSet,
  isDone,
  problemWithWarmUpMark,
  type EntryToLog,
  type LastTime,
  type TrackingType,
  type WeightUnit,
  type WorkoutSet,
} from '@/core/tracker';
import { tracker } from '@/database';
import { formatLocalDate } from '@/dates';
import { canBeSecondTap } from '@/double-tap';
import {
  actionsFor,
  removeExercise,
  takeOutOfSuperset,
  type CardPlace,
  type ExerciseAction,
} from '@/exercise-actions';
import {
  headingActionOf,
  justLogged,
  nextSetOf,
  type HeadingAction,
  type NextSet,
  type SetStart,
} from '@/next-set';
import { runOrAlert } from '@/run-or-alert';
import { unbroken } from '@/text';
import {
  buttonHeight,
  maxFontScale,
  minTouch,
  radius,
  ripple,
  rippleRoom,
  space,
  type,
  useAppTheme,
} from '@/theme';
import { loggedSetCount, setLabels, unloggedLine } from '@/workout-labels';

// What a card offers goes by where its Exercise stands:
// - The current Exercise is being logged, one Set at a time: it shows only its
//   Next set (see next-set.ts), the first planned one or with none planned a
//   new one, and of last time only the Set that one matches, a tap on which
//   fills its boxes in. Its logged Sets wait behind their count, which opens to
//   them for correcting.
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
  // On the Workout screen, the Exercise Drop set is offered for (see
  // dropSetOffer): this one, or in a Superset another of its Exercises.
  dropSetFor?: EntryToLog;
  // On the Workout screen, when the button beside a next Set's heading was last
  // pressed, on any of the page's cards: in a Superset, Drop set and Cancel
  // drop can each bring up another's (see isSecondTap).
  besidePressed?: RefObject<Date | undefined>;
  // On Past Workout (S11), where it's opened from its recorded lines to be
  // corrected: Done, at its end, closes it again.
  onDone?: () => void;
  style?: StyleProp<ViewStyle>;
};

// One Exercise in a Workout: its Sets, each open to correction, its next Set
// while it's being logged, and a row to log another one.
export function ExerciseEntryCard({
  entry,
  workoutId,
  displayUnit,
  place,
  superset,
  dropSetFor,
  besidePressed,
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
  // In a finished Workout the row for another Set waits behind a button, so a
  // stray tap can't add a Set to History.
  const [addingAnother, setAddingAnother] = useState(false);
  // The row for a new Set. After logging, the weight stays; reps clear, so a
  // stray tap can't log a duplicate Set. "Repeat last set" is for repeating one.
  const next = useSetFields(trackingType, displayUnit);
  // On Past Workout, whether the new Set can be marked as the Exercise's
  // warm-up. Once it has one, a row filled in as one is blanked with its mark,
  // so its numbers can't be logged as a working Set's.
  const offersWarmUp = !logging && canAddWarmUp(entry);
  useEffect(() => {
    if (!offersWarmUp && next.isWarmUp) next.clear();
  }, [offersWarmUp]);
  // Being logged, the one Set to log, its heading and Last time.
  const nextSet = logging ? nextSetOf(entry) : undefined;
  // The button beside its heading: Warm-up, Drop set, or the way back from one
  // of them. Which it is comes from headingActionOf; how each looks and what it
  // does is here. In a Superset, Drop set may be of another of its Exercises.
  const dropFrom = dropSetFor ?? entry;
  const headingButtons: Record<HeadingAction, Omit<HeadingButtonProps, 'label'>> = {
    'Warm-up': {
      icon: 'mode_heat',
      accessibilityHint: 'Adds a warm-up before this set',
      onPress: () =>
        runOrAlert("Couldn't start the warm-up", () => tracker.startWarmUp(entry.id)),
    },
    'Cancel warm-up': {
      icon: 'close',
      short: 'Cancel',
      onPress: () =>
        runOrAlert("Couldn't cancel the warm-up", () => tracker.cancelWarmUp(entry.id)),
    },
    'Drop set': {
      icon: 'trending_down',
      accessibilityLabel: `Drop set of ${dropFrom.exercise.name}`,
      onPress: () =>
        runOrAlert("Couldn't start the drop set", () => tracker.startDropSet(dropFrom.id)),
    },
    'Cancel drop': {
      icon: 'close',
      short: 'Cancel',
      onPress: () =>
        runOrAlert("Couldn't cancel the drop set", () => tracker.cancelDropSet(entry.id)),
    },
  };
  const action = nextSet && headingActionOf(entry, nextSet, dropSetFor !== undefined);
  const beside = action && (
    <HeadingButton
      label={action}
      {...headingButtons[action]}
      onPress={() => {
        if (isSecondTap()) return;
        if (besidePressed) besidePressed.current = new Date();
        headingButtons[action].onPress();
      }}
    />
  );
  // A planned Set, or a warm-up or a drop the lifter has started, has a row of
  // its own, made afresh for each, so its boxes hold its own numbers. This
  // fills in the one on screen.
  const ownRowBoxes = useRef<BoxesToFill>(null);
  const rowOf = (each: NextSet) => (
    <NextSetRow
      key={each.planned?.id ?? each.kind}
      ref={each === nextSet ? ownRowBoxes : undefined}
      entry={entry}
      nextSet={each}
      displayUnit={displayUnit}
      isSecondTap={isSecondTap}
      beside={beside}
      waiting={each !== nextSet}
    />
  );
  const started = nextSet !== undefined && !nextSet.planned && nextSet.kind !== 'working';
  const ownRow = nextSet && (nextSet.planned || started) ? rowOf(nextSet) : undefined;
  // The planned Set a started one goes ahead of: next once that's dealt with.
  const heldBack = started
    ? nextSetOf({ ...entry, warmUpUnderWay: false, dropUnderWay: false })
    : undefined;
  // With nothing planned, the row for a new Set is the Next set: once every
  // planned Set is done, it's there for a Set more, under a line saying so. A
  // warm-up or a drop takes its place there, so what's under it stays where it
  // is. While Sets are planned there's none: they're logged one at a time.
  const showsNewRow = !logging || entry.plannedSets.length === 0;
  const addRowFolded = !logging && !addingAnother;
  // At its end on Past Workout, beside Add a set, closing it.
  const doneButton = onDone && (
    <Button variant="text" size="small" label="Done" onPress={onDone} style={styles.done} />
  );
  // Once the plan is done, the row for a Set more starts at the last working
  // Set's weight, in its unit (see NextSet.setMoreFrom).
  const setMoreFrom = nextSet?.setMoreFrom;
  useEffect(() => {
    if (setMoreFrom) next.fill(setMoreFrom);
    // Only as the plan comes to be done: from then on the box keeps what's
    // typed in it, in that unit.
  }, [nextSet?.planDone]);
  const { hint } = setPresentationFor[trackingType];
  // Not until there's a working Set to repeat, as an Exercise has one warm-up,
  // nor while a warm-up or a drop is under way, as that's the Set to log.
  const canRepeat = isDone(entry) && !ownRow;
  // Last time's Sets, to beat: being logged, only the one the Next set
  // matches, and none when nothing matches it.
  const lastTimeShown = logging
    ? nextSet?.lastTime
      ? [nextSet.lastTime]
      : []
    : (entry.lastTime?.sets ?? []);
  // A tap on that one does its numbers again: in the Next set's boxes, for the
  // lifter to change or log. It closes the keypad, which a touch off the boxes
  // does by itself but a screen reader's press doesn't: left open, its next key
  // would type at the end of the number filled in.
  const closeKeypad = useCloseKeypad();
  const fromLastTime = nextSet?.fromLastTime;
  const fillFromLastTime =
    fromLastTime &&
    (() => {
      if (isSecondTap()) return;
      closeKeypad();
      (ownRow ? ownRowBoxes.current : next)?.fill(fromLastTime);
    });

  // Whether a tap now can be the second of a double tap that has changed what's
  // under it: on Log, which brings up the Set after it, in a Superset another
  // Exercise's, whose Last time may be there instead, or on the button beside
  // the heading, which brings up another in its place.
  function isSecondTap() {
    const now = new Date();
    const setLogged = logged.some(each => justLogged(each, now));
    return setLogged || canBeSecondTap(besidePressed?.current, now);
  }

  async function logSet() {
    const { values } = next;
    if (!values || isSecondTap()) return;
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
      <LastTimeLine
        entry={entry}
        sets={lastTimeShown}
        logging={logging}
        onPress={fillFromLastTime}
      />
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
      {!showsNewRow && (
        <>
          {heldBack && rowOf(heldBack)}
          {ownRow}
        </>
      )}
      {/* Above the row for a Set more: what's left is a Set more, or Done. */}
      {nextSet?.planDone && <DoneLine label="All planned sets done" />}
      {!showsNewRow ? null : addRowFolded ? (
        <View style={styles.lastRow}>
          <Button
            variant="text"
            size="small"
            icon="add"
            label={offersWarmUp ? 'Add a set or warm-up' : 'Add a set'}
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
            !logging && [styles.anotherApart, { borderTopColor: colors.outlineVariant }],
          ]}
        >
          {ownRow ?? (
            <>
              <SetHeading
                heading={nextSet?.heading ?? 'Add a set'}
                muted={!logging}
                problem={next.problem}
                beside={beside}
              />
              <SetToLog
                fields={next.fields}
                logName={next.isWarmUp ? 'Log warm-up' : 'Log set'}
                disabled={!next.values}
                onLog={logSet}
              />
            </>
          )}
          <View style={styles.options}>
            {/* Greyed, not gone, once the Exercise has its warm-up, so the row
                stays as tall where the two take a line each. Being logged,
                Warm-up is beside the heading instead. */}
            {!logging && (
              <View style={!next.isWarmUp && styles.tickRoom}>
                <Chip
                  label="Warm-up"
                  selected={next.isWarmUp}
                  disabled={!offersWarmUp}
                  onPress={() => next.setIsWarmUp(!next.isWarmUp)}
                />
              </View>
            )}
            {/* Greyed, not gone, until there's a Set to repeat, so the first
                working Set moves nothing. */}
            <Button
              variant="text"
              size="small"
              icon="content_copy"
              label="Repeat last set"
              disabled={!canRepeat}
              onPress={async () => {
                await runOrAlert("Couldn't copy the last Set", () =>
                  tracker.logSameAsLastSet(entry.id),
                );
              }}
              style={styles.repeat}
            />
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

// The mark at the start of a logged Set's row, lining the rows up, in the
// colour of what's done: its number among the working Sets, W for a warm-up,
// or D and its number for a drop. The Set being logged has none, as its
// heading says which it is and its boxes need the room.
function SetBadge({ label }: { label: string }) {
  const { colors } = useAppTheme();

  return (
    <View style={[styles.badge, { backgroundColor: colors.tertiaryContainer }]}>
      <AppText variant="labelLarge" style={{ color: colors.onTertiaryContainer }}>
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
        canBeWarmUp={problemWithWarmUpMark(entry, set.id) === undefined}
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
      <SetBadge label={label} />
      <AppText variant="titleMedium" style={styles.setText}>
        {describeSet(trackingType, set)}
      </AppText>
      <Icon name="edit" size={20} color={colors.onSurfaceVariant} />
    </Pressable>
  );
}

// A row's boxes, for what's outside it to fill in.
type BoxesToFill = { fill: (start: SetStart) => void };

type NextSetRowProps = {
  ref?: Ref<BoxesToFill>;
  entry: EntryToLog;
  // Planned, or a warm-up or a drop the lifter has started (see NextSet).
  nextSet: NextSet;
  // Its unit when there's no weight for it to start at.
  displayUnit: WeightUnit;
  // Whether a tap now can be the second of a double tap (see the card's).
  isSecondTap: () => boolean;
  // Beside its heading: a HeadingButton.
  beside: ReactNode;
  // Whether it waits, unseen, for a warm-up or a drop that goes ahead of it.
  waiting: boolean;
};

// The current Exercise's Next set when it's planned, or a warm-up or a drop the
// lifter has started, which goes ahead of any planned. A planned one is
// pre-filled, in its own unit, and logging it confirms it, with any numbers
// changed on the day, or filled in from last time in that Set's unit. A started
// one is a new Set, its boxes starting at numbers worked out for it (see
// NextSet.startsFrom). The planned one it goes ahead of stays drawn meanwhile,
// unseen, so what's typed in its boxes waits for its turn. Once a Set is logged,
// the next planned one takes its place, or with none left, the row for a new
// one. A planned working Set isn't skipped: Done ends the Exercise with the rest
// unlogged (#92).
function NextSetRow(props: NextSetRowProps) {
  const { ref, entry, nextSet, displayUnit, isSecondTap, beside, waiting } = props;
  const { planned, kind, heading } = nextSet;
  const start = planned ?? nextSet.startsFrom;
  const { fields, values, problem, fill } = useSetFields(
    entry.exercise.trackingType,
    start?.weightUnit ?? displayUnit,
    start,
  );
  useImperativeHandle(ref, () => ({ fill }));
  // One tap does it: once logged, the row gives way to the next.
  const logging = useRef(false);

  async function log() {
    if (!values || logging.current || isSecondTap()) return;
    logging.current = true;
    // In the unit its box showed.
    const logged = await runOrAlert(`Couldn't log the ${kind === 'working' ? 'Set' : kind}`, () =>
      planned
        ? tracker.confirmPlannedSet(planned.id, values, fields.unit)
        : tracker.logSet(entry.id, { ...values, isWarmUp: kind === 'warm-up' }, fields.unit),
    );
    if (!logged) logging.current = false;
  }

  return (
    <View style={[styles.next, waiting && styles.waiting]}>
      <SetHeading heading={heading} problem={problem} beside={beside} />
      <SetToLog
        fields={fields}
        // e.g. "Log set 2 of 4", "Log warm-up".
        logName={kind === 'drop' ? 'Log drop' : `Log ${heading.toLowerCase()}`}
        disabled={!values}
        onLog={log}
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
  const { colors } = useAppTheme();

  return (
    <View style={styles.setText}>
      <ScrollingText
        variant="titleSmall"
        tone={muted ? 'muted' : 'default'}
        on={colors.surfaceContainerLow}
        importantForAccessibility={problem ? 'no' : 'auto'}
        accessibilityElementsHidden={problem !== undefined}
        lineStyle={problem !== undefined && styles.unseen}
      >
        {heading}
      </ScrollingText>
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
  // What it says where the whole label would cut the heading short.
  short?: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  onPress: () => void;
};

// A small text button at the end of a Set's heading line, drawn into the
// line's own height so the line is as tall with it as without. Where the phone
// has no room for the longest heading beside the longest label, it says its
// short one, TalkBack still the whole. That goes by the phone's width and font
// size alone, so it never changes from one Set to the next.
function HeadingButton({ label, short = label, ...props }: HeadingButtonProps) {
  const { width, fontScale } = useWindowDimensions();
  const fits = width >= longestLine * Math.min(fontScale, maxFontScale) + aroundLine;

  return (
    <View style={styles.headingButton}>
      <Button
        variant="text"
        size="small"
        accessibilityLabel={label}
        {...props}
        label={fits ? label : short}
      />
    </View>
  );
}

// How much of the line a heading and a label take together at the phone's
// normal font size: "Set 20 · drop 2" and "Cancel drop", about the longest,
// measure 172. The rest is for a problem, which stands in the heading's place
// and is drawn smaller the less room it has.
const longestLine = 205;
// And what stands around them at any font size: the sides of the screen and of
// the card, the gap between the two, and the button's icon, outline and
// padding, as far as the card's edge.
const aroundLine = 4 * space.lg + space.sm + (18 + 2 + space.md + space.sm + space.lg) - space.md;

type SetEditorProps = {
  set: WorkoutSet;
  // Whether it is or can be made the Exercise's warm-up, as the editor opens.
  canBeWarmUp: boolean;
  trackingType: TrackingType;
  onDone: () => void;
};

// Corrects a logged Set in its own unit, including whether it's a warm-up,
// where it can be one; or deletes it, and its drops with it. Nothing changes
// until Save.
function SetEditor({ set, canBeWarmUp, trackingType, onDone }: SetEditorProps) {
  const { colors } = useAppTheme();
  const edit = useSetFields(trackingType, set.weightUnit, set);
  // The switch stays for as long as the editor's open, even once a Set logged
  // meanwhile means this one can't be a warm-up: gone while it's on, it would
  // leave a mark that Save refuses and nothing to turn it off with.
  const [showsWarmUp] = useState(canBeWarmUp);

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
      <SetFields {...edit.fields} />
      {showsWarmUp && (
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
        <IconButton
          icon="delete"
          label="Delete"
          tone="danger"
          tonal
          onPress={remove}
          style={styles.editorDelete}
        />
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
      <FirstLineIcon
        variant="bodyMedium"
        name="sticky_note_2"
        size={18}
        color={colors.onSurfaceVariant}
      />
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
// Being logged, that's the one Set the Next set matches, which a tap does
// again: its numbers go in the boxes under it. With none to match, e.g. for a
// warm-up, just when that was, to read: the line stays, as high, so the Set
// under it doesn't move as the lifter goes from Set to Set. For the same reason
// it's kept to one line there, its text shrinking a little to fit.
type LastTimeLineProps = {
  entry: EntryToLog;
  sets: LastTime['sets'];
  logging: boolean;
  onPress: (() => void) | undefined;
};

function LastTimeLine({ entry, sets, logging, onPress }: LastTimeLineProps) {
  const { colors } = useAppTheme();
  const { lastTime, exercise } = entry;
  if (!lastTime) return null;

  // Each Set stays in one piece where the line wraps.
  const done = sets.map(set => unbroken(describeSet(exercise.trackingType, set))).join(', ');
  const line = (
    <>
      <FirstLineIcon
        variant="bodyMedium"
        name="history"
        size={18}
        color={onPress ? colors.primary : colors.onSurfaceVariant}
      />
      <AppText
        variant="bodyMedium"
        tone="muted"
        numberOfLines={logging ? 1 : undefined}
        adjustsFontSizeToFit={logging}
        minimumFontScale={0.8}
        style={logging ? styles.lastTimeText : styles.setText}
      >
        {`Last time, ${formatLocalDate(lastTime.localDate)}${done && ': '}`}
        {onPress ? (
          <AppText variant="labelLarge" tone="primary">
            {done}
          </AppText>
        ) : (
          done
        )}
      </AppText>
    </>
  );

  if (!logging) return <View style={styles.lastTime}>{line}</View>;
  return (
    <View style={styles.lastTimeRow}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Fills in this set's weight and reps"
          onPress={onPress}
          android_ripple={ripple(colors.primary)}
          style={[styles.lastTime, styles.lastTimeToTap]}
        >
          {line}
        </Pressable>
      ) : (
        <View style={[styles.lastTime, styles.lastTimeToTap]}>{line}</View>
      )}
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
  lastTimeRow: {
    flexDirection: 'row',
  },
  // Its own width, up to the card's, so a tap beside it, such as one to close
  // the keypad, isn't on it; and as high with nothing to tap.
  lastTimeToTap: {
    alignItems: 'center',
    flexShrink: 1,
    minHeight: minTouch,
    marginVertical: -space.sm,
    ...rippleRoom,
  },
  lastTimeText: {
    flexShrink: 1,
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
    alignItems: 'center',
    justifyContent: 'center',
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
  waiting: {
    display: 'none',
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
  // Repeat last set goes under Warm-up where the two don't fit side by side,
  // the same whether or not Warm-up is chosen.
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    rowGap: space.xs,
  },
  tickRoom: {
    marginRight: chosenGrowth,
  },
  // At the row's end on either line, where the text button's own padding lines
  // its label up with the card's edge, as a HeadingButton's does.
  repeat: {
    marginLeft: 'auto',
    marginRight: -space.md,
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
  // Its circle lines up with the boxes above; the touch area runs past it.
  editorDelete: {
    marginLeft: -space.xs,
  },
  // Its label centred in all of its width, which "Cancel" needs on a narrow
  // phone.
  editorAction: {
    flex: 1,
    paddingHorizontal: 0,
  },
});
