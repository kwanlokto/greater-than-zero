import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Chip } from '@/components/chip';
import { Input } from '@/components/input';
import { MacroSummary } from '@/components/macro-summary';
import { portionOf, type SavedFood } from '@/core/tracker';
import { describeServing } from '@/food-labels';
import { portionBoxOf, readPortion } from '@/form-values';
import { space } from '@/theme';

type Props = {
  savedFood: SavedFood;
  onSubmit: (quantity: number) => Promise<void>;
};

// Common portions, as Servings, to pick without typing.
const servingMultiples = [0.5, 1, 1.5, 2];

// How much of a Saved food to add to a Meal, in its Serving unit, starting at
// one Serving and showing the macros that comes to.
export function PortionForm({ savedFood, onSubmit }: Props) {
  const [quantity, setQuantity] = useState(() => portionBoxOf(savedFood.servingAmount));
  const { values: typed, problem } = readPortion(savedFood, quantity);
  const { servingAmount, servingUnit } = savedFood;

  async function submit() {
    if (typed !== undefined) await onSubmit(typed);
  }

  return (
    <View style={styles.form}>
      <Card>
        <AppText variant="titleSmall" tone="muted">
          Per {describeServing(savedFood)}
        </AppText>
        <MacroSummary macros={savedFood} />
      </Card>
      <View>
        <Input
          label="Amount"
          value={quantity}
          onChangeText={setQuantity}
          keyboardType="decimal-pad"
          accessibilityLabel={`Amount in ${servingUnit}`}
          autoFocus
          selectTextOnFocus
          suffix={servingUnit}
          align="right"
          numeral
          // The help line is always there, so a refused amount, said in its
          // place right under the box, moves nothing.
          hint="Type an amount, or pick one below."
          error={problem}
        />
        <View style={styles.chips}>
          {servingMultiples.map(multiple => {
            const amount = portionBoxOf(servingAmount * multiple);
            return (
              <Chip
                key={multiple}
                label={`${amount} ${servingUnit}`}
                selected={quantity === amount}
                onPress={() => setQuantity(amount)}
              />
            );
          })}
        </View>
      </View>
      {/* Always there, so the button under it stays put: dashes until an
          amount that can be added is typed. */}
      <Card>
        <AppText variant="titleSmall" tone="muted">
          This portion
        </AppText>
        <MacroSummary
          macros={typed === undefined ? undefined : portionOf(savedFood, typed)}
          large
        />
      </Card>
      <Button
        size="large"
        label="Add to meal"
        disabled={typed === undefined}
        onPress={submit}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: space.lg,
  },
  // The chips bring their own room above and below.
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space.sm,
  },
});
