import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import type { DailyTotals, Macro, MacroProgress } from '@/core/tracker';
import { describeEaten, describeLeft, eatenParts, isOver, macroNames } from '@/food-labels';
import { space, useAppTheme } from '@/theme';

type Props = {
  totals: DailyTotals;
  // What pressing it does, in words; without onPress it's not a button.
  hint?: string;
  onPress?: () => void;
};

const gramMacros: Macro[] = ['protein', 'carbs', 'fat'];

// A day's calories and macros, each against its target when one is set: how
// much was eaten, a bar filling towards the target, and what's left or over.
// Calories lead, their number the largest thing on the card; protein, carbs
// and fat sit side by side under them, each laid out the same way.
export function DailyTotalsCard({ totals, hint, onPress }: Props) {
  const [eaten, against] = eatenParts('calories', totals.calories);

  return (
    <Card onPress={onPress} accessibilityHint={hint}>
      <View style={styles.row}>
        <AppText variant="bodyMedium" tone="muted">
          {macroNames.calories}
        </AppText>
        <Left macro="calories" progress={totals.calories} large />
      </View>
      <AppText variant="headlineSmall">
        {eaten}
        <AppText variant="bodyMedium" tone="muted">
          {' '}
          {against}
        </AppText>
      </AppText>
      <Meter progress={totals.calories} over={isOver('calories', totals.calories)} thick />
      <View style={styles.columns}>
        {gramMacros.map(macro => (
          <View key={macro} style={styles.column}>
            <AppText variant="bodySmall" tone="muted">
              {macroNames[macro]}
            </AppText>
            <AppText
              variant="labelLarge"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {describeEaten(macro, totals[macro])}
            </AppText>
            <Meter progress={totals[macro]} over={isOver(macro, totals[macro])} />
            <Left macro={macro} progress={totals[macro]} />
          </View>
        ))}
      </View>
    </Card>
  );
}

type MeterProps = {
  progress: MacroProgress;
  over: boolean;
  thick?: boolean;
};

// A bar filling towards the target, as Material draws progress: what's done,
// a gap, then the track with a dot where it ends. Nothing with no target to
// fill towards. Past the target it turns to the warning colour.
function Meter({ progress, over, thick = false }: MeterProps) {
  const { colors } = useAppTheme();
  // Only a target above 0 to fill towards; one imported below that isn't.
  if (progress.target === null || progress.target <= 0) return null;
  const filled = Math.max(0, Math.min(1, progress.eaten / progress.target));
  const height = thick ? 8 : 4;
  const ends = { minWidth: height, borderRadius: height / 2 };
  const active = over ? colors.error : colors.primary;

  return (
    <View style={[styles.meter, { height }]}>
      {filled > 0 && <View style={[ends, { flex: filled, backgroundColor: active }]} />}
      {filled < 1 && (
        <View
          style={[
            styles.track,
            ends,
            {
              flex: 1 - filled,
              backgroundColor: over ? colors.errorContainer : colors.secondaryContainer,
            },
          ]}
        >
          <View style={[styles.stop, thick && styles.stopInset, { backgroundColor: active }]} />
        </View>
      )}
    </View>
  );
}

type LeftProps = { macro: Macro; progress: MacroProgress; large?: boolean };

// "1699 kcal left", or "9 g over" with a warning mark once past the target.
function Left({ macro, progress, large = false }: LeftProps) {
  const { colors } = useAppTheme();
  const left = describeLeft(macro, progress);
  if (!left) return null;
  const over = isOver(macro, progress);

  return (
    <View style={styles.left}>
      {over && <Icon name="error" filled size={14} color={colors.error} />}
      <AppText
        variant={large ? 'bodyMedium' : 'bodySmall'}
        tone={over ? 'danger' : 'muted'}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={styles.leftText}
      >
        {left}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.sm,
  },
  columns: {
    flexDirection: 'row',
    gap: space.lg,
    // 16 from the calories above, with the card's 8.
    marginTop: space.sm,
  },
  column: {
    flex: 1,
    gap: space.xs,
  },
  meter: {
    flexDirection: 'row',
    alignItems: 'stretch',
    // Material's gap between what's done and the track.
    gap: space.xs,
  },
  track: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  stop: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  stopInset: {
    marginRight: 2,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  leftText: {
    flexShrink: 1,
  },
});
