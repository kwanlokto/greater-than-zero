import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Card } from '@/components/card';
import { FirstLineIcon } from '@/components/first-line-icon';
import { Icon, type IconName } from '@/components/icon';
import { MacroSummary } from '@/components/macro-summary';
import { ScrollingText } from '@/components/scrolling-text';
import type { Meal } from '@/core/tracker';
import { formatTimeOfDay } from '@/dates';
import { describeFoodItem, formatCalories } from '@/food-labels';
import { radius, space, useAppTheme } from '@/theme';

type Props = {
  meal: Meal;
  // What pressing it does, in words, and as a labelled badge for anything
  // other than opening it; opening it for editing unless said otherwise.
  hint?: string;
  action?: { label: string; icon: IconName };
  onPress: () => void;
};

// A Meal: its name and time, its totals, then each Food item with its amount
// and calories. A chevron says it opens; a badge says what else pressing it does.
export function MealCard({ meal, hint = 'Opens this meal for editing', action, onPress }: Props) {
  const { colors } = useAppTheme();

  return (
    <Card onPress={onPress} accessibilityHint={hint} style={styles.card}>
      <View style={styles.header}>
        <View style={styles.title}>
          <AppText variant="titleLarge">{meal.name}</AppText>
          <View style={styles.time}>
            <Icon name="schedule" size={18} color={colors.onSurfaceVariant} />
            <AppText variant="bodyMedium" tone="muted">
              {formatTimeOfDay(meal.eatenAt)}
            </AppText>
          </View>
        </View>
        {action ? (
          <View style={[styles.action, { backgroundColor: colors.secondaryContainer }]}>
            <Icon name={action.icon} size={18} color={colors.onSecondaryContainer} />
            <AppText variant="labelLarge" style={{ color: colors.onSecondaryContainer }}>
              {action.label}
            </AppText>
          </View>
        ) : (
          <FirstLineIcon
            variant="titleLarge"
            name="chevron_right"
            color={colors.onSurfaceVariant}
          />
        )}
      </View>
      <MacroSummary macros={meal.totals} />
      {meal.items.length > 0 && (
        <View style={[styles.items, { borderTopColor: colors.outlineVariant }]}>
          {meal.items.map(item => (
            <View key={item.id} style={styles.item}>
              <ScrollingText on={colors.surfaceContainerLow} lineStyle={styles.itemName}>
                {describeFoodItem(item)}
              </ScrollingText>
              <AppText variant="bodyMedium" tone="muted">
                {formatCalories(item.calories)} kcal
              </AppText>
            </View>
          ))}
        </View>
      )}
      {meal.items.length === 0 && (
        <AppText variant="bodyMedium" tone="muted">
          No food yet
        </AppText>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
  },
  title: {
    flex: 1,
    gap: space.xs,
  },
  time: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    // A chip's height and insets.
    minHeight: 32,
    borderRadius: radius.sm,
    paddingLeft: space.sm,
    paddingRight: space.lg,
  },
  items: {
    gap: space.xs,
    paddingTop: space.lg,
    borderTopWidth: 1,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space.sm,
  },
  itemName: {
    flex: 1,
  },
});
