import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import type { Macros } from '@/core/tracker';
import { formatCalories, formatGrams } from '@/food-labels';
import { space } from '@/theme';

type Props = {
  // Undefined while there's nothing to total, e.g. before an amount is typed:
  // dashes keep the numbers' place.
  macros: Macros | undefined;
  // Larger numbers, for a screen's own totals rather than a card's.
  large?: boolean;
};

// Calories and grams of each macro side by side: each number over its name.
export function MacroSummary({ macros, large = false }: Props) {
  const columns = [
    { value: macros && formatCalories(macros.calories), unit: '', name: 'kcal' },
    { value: macros && formatGrams(macros.protein), unit: ' g', name: 'Protein' },
    { value: macros && formatGrams(macros.carbs), unit: ' g', name: 'Carbs' },
    { value: macros && formatGrams(macros.fat), unit: ' g', name: 'Fat' },
  ];

  return (
    <View
      accessible
      accessibilityLabel={
        macros
          ? `${formatCalories(macros.calories)} calories, ` +
            `${formatGrams(macros.protein)} grams of protein, ` +
            `${formatGrams(macros.carbs)} grams of carbs, ${formatGrams(macros.fat)} grams of fat`
          : 'Nothing to total yet'
      }
      style={styles.row}
    >
      {columns.map(column => (
        <View key={column.name} style={styles.column}>
          <AppText
            variant={large ? 'titleLarge' : 'titleMedium'}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {column.value ?? '–'}
            {column.value !== undefined && (
              <AppText variant="bodySmall" tone="muted">
                {column.unit}
              </AppText>
            )}
          </AppText>
          <AppText variant="bodySmall" tone="muted">
            {column.name}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: space.sm,
  },
  column: {
    flex: 1,
  },
});
