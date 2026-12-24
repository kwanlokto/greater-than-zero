import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { Input } from '@/components/input';
import {
  blockLimits,
  resultOf,
  type EntryToLog,
  type ExerciseEntry,
  type IntervalBlock,
} from '@/core/tracker';
import { tracker } from '@/database';
import { typedBoxOf, typedNumberIn } from '@/form-values';
import {
  lastResultLine,
  periodName,
  repsByExerciseLines,
  resultLine,
} from '@/interval-block-labels';
import { runOrAlert } from '@/run-or-alert';
import { minTouch, space } from '@/theme';

type Props = {
  block: IntervalBlock;
  // The block's Exercises, in its order.
  entries: ExerciseEntry[];
  // The time it's read at; a block over reads the same whenever.
  now: Date;
  // Without its result in a line, on S09, whose card says it (see
  // BlockResultLine).
  detailsOnly?: boolean;
};

// What a block came to, once it's over: its result in a line and each
// Exercise's reps, with what's left to fill in or correct: an AMRAP's rounds
// and the reps of the round its time cut short, each EMOM period's reps,
// which stand at their target until changed, and a HIIT's or Tabata's reps
// by Exercise, typed if the lifter likes. On S09 once the block is over, and
// on Past Workout (S11) to correct, as Sets are corrected there.
export function IntervalBlockResult({ block, entries, now, detailsOnly = false }: Props) {
  const parts = entries.map(entry => entry.inBlock!);
  const result = resultOf(block, parts, now);
  const names = entries.map(entry => entry.exercise.name);

  return (
    <View style={styles.result}>
      {!detailsOnly && <BlockResultLine block={block} entries={entries} now={now} />}
      {repsByExerciseLines(result, names).map(line => (
        <AppText key={line} variant="bodyMedium" tone="muted">
          {line}
        </AppText>
      ))}
      {result.format === 'amrap' && (
        <>
          <CountStepper
            label="Rounds"
            unit="round"
            value={result.rounds}
            onChange={rounds =>
              runOrAlert("Couldn't change the rounds", () =>
                tracker.setAmrapResult(block.id, { rounds, extraReps: block.extraReps }),
              )
            }
          />
          <RepsBox
            label="Reps in the unfinished round"
            value={block.extraReps}
            onSave={extraReps =>
              runOrAlert("Couldn't save the reps", () =>
                tracker.setAmrapResult(block.id, { rounds: block.roundsDone, extraReps }),
              )
            }
          />
        </>
      )}
      {result.format === 'emom' &&
        result.byPeriod.map(({ exercise, reps }, period) => (
          <CountStepper
            key={period}
            label={`${periodName(block.settings, period + 1)} · ${names[exercise]}`}
            unit="rep"
            of={periodName(block.settings, period + 1)}
            value={reps}
            onChange={changed =>
              runOrAlert("Couldn't change the reps", () =>
                tracker.setPeriodReps(block.id, period, changed),
              )
            }
          />
        ))}
      {(result.format === 'hiit' || result.format === 'tabata') &&
        entries.map(entry => (
          <RepsBox
            key={entry.id}
            label={`${entry.exercise.name} reps`}
            value={entry.inBlock!.reps}
            onSave={reps =>
              runOrAlert("Couldn't save the reps", () => tracker.setBlockReps(entry.id, reps))
            }
          />
        ))}
    </View>
  );
}

// What the block came to, in a line: "6 rounds + 4".
export function BlockResultLine({
  block,
  entries,
  now,
  numberOfLines,
}: Omit<Props, 'detailsOnly'> & { numberOfLines?: number }) {
  const parts = entries.map(entry => entry.inBlock!);

  return (
    <AppText variant="titleMedium" numberOfLines={numberOfLines}>
      {resultLine(resultOf(block, parts, now), block.settings)}
    </AppText>
  );
}

// "Last time: 6 rounds + 4", when the block has been done before, through
// its first Exercise (see EntryToLog.lastBlockResult).
export function LastTimeLine({ entries }: { entries: EntryToLog[] }) {
  const line = lastResultLine(entries[0].lastBlockResult);
  return line ? (
    <AppText variant="bodyMedium" tone="muted">
      {line}
    </AppText>
  ) : null;
}

type CountStepperProps = {
  label: string;
  // What a step counts, for its buttons' names: "−1 round", "+1 rep, Minute 3".
  unit: 'round' | 'rep';
  // What it's a count of, when the label says more than the name needs.
  of?: string;
  value: number;
  onChange: (value: number) => Promise<unknown>;
};

// A count changed a step at a time, never below 0.
function CountStepper({ label, unit, of, value, onChange }: CountStepperProps) {
  const named = (step: string) => (of ? `${step} ${unit}, ${of}` : `${step} ${unit}`);

  return (
    <View style={styles.stepper}>
      <AppText variant="bodyLarge" style={styles.stepperLabel}>
        {label}
      </AppText>
      <IconButton
        icon="remove"
        label={named('−1')}
        tone="muted"
        disabled={value === 0}
        onPress={() => onChange(value - 1)}
      />
      {/* Said by TalkBack after −1 or +1, which say nothing of the count
          themselves. */}
      <AppText variant="titleMedium" accessibilityLiveRegion="polite" style={styles.count}>
        {value}
      </AppText>
      <IconButton
        icon="add"
        label={named('+1')}
        tone="muted"
        disabled={value >= blockLimits.count}
        onPress={() => onChange(value + 1)}
      />
    </View>
  );
}

type RepsBoxProps = {
  label: string;
  value: number | null;
  // Saves what's typed once the box is left: null when it's blank.
  onSave: (reps: number | null) => Promise<unknown>;
};

// Reps typed after the block, saved as the box is left. A refusal is told,
// and the box goes back to what's saved. Laid out as a CountStepper is, its
// label before it: a box in a card has no label in its outline (see Input),
// and an Exercise's name there would be cut short.
function RepsBox({ label, value, onSave }: RepsBoxProps) {
  const [text, setText] = useState(() => typedBoxOf(value));

  async function save() {
    const reps = typedNumberIn(text);
    if (reps === value) return;
    const saved = await onSave(reps);
    if (saved === undefined) setText(typedBoxOf(value));
  }

  return (
    <View style={[styles.stepper, styles.boxRow]}>
      <AppText
        variant="bodyLarge"
        // The box says it, as its own label.
        importantForAccessibility="no"
        accessibilityElementsHidden
        style={styles.stepperLabel}
      >
        {label}
      </AppText>
      <Input
        accessibilityLabel={label}
        value={text}
        onChangeText={setText}
        onEndEditing={() => void save()}
        keypad="whole"
        align="center"
        compact
        style={styles.box}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  result: {
    gap: space.sm,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepperLabel: {
    flex: 1,
  },
  // As wide as a button, so the stepper's buttons don't move as it counts.
  count: {
    minWidth: minTouch,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  // A label's room from the box, as a stepper's from its first button's icon.
  boxRow: {
    gap: space.md,
  },
  // Under a stepper's buttons and count, edge to edge.
  box: {
    width: minTouch * 3,
  },
});
