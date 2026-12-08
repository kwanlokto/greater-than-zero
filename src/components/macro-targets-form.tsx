import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Input } from '@/components/input';
import { ProblemLine } from '@/components/problem-line';
import type { Macro, MacroTargets } from '@/core/tracker';
import { macroNames, macroUnits } from '@/food-labels';
import { macroTargetBoxesOf, readMacroTargets } from '@/form-values';
import { space, supportingInset } from '@/theme';

type Props = {
  initial: MacroTargets;
  submitLabel: string;
  onSubmit: (targets: MacroTargets) => Promise<void>;
};

const gramMacros: Macro[] = ['protein', 'carbs', 'fat'];

// How much to eat in a day, in calories and grams of each macro. A field left
// blank sets no target for it.
export function MacroTargetsForm({ initial, submitLabel, onSubmit }: Props) {
  const [text, setText] = useState(() => macroTargetBoxesOf(initial));
  const { values, problem } = readMacroTargets(text, initial);

  async function submit() {
    if (values) await onSubmit(values);
  }

  // In the row of three, each takes a share of its width.
  const box = (macro: Macro, label: string, inRow = false) => (
    <Input
      key={macro}
      label={label}
      value={text[macro]}
      onChangeText={value => setText(current => ({ ...current, [macro]: value }))}
      keyboardType="decimal-pad"
      accessibilityLabel={`${macroNames[macro]} target in ${macroUnits[macro] === 'g' ? 'grams' : 'calories'}`}
      placeholder="None"
      suffix={macroUnits[macro]}
      align="right"
      style={inRow && styles.column}
    />
  );

  return (
    <View style={styles.form}>
      {box('calories', 'Calories a day')}
      <View>
        <View style={styles.row}>
          {gramMacros.map(macro => box(macro, macroNames[macro], true))}
        </View>
        <AppText variant="bodySmall" tone="muted" style={styles.note}>
          Leave any blank for no target.
        </AppText>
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
  column: {
    flex: 1,
  },
  // Under the boxes, where a box's own hint would go.
  note: {
    paddingTop: space.xs,
    paddingHorizontal: supportingInset,
  },
});
