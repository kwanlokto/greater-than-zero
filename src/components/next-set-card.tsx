import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { Chip } from '@/components/chip';
import { ExerciseHeading, ReadyToGoHeavierChip } from '@/components/exercise-heading';
import { HistoryLine } from '@/components/history-line';
import { PageCard, PageToDo } from '@/components/page-card';
import { useSetFields } from '@/components/set-fields';
import {
  HeadingButton,
  RepeatLastSet,
  SetHeading,
  SetToLogRow,
} from '@/components/set-to-log';
import type { EntryToLog, PlannedSet, WeightUnit } from '@/core/tracker';
import { tracker } from '@/database';
import type { CardPlace } from '@/exercise-actions';
import { weightBoxOf } from '@/form-values';
import { nextSetOf, type NextSet } from '@/next-set';
import { runOrAlert } from '@/run-or-alert';
import { space } from '@/theme';
import { lastTimeLine, noLastTimeLine } from '@/workout-labels';

type Props = {
  entry: EntryToLog;
  workoutId: string;
  displayUnit: WeightUnit;
  // Where its page is, for what its ⋯ sheet offers (see actionsFor).
  place: CardPlace;
  drop: DropSet;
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

// The Exercise being logged, on the Workout screen (S09), one Set at a time:
// only its Next set (see next-set.ts), the first planned one, a drop, or with
// none planned a new one, and of last time only the Set that one matches.
// Whichever it is, it's laid out the same (see PageCard), and so are the
// Exercises on the pages beside it.
export function NextSetCard({ entry, workoutId, displayUnit, place, drop }: Props) {
  const { trackingType } = entry.exercise;
  // The unit of the new Set's weight: the display unit, until the plan is
  // done and its box starts at the last working Set's weight, which keeps that
  // Set's unit from then on.
  const [startedIn, setStartedIn] = useState<WeightUnit>();
  // What's typed for a new Set, kept while a drop has its place. After
  // logging, the weight and the warm-up mark stay; reps clear, so a stray tap
  // can't log a duplicate Set. "Repeat last set" is for repeating one.
  const fields = useSetFields(trackingType, startedIn ?? displayUnit);
  // The one Set to log: a drop, once Drop set is pressed.
  const nextSet = nextSetOf(entry, { isWarmUp: fields.isWarmUp });
  // Once the plan is done, the row for a Set more starts at the last working
  // Set's weight, in its unit (see NextSet.startsFrom).
  const startsFrom = nextSet?.startsFrom;
  const { onChangeWeight } = fields.fields;
  useEffect(() => {
    if (!startsFrom) return;
    onChangeWeight(weightBoxOf(startsFrom.weight));
    setStartedIn(startsFrom.weightUnit);
    // Only as the plan comes to be done: from then on the box keeps what's
    // typed in it, in that unit.
  }, [nextSet?.planDone]);

  async function logSet() {
    const { values } = fields;
    if (!values) return;
    // In the unit its box showed.
    const logged = await runOrAlert("Couldn't log the Set", () =>
      tracker.logSet(entry.id, values, fields.fields.unit),
    );
    if (logged) fields.clearReps();
  }

  // Never so here: every Exercise on the Workout screen is drawn as the
  // current one (see workoutPages).
  if (!nextSet) return null;

  const { planned } = nextSet;
  // A drop set under way, or a drop the plan brought, which Cancel drop drops
  // as it ends one under way.
  const isDrop = entry.dropUnderWay || planned?.isDrop === true;
  // Beside the Next set's heading: Drop set, or, while a drop is the Next
  // set, the way back from it.
  const beside = isDrop ? (
    <HeadingButton icon="close" label="Cancel drop" onPress={drop.onCancel} />
  ) : drop.offeredFor ? (
    <HeadingButton
      icon="trending_down"
      label="Drop set"
      accessibilityLabel={`Drop set of ${drop.offeredFor.exercise.name}`}
      onPress={drop.onStart}
    />
  ) : undefined;
  // About the working Sets to come, so not for a drop. With none planned it's
  // in Repeat last set's place until the first of them is logged, a warm-up
  // before it or not, as the row has no room for both.
  const heavier = entry.readyToGoHeavier && !isDrop && (
    <ReadyToGoHeavierChip exerciseId={entry.exercise.id} tight={!planned} />
  );
  const workingSetLogged = entry.sets.some(set => !set.isWarmUp);

  return (
    <PageCard
      header={<ExerciseHeading entry={entry} workoutId={workoutId} place={place} oneLine />}
      line={
        <HistoryLine
          text={lastTimeLine(entry, nextSet.lastTime ? [nextSet.lastTime] : []) ?? noLastTimeLine}
          oneLine
        />
      }
    >
      {planned ? (
        <PlannedSetToDo
          // Made afresh for each planned Set, so its boxes hold its own
          // numbers and a second tap can't log the one after it.
          key={planned.id}
          planned={planned}
          nextSet={nextSet}
          entry={entry}
          beside={beside}
          row={heavier}
        />
      ) : entry.dropUnderWay ? (
        <NewDropToDo
          // Made afresh for each drop, starting from the Set before it.
          key={entry.sets.length}
          nextSet={nextSet}
          entry={entry}
          displayUnit={displayUnit}
          beside={beside}
        />
      ) : (
        <PageToDo
          heading={
            <SetHeading
              heading={nextSet.heading}
              look={nextSet.saysPlanDone ? 'done' : 'plain'}
              problem={fields.problem}
              beside={beside}
            />
          }
          main={
            <SetToLogRow
              kind="new"
              badge={nextSet.badge}
              fields={fields.fields}
              logLabel={fields.isWarmUp ? 'Log warm-up' : 'Log set'}
              disabled={!fields.values}
              onLog={logSet}
            />
          }
          row={
            <>
              <Chip
                label="Warm-up"
                selected={fields.isWarmUp}
                onPress={() => fields.setIsWarmUp(!fields.isWarmUp)}
              />
              {heavier && !workingSetLogged
                ? heavier
                : entry.sets.length > 0 && (
                    <RepeatLastSet entryId={entry.id} style={styles.repeat} />
                  )}
            </>
          }
        />
      )}
    </PageCard>
  );
}

type ToDoProps = {
  entry: EntryToLog;
  // Its heading, e.g. "Set 2 of 4", its row's mark, and for a drop the weight
  // it starts at (see NextSet).
  nextSet: NextSet;
  // Beside its heading: Drop set, when it's offered, or Cancel drop.
  beside: ReactNode;
};

// The Next set while Sets are planned: the first planned one, pre-filled from
// the Set it repeats, in that Set's unit. Logging it confirms it, with any
// numbers changed on the day, and the next planned Set takes its place, or
// with none left, the row for a Set more. There's no skipping one: Done ends
// the Exercise with the rest unlogged (#92).
function PlannedSetToDo({
  planned,
  nextSet,
  entry,
  beside,
  row,
}: ToDoProps & { planned: PlannedSet; row: ReactNode }) {
  const fields = useSetFields(entry.exercise.trackingType, planned.weightUnit, planned);
  // One tap does it: once logged, the row gives way to the next.
  const logging = useRef(false);

  async function confirm() {
    const { values } = fields;
    if (!values || logging.current) return;
    logging.current = true;
    const logged = await runOrAlert("Couldn't log the Set", () =>
      tracker.confirmPlannedSet(planned.id, values),
    );
    if (!logged) logging.current = false;
  }

  return (
    <PageToDo
      heading={
        <SetHeading heading={nextSet.heading} problem={fields.problem} beside={beside} />
      }
      main={
        <SetToLogRow
          kind="planned"
          badge={nextSet.badge}
          fields={fields.fields}
          logLabel={planned.isWarmUp ? 'Log warm-up' : `Log set ${nextSet.badge}`}
          disabled={!fields.values}
          onLog={() => void confirm()}
        />
      }
      row={row}
    />
  );
}

// The Next set once Drop set is pressed: a drop of the Set logged last,
// started 20% lighter in that Set's unit, the reps left to type. Logged, it's
// a drop, as the Workout has one under way; Drop set is offered again after
// it, for a drop of the drop.
function NewDropToDo({
  entry,
  nextSet,
  // Its unit when the Set it drops from has no weight to start from.
  displayUnit,
  beside,
}: ToDoProps & { displayUnit: WeightUnit }) {
  const { startsFrom } = nextSet;
  const fields = useSetFields(entry.exercise.trackingType, startsFrom?.weightUnit ?? displayUnit);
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
      tracker.logSet(entry.id, { ...values, isWarmUp: false }, fields.fields.unit),
    );
    if (!logged) acting.current = false;
  }

  return (
    <PageToDo
      heading={
        <SetHeading heading={nextSet.heading} problem={fields.problem} beside={beside} />
      }
      main={
        <SetToLogRow
          kind="new"
          badge={nextSet.badge}
          fields={fields.fields}
          logLabel="Log drop"
          disabled={!fields.values}
          onLog={log}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  // At the row's end, its label in line with Drop set's above it.
  repeat: {
    marginLeft: 'auto',
    marginRight: -space.lg,
  },
});
