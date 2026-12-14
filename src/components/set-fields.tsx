import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { Input } from '@/components/input';
import { KeypadForm, type NumberKind } from '@/components/keypad';

import type { TrackingType, WeightUnit, WorkoutSet } from '@/core/tracker';
import { readSet, setBoxesOf, type SetBoxes } from '@/form-values';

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

// A logged Set being corrected, or a planned Set being confirmed.
type OpenedSet = Pick<WorkoutSet, 'weight' | 'reps'> & { isWarmUp?: boolean };

// The text in a Set's boxes and its warm-up mark, read by form-values: the Set
// they add up to once the core would accept it, or the problem to show under
// the row.
export function useSetFields(trackingType: TrackingType, unit: WeightUnit, opened?: OpenedSet) {
  const [boxes, setBoxes] = useState<SetBoxes>(() =>
    opened ? setBoxesOf(opened) : { weight: '', reps: '' },
  );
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
    clearReps: () => setBoxes(current => ({ ...current, reps: '' })),
  };
}

type Props = {
  trackingType: TrackingType;
  unit: WeightUnit;
  weight: string;
  reps: string;
  onChangeWeight: (text: string) => void;
  onChangeReps: (text: string) => void;
};

// Weight and reps boxes for a Set, read as "60 kg × 8", their figures large
// enough to read from the floor. They share whatever room the row has, so
// they fit beside a Set's number and its Log button on a narrow phone. The
// two are a form of their own, so the keypad's Next goes from weight to reps
// and no further: the Set is logged or saved with its own button.
export function SetFields({
  trackingType,
  unit,
  weight,
  reps,
  onChangeWeight,
  onChangeReps,
}: Props) {
  const weightField = setPresentationFor[trackingType].weightField(unit);

  return (
    <KeypadForm>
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
    </KeypadForm>
  );
}

const styles = StyleSheet.create({
  weight: {
    flex: 1.35,
  },
  reps: {
    flex: 1,
  },
});
