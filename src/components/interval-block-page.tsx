import { useRouter } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { ButtonGroup } from '@/components/button-group';
import { Card } from '@/components/card';
import { IntervalBlockResult, LastTimeLine } from '@/components/interval-block-result';
import { ListGroup, ListRow } from '@/components/list-row';
import { Section } from '@/components/section';
import {
  type ClockReading,
  type EntryToLog,
  type IntervalBlock,
} from '@/core/tracker';
import { tracker } from '@/database';
import { formatDuration } from '@/durations';
import {
  blockTitle,
  countdown,
  countLine,
  exerciseLine,
  partLine,
  periodRepsLine,
  phaseLabel,
  settingsLine,
} from '@/interval-block-labels';
import { cueBetween } from '@/interval-cues';
import { useBlockPageShown, useCuePlayer, useScreenAwakeWhile } from '@/phone-block-clock';
import { runOrAlert } from '@/run-or-alert';
import { radius, space, useAppTheme, type Palette } from '@/theme';
import { useNowUntil } from '@/use-now-until';
import { blockPageAt, type DoneButton, type WorkoutPage } from '@/workout-pages';

type Props = {
  page: Extract<WorkoutPage, { kind: 'block' }>;
  workoutId: string;
  // Done, drawn as an Exercise page's is, once the page has one.
  renderDone: (done: DoneButton) => ReactNode;
};

// An Interval block's page on the Workout screen (S09): before Start, its
// settings, its Exercises, Change and Start; while its clock runs, the
// countdown and what's being done, with Pause or Resume, Skip and End block,
// and Round done or the minute's reps; once it's over, what it came to, what's
// left to fill in, and Done. The clock is read a few times a second while it
// runs, the screen kept awake, and each cue played once (see interval-cues).
export function IntervalBlockPage({ page, workoutId, renderDone }: Props) {
  const { block, entries } = page;
  const now = new Date(useNowUntil(block.endsAt));
  const { reading, done } = blockPageAt(page, now);
  const started = block.clock.startedAt !== null;
  const over = reading.phase === 'done';
  useScreenAwakeWhile(started && !reading.paused && !over, `block ${block.id}`);
  usePlayingCues(reading);
  useBlockPageShown();

  return (
    <>
      {!started ? (
        <BeforeStart block={block} entries={entries} workoutId={workoutId} />
      ) : over ? (
        <Card>
          <AppText variant="titleLarge">{blockTitle(block.settings, entries.length)}</AppText>
          <IntervalBlockResult block={block} entries={entries} now={now} />
          <LastTimeLine entries={entries} />
        </Card>
      ) : (
        <Running block={block} entries={entries} reading={reading} />
      )}
      {done && renderDone(done)}
    </>
  );
}

// Plays each cue as it falls due, once (see cueBetween).
function usePlayingCues(reading: ClockReading) {
  const play = useCuePlayer();
  const before = useRef<ClockReading>(undefined);
  useEffect(() => {
    const cue = cueBetween(before.current, reading);
    before.current = reading;
    if (cue) play(cue);
  });
}

type PartProps = { block: IntervalBlock; entries: EntryToLog[] };

// A button's press that runs a command, telling the lifter if it's refused.
function pressing(failure: string, command: () => Promise<unknown>) {
  return async () => {
    await runOrAlert(failure, command);
  };
}

// Before Start: what the block is, Start, and Change and Remove block, which
// lose nothing yet.
function BeforeStart({ block, entries, workoutId }: PartProps & { workoutId: string }) {
  const router = useRouter();
  const blockId = block.id;

  return (
    <>
      <Card>
        <AppText variant="titleLarge">{blockTitle(block.settings, entries.length)}</AppText>
        <AppText variant="bodyMedium" tone="muted">
          {settingsLine(block.settings)}
        </AppText>
        <LastTimeLine entries={entries} />
      </Card>
      <BlockExercises entries={entries} />
      <Button
        size="large"
        icon="play_arrow"
        label="Start"
        accessibilityHint="Counts down 10 seconds, then the block begins"
        onPress={pressing("Couldn't start the block", () => tracker.startIntervalBlock(blockId))}
      />
      <ButtonGroup>
        <Button
          variant="outlined"
          icon="edit"
          label="Change"
          onPress={() =>
            router.navigate({ pathname: '/workout/interval-block', params: { blockId, workoutId } })
          }
        />
        <Button
          variant="text"
          destructive
          label="Remove block"
          onPress={pressing("Couldn't remove the block", () =>
            tracker.removeIntervalBlock(blockId),
          )}
        />
      </ButtonGroup>
    </>
  );
}

// The block's Exercises in order, each with its weight and its target.
function BlockExercises({ entries }: { entries: EntryToLog[] }) {
  return (
    <Section title="Exercises, in turn">
      <ListGroup>
        {entries.map(entry => (
          <ListRow
            key={entry.id}
            title={entry.exercise.name}
            subtitle={partLine(entry.inBlock!.displayWeight, entry.inBlock!.targetReps)}
          />
        ))}
      </ListGroup>
    </Section>
  );
}

