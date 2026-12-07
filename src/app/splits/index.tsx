import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { Fab } from '@/components/fab';
import { ListGroup, ListRow } from '@/components/list-row';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { tracker } from '@/database';
import { describeCategoryOrder } from '@/split-labels';
import { radius, space, useAppTheme } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';

export default function SplitsScreen() {
  const router = useRouter();
  const splits = useTrackerQuery(() => tracker.getSplits(), []);

  return (
    <Screen fab={<Fab label="New split" onPress={() => router.push('/splits/new')} />}>
      {splits && splits.length === 0 && (
        <EmptyState
          icon="repeat"
          title="No splits yet"
          message="A split runs your categories in turn, e.g. Push → Pull → Legs, so Today knows what's next. Start from one of Notch's, or make your own."
        />
      )}
      {splits && splits.length > 0 && (
        <>
          <Note>The active split decides what's next up on Today.</Note>
          <ListGroup>
            {splits.map(split => (
              <ListRow
                key={split.id}
                title={split.name}
                subtitle={describeCategoryOrder(split)}
                trailing={split.isActive ? <ActiveBadge /> : undefined}
                onPress={() =>
                  router.push({ pathname: '/splits/[id]', params: { id: split.id } })
                }
              />
            ))}
          </ListGroup>
        </>
      )}
    </Screen>
  );
}

function ActiveBadge() {
  const { colors } = useAppTheme();

  return (
    <View style={[styles.badge, { backgroundColor: colors.secondaryContainer }]}>
      <AppText variant="labelLarge" style={{ color: colors.onSecondaryContainer }}>
        Active
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: radius.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
});
