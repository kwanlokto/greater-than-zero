import { FlatList } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { ListRow } from '@/components/list-row';
import { useBottomInset } from '@/components/screen';
import { formatWeight } from '@/core/tracker';
import { tracker } from '@/database';
import { formatLocalDateWithWeekday } from '@/dates';
import { space, useAppTheme } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';

// Every Weigh-in, the latest first: the body-weight trend's values as a list.
export default function WeighInsScreen() {
  const { colors } = useAppTheme();
  const bottomInset = useBottomInset();
  const trend = useTrackerQuery(() => tracker.getBodyWeightTrend(), []);

  return (
    <FlatList
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={{ paddingBottom: space.xl + bottomInset }}
      data={trend ? [...trend.points].reverse() : []}
      keyExtractor={point => point.localDate}
      renderItem={({ item }) => (
        <ListRow
          title={formatLocalDateWithWeekday(item.localDate)}
          value={trend ? formatWeight({ value: item.displayValue, unit: trend.unit }) : ''}
        />
      )}
      ListEmptyComponent={trend && <EmptyState icon="monitor_weight" title="No weigh-ins yet." />}
    />
  );
}
