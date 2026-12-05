import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Input } from '@/components/input';
import { ProblemLine } from '@/components/problem-line';
import type { FoodValues } from '@/core/tracker';
import { formatCalories } from '@/food-labels';
import { caloriesWorkedOut, foodBoxesOf, readFood, type FoodBoxes } from '@/form-values';
import { space, supportingInset } from '@/theme';

type Props = {
  // The food being changed; a new one starts blank, in grams.
  initial: FoodValues | undefined;
  // What the amount is called, e.g. "Amount" or "Serving", and what it means.
  amountLabel: string;
  amountHint?: string;
  // The core's rule for this kind of food, which decides when it can be saved.
  problemOf: (values: FoodValues) => string | undefined;
  submitLabel: string;
  onSubmit: (values: FoodValues) => Promise<void>;
};

const macroFields = [
  { key: 'protein', label: 'Protein' },
  { key: 'carbs', label: 'Carbs' },
  { key: 'fat', label: 'Fat' },
] as const;

const newFoodBoxes: FoodBoxes = {
  name: '',
  amount: '',
  unit: 'g',
  calories: '',
  protein: '',
  carbs: '',
  fat: '',
};

// A food's name, amount and macros, for a Food item (FoodItemForm) or a Saved
// food (SavedFoodForm). Calories left blank are worked out from the macros,
// and a blank macro counts as none.
export function FoodForm({
  initial,
  amountLabel,
  amountHint,
  problemOf,
  submitLabel,
  onSubmit,
}: Props) {
  const [boxes, setBoxes] = useState(() => (initial ? foodBoxesOf(initial) : newFoodBoxes));
  const { values, problem } = readFood(boxes, problemOf, initial);
  const workedOut = boxes.calories.trim() === '' ? caloriesWorkedOut(boxes, initial) : undefined;
  const box = (key: keyof FoodBoxes) => ({
    value: boxes[key],
    onChangeText: (text: string) => setBoxes(current => ({ ...current, [key]: text })),
  });

  async function submit() {
    if (values) await onSubmit(values);
  }

  return (
    <View style={styles.form}>
      <Input
        label="Name"
        {...box('name')}
        placeholder="e.g. Greek yogurt"
        autoCapitalize="sentences"
        autoFocus={!initial}
        strong
      />
      <View>
        <View style={styles.row}>
          <Input
            label={amountLabel}
            {...box('amount')}
            keyboardType="decimal-pad"
            align="right"
            style={styles.amount}
          />
          <Input
            label="Unit"
            {...box('unit')}
            autoCapitalize="none"
            placeholder="g, ml, scoop…"
            style={styles.unit}
          />
        </View>
        {amountHint && (
          <AppText variant="bodySmall" tone="muted" style={styles.hint}>
            {amountHint}
          </AppText>
        )}
      </View>
      <Input
        label="Calories"
        hint="Leave blank to work them out from the macros."
        {...box('calories')}
        keyboardType="decimal-pad"
        placeholder={workedOut === undefined ? '' : formatCalories(workedOut)}
        suffix="kcal"
        align="right"
      />
      <View style={styles.row}>
        {macroFields.map(({ key, label }) => (
          <Input
            key={key}
            label={label}
            {...box(key)}
            keyboardType="decimal-pad"
            accessibilityLabel={`${label} in grams`}
            placeholder="0"
            suffix="g"
            align="right"
            style={styles.macro}
          />
        ))}
      </View>
      <Button size="large" label={submitLabel} disabled={!values} onPress={submit} />
      {/* Under the button, so it doesn't move while a number is typed. */}
      {problem && <ProblemLine problem={problem} inset />}
    </View>
  );
}

const styles = StyleSheet.create({
  // Each box brings the room its label stands in.
  form: {
    gap: space.lg,
  },
  row: {
    flexDirection: 'row',
    gap: space.md,
  },
  amount: {
    flex: 1,
  },
  unit: {
    flex: 1.2,
  },
  macro: {
    flex: 1,
  },
  hint: {
    paddingTop: space.xs,
    paddingHorizontal: supportingInset,
  },
});
