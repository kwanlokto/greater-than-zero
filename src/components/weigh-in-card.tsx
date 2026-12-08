import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Input } from '@/components/input';
import { formatWeight, type WeighIn, type WeightUnit } from '@/core/tracker';
import { formatTimeOfDay } from '@/dates';
import { readWeighIn } from '@/form-values';
import { space } from '@/theme';

type Props = {
  // Today's, or null before one is entered.
  weighIn: WeighIn | null;
  // The unit a weight is typed in.
  displayUnit: WeightUnit;
  // Resolves true once it's saved.
  onSave: (weight: number) => Promise<boolean>;
};

// Today's Weigh-in: what was entered, with a way to change it, or a box to
// enter one. A second one today replaces the first.
export function WeighInCard({ weighIn, displayUnit, onSave }: Props) {
  const [changing, setChanging] = useState(false);
  const [text, setText] = useState('');
  const { values: weight, problem } = readWeighIn(text);

  async function save() {
    if (weight === undefined || !(await onSave(weight))) return;
    setText('');
    setChanging(false);
  }

  if (weighIn && !changing) {
    return (
      <Card style={styles.recorded}>
        <View style={styles.reading}>
          <AppText variant="headlineSmall">{formatWeight(weighIn.displayWeight)}</AppText>
          <AppText variant="bodyMedium" tone="muted">
            at {formatTimeOfDay(weighIn.weighedAt)}
          </AppText>
        </View>
        {/* A text button, as a change made in a row is everywhere. */}
        <Button
          variant="text"
          size="small"
          label="Change"
          onPress={() => setChanging(true)}
          style={styles.change}
        />
      </Card>
    );
  }

  return (
    <Card>
      <View style={styles.entry}>
        <Input
          value={text}
          onChangeText={setText}
          keyboardType="decimal-pad"
          accessibilityLabel={`Body weight in ${displayUnit}`}
          placeholder={weighIn ? String(weighIn.displayWeight.value) : 'e.g. 82.4'}
          suffix={displayUnit}
          error={problem}
          numeral
          style={styles.input}
        />
        {/* As tall as the box it's paired with. */}
        <Button
          size="large"
          label="Save"
          accessibilityLabel="Save weigh-in"
          disabled={weight === undefined}
          onPress={save}
        />
      </View>
      {changing && (
        <Button variant="text" size="small" label="Cancel" onPress={() => setChanging(false)} />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  // One row: the weight and when, then Change.
  recorded: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  reading: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: space.sm,
  },
  entry: {
    flexDirection: 'row',
    // Level at the top, so the box's error line doesn't move Save.
    alignItems: 'flex-start',
    gap: space.md,
  },
  input: {
    flex: 1,
  },
  // Its label lines up with the card's content edge, like a row's value.
  change: {
    marginRight: -space.lg,
  },
});
