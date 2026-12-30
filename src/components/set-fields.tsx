import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Input } from '@/components/input';
import { KeypadForm, type NumberKind } from '@/components/keypad';

import type { TrackingType, WeightUnit, WorkoutSet } from '@/core/tracker';
import { readSet, setBoxesOf, type SetBoxes } from '@/form-values';
import type { SetStart } from '@/next-set';
import { maxFontScale, space } from '@/theme';

type SetPresentation = {
  weightField: (unit: WeightUnit) => {
    keypad: NumberKind;
    placeholder: string;
    // In a Set's own box, where there's only room for a word.
    shortPlaceholder: string;
    unitLabel: string;
    accessibilityLabel: string;
  };
  // Shown once per Exercise, under its fields.
  hint?: string;
};

// How Sets of each tracking type are entered. describeSet in the core shows them.
export const setPresentationFor: Record<TrackingType, SetPresentation> = {
  weighted: {
    weightField: unit => ({
      keypad: 'decimal',
      placeholder: '0',
      shortPlaceholder: '0',
      unitLabel: unit,
      accessibilityLabel: `Weight in ${unit}`,
    }),
  },
  bodyweight: {
    weightField: unit => ({
      // With a minus key on the keypad, for assisted Sets.
      keypad: 'signed',
      placeholder: 'none',
      shortPlaceholder: '+0',
      unitLabel: `${unit} added`,
      accessibilityLabel: `Added weight in ${unit}: blank for bodyweight, negative if assisted`,
    }),
    hint: 'Leave blank for bodyweight. Use a negative number for an assisted machine.',
  },
};

// A logged Set being corrected, a planned Set being confirmed, or what a new
// one starts at, its reps null when they're left to type.
type OpenedSet = Pick<WorkoutSet, 'weight'> & { reps: number | null; isWarmUp?: boolean };

// The text in a Set's boxes and its warm-up mark, read by form-values: the Set
// they add up to once the core would accept it, or the problem to show under
// the row. The weight is in the row's own unit until the boxes are filled in
// with one in another. It's in that one from then on, as a logged weight stays
// in its box for the next Set.
export function useSetFields(trackingType: TrackingType, ownUnit: WeightUnit, opened?: OpenedSet) {
  const [boxes, setBoxes] = useState<SetBoxes>(() =>
    opened ? setBoxesOf(opened) : { weight: '', reps: '' },
  );
  const [filledUnit, setFilledUnit] = useState<WeightUnit>();
  const unit = filledUnit ?? ownUnit;
  const [isWarmUp, setIsWarmUp] = useState(opened?.isWarmUp ?? false);
  const { values, problem } = readSet(trackingType, boxes, isWarmUp, opened);

  return {
    fields: {
      trackingType,
      unit,
      weight: boxes.weight,
      reps: boxes.reps,
      onChangeWeight: (weight: string) => setBoxes(current => ({ ...current, weight })),
      onChangeReps: (reps: string) => setBoxes(current => ({ ...current, reps })),
    },
    isWarmUp,
    setIsWarmUp,
    values,
    problem,
    // The boxes as though the row had opened at these numbers, whatever was in
    // them.
    fill: (start: SetStart) => {
      setBoxes(setBoxesOf(start));
      setFilledUnit(start.weightUnit);
    },
    clearReps: () => setBoxes(current => ({ ...current, reps: '' })),
    // Blank, and not a warm-up.
    clear: () => {
      setBoxes({ weight: '', reps: '' });
      setIsWarmUp(false);
    },
  };
}

type SetFieldsProps = {
  trackingType: TrackingType;
  unit: WeightUnit;
  weight: string;
  reps: string;
  onChangeWeight: (text: string) => void;
  onChangeReps: (text: string) => void;
};

// Weight and reps boxes for a Set, read as "60 kg × 8", their figures large
// enough to read from the floor. They share whatever room there is. The two
// are a form of their own, so the keypad's Next goes from weight to reps and
// no further: the Set is logged or saved with its own button.
export function SetFields({
  trackingType,
  unit,
  weight,
  reps,
  onChangeWeight,
  onChangeReps,
}: SetFieldsProps) {
  const weightField = setPresentationFor[trackingType].weightField(unit);

  return (
    <KeypadForm>
      <View style={styles.row}>
        <Input
          value={weight}
          onChangeText={onChangeWeight}
          keypad={weightField.keypad}
          placeholder={weightField.shortPlaceholder}
          accessibilityLabel={weightField.accessibilityLabel}
          suffix={unit}
          align="right"
          numeral
          compact
          style={styles.weight}
        />
        <AppText tone="muted">×</AppText>
        <Input
          value={reps}
          onChangeText={onChangeReps}
          keypad="whole"
          placeholder="reps"
          accessibilityLabel="Reps"
          align="center"
          numeral
          compact
          style={styles.reps}
        />
      </View>
    </KeypadForm>
  );
}

type SetToLogProps = {
  fields: SetFieldsProps;
  // What Log is called to TalkBack, e.g. "Log set 2 of 4".
  logName: string;
  disabled: boolean;
  onLog: () => Promise<void>;
};

// A Set's boxes with its Log button, beside them where the row and the phone's
// font size leave the numbers enough room, and otherwise under them, as wide
// as they are. Which it is never depends on what's typed, so nothing moves.
export function SetToLog({ fields, logName, disabled, onLog }: SetToLogProps) {
  const { fontScale } = useWindowDimensions();
  const fieldsWidth = textWidth * Math.min(fontScale, maxFontScale) + aroundText;

  return (
    <View style={[styles.row, styles.wraps]}>
      <View style={[styles.fields, { flexBasis: fieldsWidth }]}>
        <SetFields {...fields} />
      </View>
      <Button
        label="Log"
        accessibilityLabel={logName}
        disabled={disabled}
        onPress={onLog}
        style={styles.log}
      />
    </View>
  );
}

// How wide the text in a Set's boxes is at the phone's normal font size, for
// the widest usual numbers: "101.25" and "kg", "×", and "reps". 2 more than it
// measures, as Android rounds a font size up to a whole pixel.
const textWidth = 125;
// And what stands around it at any font size: the gaps either side of "×", and
// the two compact boxes' outlines and padding, with the gap before "kg".
const aroundText = 2 * space.sm + 2 * (2 + 2 * space.sm) + space.xs;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  // Log goes to a line of its own rather than the boxes being any narrower
  // than their text needs.
  wraps: {
    flexWrap: 'wrap',
  },
  // On a line with Log, the boxes take all but a sliver of the room to spare;
  // on a line of its own, each fills it.
  fields: {
    flexGrow: 1000,
    flexShrink: 1,
  },
  log: {
    flexGrow: 1,
    flexBasis: 64,
    paddingHorizontal: 0,
  },
  // Shared out as "101.25 kg" and "reps" need, so neither is cut short while
  // the other has room to spare.
  weight: {
    flex: 1.6,
  },
  reps: {
    flex: 1,
  },
});
