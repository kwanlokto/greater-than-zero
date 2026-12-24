import { useRouter } from 'expo-router';
import { useEffect, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { ButtonGroup } from '@/components/button-group';
import { Card } from '@/components/card';
import { DoneLine } from '@/components/done-line';
import { HistoryLine } from '@/components/history-line';
import { BlockResultLine, IntervalBlockResult } from '@/components/interval-block-result';
import { ListGroup, ListRow } from '@/components/list-row';
import { Note } from '@/components/note';
import { PageCard, PageCardRoom, PageToDo } from '@/components/page-card';
import { Section } from '@/components/section';
import {
  blockLimits,
  type ClockReading,
  type EntryToLog,
  type IntervalBlock,
} from '@/core/tracker';
import { tracker } from '@/database';
import { counted } from '@/counted';
import { formatDuration } from '@/durations';
import {
  blockTitle,
  countdown,
  countLine,
  exerciseAfter,
  exerciseNow,
  partLine,
  periodRepsLine,
  phaseLabel,
  lastResultLine,
  settingsLines,
  tabataLine,
} from '@/interval-block-labels';
import { cueBetween } from '@/interval-cues';
import { useBlockPageShown, useCuePlayer, useScreenAwakeWhile } from '@/phone-block-clock';
import { confirmThenRun, runOrAlert } from '@/run-or-alert';
import { radius, space, useAppTheme, type Palette } from '@/theme';
import { useNowUntil } from '@/use-now-until';
import { noLastTimeLine } from '@/workout-labels';
import { blockPageAt, type DoneButton, type WorkoutPage } from '@/workout-pages';

type Props = {
  page: Extract<WorkoutPage, { kind: 'block' }>;
  workoutId: string;
  // Whether a swipe can go to another page, once the block lets it.
  otherPages: boolean;
  // The page's button, drawn as an Exercise page's is.
  renderDone: (done: DoneButton) => ReactNode;
};

// An Interval block's page on the Workout screen (S09): before Start, its
// settings, its Exercises, Change and Start; while its clock runs, the
// countdown and what's being done, with Pause or Resume, Skip and End block,
// and Round done or the minute's reps; once it's over, what it came to and
// what's left to fill in. It's laid out as an Exercise's page is (see
// PageCard), its button in the same place, and the clock takes the room of
// both. The clock is read a few times a second while it runs, the screen kept
// awake, and each cue played once (see interval-cues).
export function IntervalBlockPage({ page, workoutId, otherPages, renderDone }: Props) {
  const { block, entries } = page;
  const now = new Date(useNowUntil(block.endsAt));
  const { reading, done } = blockPageAt(page, now);
  const started = block.clock.startedAt !== null;
  const over = reading.phase === 'done';
  useScreenAwakeWhile(started && !reading.paused && !over, `block ${block.id}`);
  usePlayingCues(reading);
  useBlockPageShown();
  const heading = useFocusOnChange(!started ? 'before' : over ? 'over' : 'running');

  if (started && !over) {
    return (
      <Running
        block={block}
        entries={entries}
        reading={reading}
        heading={heading}
        otherPages={otherPages}
        // Done can't be pressed until the block is over, and the clock has its
        // room meanwhile.
        button={done.enabled && renderDone(done)}
      />
    );
  }

  const [settings, between] = settingsLines(block.settings);
  return (
    <>
      <PageCard
        header={
          <AppText ref={heading} variant="titleLarge" numberOfLines={1} style={styles.title}>
            {blockTitle(block.settings, entries.length)}
          </AppText>
        }
        line={
          // Through its first Exercise (see EntryToLog.lastBlockResult).
          <HistoryLine text={lastResultLine(entries[0].lastBlockResult) ?? noLastTimeLine} oneLine />
        }
      >
        {over ? (
          <PageToDo
            heading={<DoneLine label="Block done" />}
            main={<BlockResultLine block={block} entries={entries} now={now} numberOfLines={2} />}
          />
        ) : (
          <ToStart block={block} settings={settings} workoutId={workoutId} />
        )}
      </PageCard>
      {renderDone(done)}
      {over ? (
        <Card>
          <IntervalBlockResult block={block} entries={entries} now={now} detailsOnly />
        </Card>
      ) : (
        <>
          <BlockExercises entries={entries} />
          {between !== undefined && <Note>{between}</Note>}
        </>
      )}
    </>
  );
}

// The heading of what the page shows, which TalkBack's focus moves to when
// the page changes from before Start to running, or to over: the button
// pressed goes with what it was on, which would leave focus nowhere.
function useFocusOnChange(stage: 'before' | 'running' | 'over') {
  const heading = useRef<ComponentRef<typeof Text>>(null);
  const shown = useRef(stage);
  useEffect(() => {
    if (shown.current === stage) return;
    shown.current = stage;
    if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
  }, [stage]);
  return heading;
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

type ToStartProps = {
  block: IntervalBlock;
  // Its numbers, in a line.
  settings: string;
  workoutId: string;
};

// Before Start: Start where an Exercise's boxes are, under the block's
// numbers, and Change and Remove block, which lose nothing yet.
function ToStart({ block, settings, workoutId }: ToStartProps) {
  const router = useRouter();
  const blockId = block.id;

  return (
    <PageToDo
      heading={
        <AppText
          variant="bodyMedium"
          tone="muted"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
        >
          {settings}
        </AppText>
      }
      main={
        <Button
          icon="play_arrow"
          label="Start"
          accessibilityHint="Counts down 10 seconds, then the block begins"
          onPress={pressing("Couldn't start the block", () => tracker.startIntervalBlock(blockId))}
        />
      }
      row={
        <>
          <Button
            variant="text"
            size="small"
            icon="edit"
            label="Change"
            onPress={() =>
              router.navigate({
                pathname: '/workout/interval-block',
                params: { blockId, workoutId },
              })
            }
            style={styles.change}
          />
          <Button
            variant="text"
            size="small"
            destructive
            label="Remove block"
            onPress={pressing("Couldn't remove the block", () =>
              tracker.removeIntervalBlock(blockId),
            )}
            style={styles.remove}
          />
        </>
      }
    />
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

type RunningProps = PartProps & {
  reading: ClockReading;
  // The phase, where TalkBack's focus goes once the block starts.
  heading: RefObject<ComponentRef<typeof Text> | null>;
  otherPages: boolean;
  // The page's button, when it can be pressed.
  button: ReactNode;
};

// While the clock runs, or is paused: the countdown in the phase's colour,
// what's being done, and the block's buttons.
function Running({ block, entries, reading, heading, otherPages, button }: RunningProps) {
  const { colors } = useAppTheme();
  const { container, content } = phaseColors(colors, reading);
  const names = entries.map(entry => entry.exercise.name);
  const blockId = block.id;
  const { format } = block.settings;
  const doing = exerciseNow(names, reading);
  const after = exerciseAfter(names, reading);
  const count = [countLine(block, reading), tabataLine(reading)].filter(Boolean).join(' · ');
  const pause = (
    <Button
      variant="tonal"
      icon="pause"
      label="Pause"
      accessibilityHint={
        otherPages ? 'Stops the clock, and lets you swipe to another exercise' : 'Stops the clock'
      }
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
  // It can't be started again, so it's asked first.
  const end = async () => {
    await confirmThenRun(
      {
        title: 'End the block now?',
        message: "Its clock can't start again. What you've done is kept.",
        decline: 'Keep going',
        accept: 'End block',
        destructive: true,
      },
      "Couldn't end the block",
      () => tracker.endIntervalBlock(blockId),
    );
  };

  return (
    <>
      {/* TalkBack says the phase and the Exercise as they change, and the
          countdown, which changes every second, only when it's touched. */}
      <PageCardRoom withButton>
        <View style={[styles.clock, { backgroundColor: container }]}>
          <AppText
            ref={heading}
            variant="headlineSmall"
            accessibilityLiveRegion="polite"
            style={{ color: content }}
          >
            {/* PAUSED alone, short enough for one line at any text size: that
                it's paused matters more than in which phase, and the countdown
                still says what's left of it. */}
            {reading.paused ? 'PAUSED' : phaseLabel(reading.phase)}
          </AppText>
          <AppText
            variant="displayLarge"
            // Equal-width digits, so the time doesn't shift as it counts down.
            style={[styles.tabular, { color: content }]}
          >
            {countdown(reading)}
          </AppText>
          {/* Room for two lines whether the name takes one or two, as it
              changes each interval: the buttons under the clock stay put. */}
          {doing && (
            <View style={styles.twoLines}>
              <AppText variant="titleLarge" {...roomOnly} style={styles.room}>
                {'A\nA'}
              </AppText>
              <AppText
                variant="titleLarge"
                accessibilityLiveRegion="polite"
                numberOfLines={2}
                style={[StyleSheet.absoluteFill, styles.centred, { color: content }]}
              >
                {doing}
              </AppText>
            </View>
          )}
          {/* One line each; the Exercise after is named in full once it's next. */}
          {after && (
            <AppText
              variant="bodyLarge"
              numberOfLines={1}
              style={[styles.centred, { color: content }]}
            >
              {after}
            </AppText>
          )}
          {/* An AMRAP's rounds are said as Round done counts one, as nothing
              else on the clock changes. */}
          <AppText
            variant="bodyLarge"
            accessibilityLiveRegion={format === 'amrap' ? 'polite' : 'none'}
            numberOfLines={1}
            style={[styles.centred, styles.tabular, { color: content }]}
          >
            {/* Its room is there when there's no count, as in a rest between
                rounds, so the rest of the clock stays put. */}
            {count || ' '}
          </AppText>
          <AppText variant="bodyMedium" style={[styles.tabular, { color: content }]}>
            {`${formatDuration(reading.blockMsLeft / 1000)} left in the block`}
          </AppText>
        </View>
      </PageCardRoom>
      {button}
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
      {/* Every Exercise's name in full, with its weight and target, which
          the clock's lines can't always hold; an AMRAP's clock names none. */}
      <BlockExercises entries={entries} />
      <Button
        variant="text"
        icon="stop"
        label="End block"
        accessibilityHint="Asks first, then stops the block, keeping what was done"
        onPress={end}
      />
      {/* A swipe springs back while the clock runs: this says why. It's
          true running or paused, so it stays put as Pause is pressed, and
          so does Discard workout under it. */}
      {otherPages && (
        <AppText variant="bodyMedium" tone="muted" style={styles.centred}>
          Swiping to another exercise works while paused.
        </AppText>
      )}
    </>
  );
}

// Text laid out only to hold room: neither seen nor read by TalkBack.
const roomOnly = {
  importantForAccessibility: 'no',
  accessibilityElementsHidden: true,
} as const;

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
    <View style={styles.periodBox}>
      <View style={styles.period}>
        <Button
          variant="tonal"
          label="−1"
          accessibilityLabel="−1 rep"
          disabled={disabled || reps === 0}
          onPress={set(reps - 1)}
          style={styles.step}
        />
        {/* One line, so −1 and +1 beside it never move. Said by TalkBack
            after either, which say nothing of the count themselves. */}
        <AppText
          variant="headlineSmall"
          accessibilityLiveRegion="polite"
          numberOfLines={1}
          style={[styles.periodCount, styles.centred, styles.tabular]}
        >
          {counted(reps, 'rep')}
        </AppText>
        <Button
          variant="tonal"
          label="+1"
          accessibilityLabel="+1 rep"
          disabled={disabled || reps >= blockLimits.count}
          onPress={set(reps + 1)}
          style={styles.step}
        />
      </View>
      {/* Under the row, its full width, with room for two lines whether the
          Exercise's takes one or two, as it changes each period: Pause and
          Skip under it stay put. */}
      <View>
        <AppText variant="bodySmall" {...roomOnly} style={styles.room}>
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
  );
}

// Work in the blue of what's under way, and the get-ready, a rest or a pause
// in a plain container: green is kept for what's done. Work is the one status
// drawn solid, not in its pale container, as it must be told from a rest
// across the room, and the two pale ones are too alike for that.
function phaseColors(colors: Palette, reading: ClockReading) {
  if (reading.phase === 'work' && !reading.paused) {
    return { container: colors.primary, content: colors.onPrimary };
  }
  return { container: colors.surfaceContainerHighest, content: colors.onSurface };
}

const styles = StyleSheet.create({
  title: {
    flexShrink: 1,
  },
  // Their labels in line with the card's edges.
  change: {
    marginLeft: -space.md,
  },
  remove: {
    marginLeft: 'auto',
    marginRight: -space.lg,
  },
  // The room of the card and the button it stands in for.
  clock: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.xxl,
  },
  // Equal-width digits, for numbers that change as the lifter looks on.
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  centred: {
    textAlign: 'center',
  },
  periodBox: {
    gap: space.xs,
  },
  period: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  periodCount: {
    flex: 1,
  },
  // Narrower than a button's own padding, leaving the count more room, as
  // the rest timer's ±15 s do.
  step: {
    paddingHorizontal: space.lg,
  },
  twoLines: {
    alignSelf: 'stretch',
  },
  // Hidden, holding the line's room.
  room: {
    opacity: 0,
  },
});