// While the clock runs, or is paused: the countdown in the phase's colour,
// what's being done, and the block's buttons.
function Running({ block, entries, reading }: PartProps & { reading: ClockReading }) {
  const { colors } = useAppTheme();
  const { container, content } = phaseColors(colors, reading);
  const names = entries.map(entry => entry.exercise.name);
  const blockId = block.id;
  const { format } = block.settings;
  const doing = exerciseLine(names, reading);
  const count = countLine(block, reading);
  const pause = (
    <Button
      variant="tonal"
      icon="pause"
      label="Pause"
      onPress={pressing("Couldn't pause the block", () => tracker.pauseIntervalBlock(blockId))}
    />
  );
  const resume = (
    <Button
      icon="play_arrow"
      label="Resume"
      onPress={pressing("Couldn't resume the block", () => tracker.resumeIntervalBlock(blockId))}
    />
  );

  return (
    <>
      <View
        accessibilityLiveRegion="polite"
        style={[styles.clock, { backgroundColor: container }]}
      >
        <AppText variant="titleMedium" style={{ color: content }}>
          {reading.paused ? `${phaseLabel(reading.phase)} · PAUSED` : phaseLabel(reading.phase)}
        </AppText>
        <AppText
          variant="displayLarge"
          // Equal-width digits, so the time doesn't shift as it counts down.
          style={[styles.countdown, { color: content }]}
        >
          {countdown(reading)}
        </AppText>
        {/* Each kept to one line, as its length changes with the phase. */}
        {doing && (
          <AppText
            variant="titleLarge"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.centred, { color: content }]}
          >
            {doing}
          </AppText>
        )}
        {count && (
          <AppText
            variant="bodyLarge"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.centred, { color: content }]}
          >
            {count}
          </AppText>
        )}
        <AppText variant="bodyMedium" style={{ color: content }}>
          {`${formatDuration(reading.blockMsLeft / 1000)} left in the block`}
        </AppText>
      </View>
      {format === 'amrap' && (
        <Button
          size="large"
          icon="check"
          label="Round done"
          disabled={reading.paused || reading.phase !== 'work'}
          onPress={pressing("Couldn't count the round", () => tracker.finishAmrapRound(blockId))}
        />
      )}
      {/* From the get-ready on, the first minute's, so Pause and Skip under
          it don't move when the work starts. */}
      {format === 'emom' && reading.count && (
        <PeriodReps
          block={block}
          entries={entries}
          period={reading.count.at - 1}
          disabled={reading.phase !== 'work'}
        />
      )}
      {/* Laid out for Resume as well as Pause, so the buttons stay put as
          one takes the other's place. */}
      <ButtonGroup alternates={reading.paused ? pause : resume}>
        {reading.paused ? resume : pause}
        {format !== 'amrap' && (
          <Button
            variant="tonal"
            icon="skip_next"
            label="Skip"
            accessibilityHint="On to the next interval or rest"
            onPress={pressing("Couldn't skip", () => tracker.skipInterval(blockId))}
          />
        )}
      </ButtonGroup>
      <Button
        variant="text"
        icon="stop"
        label="End block"
        accessibilityHint="Stops the block now, keeping what was done"
        onPress={pressing("Couldn't end the block", () => tracker.endIntervalBlock(blockId))}
      />
      {/* An AMRAP's clock doesn't follow the Exercises: a round is each of
          them once, at its target. */}
      {format === 'amrap' && <BlockExercises entries={entries} />}
    </>
  );
}

// An EMOM period under way, or coming in the get-ready: its reps, at the
// target unless the lifter changes them, for the Exercise it's for.
function PeriodReps({
  block,
  entries,
  period,
  disabled,
}: PartProps & { period: number; disabled: boolean }) {
  const exercise = entries[period % entries.length];
  const target = exercise.inBlock!.targetReps ?? 0;
  const reps = block.changedPeriods.find(each => each.period === period)?.reps ?? target;
  const set = (changed: number) =>
    pressing("Couldn't change the reps", () => tracker.setPeriodReps(block.id, period, changed));

  return (
    <View style={styles.period}>
      <Button
        variant="tonal"
        label="−1"
        accessibilityLabel="One rep less"
        disabled={disabled || reps === 0}
        onPress={set(reps - 1)}
      />
      <View style={styles.periodReps}>
        <AppText variant="headlineSmall">{`${reps} reps`}</AppText>
        {/* Room for two lines whether the Exercise's takes one or two, as it
            changes each period: Pause and Skip under it stay put. */}
        <View style={styles.periodLine}>
          <AppText
            variant="bodySmall"
            importantForAccessibility="no"
            accessibilityElementsHidden
            style={styles.room}
          >
            {'A\nA'}
          </AppText>
          <AppText
            variant="bodySmall"
            tone="muted"
            numberOfLines={2}
            style={[StyleSheet.absoluteFill, styles.centred]}
          >
            {periodRepsLine(exercise.exercise.name, reps, target)}
          </AppText>
        </View>
      </View>
      <Button
        variant="tonal"
        label="+1"
        accessibilityLabel="One rep more"
        disabled={disabled}
        onPress={set(reps + 1)}
      />
    </View>
  );
}

// Work in the accent's container, as what to do, and the get-ready, a rest
// or a pause in a plain one: green is kept for what's done.
function phaseColors(colors: Palette, reading: ClockReading) {
  if (reading.phase === 'work' && !reading.paused) {
    return { container: colors.primaryContainer, content: colors.onPrimaryContainer };
  }
  return { container: colors.surfaceContainerHighest, content: colors.onSurface };
}

const styles = StyleSheet.create({
  clock: {
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.xl,
    paddingHorizontal: space.lg,
    borderRadius: radius.xl,
  },
  countdown: {
    fontVariant: ['tabular-nums'],
  },
  centred: {
    textAlign: 'center',
  },
  period: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  periodReps: {
    flex: 1,
    alignItems: 'center',
  },
  periodLine: {
    alignSelf: 'stretch',
  },
  // Hidden, holding the line's room.
  room: {
    opacity: 0,
  },
});
