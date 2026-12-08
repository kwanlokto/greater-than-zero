import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { IconButton } from '@/components/icon-button';
import { ListGroup, ListRow } from '@/components/list-row';
import { NameField } from '@/components/name-field';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { Toggle } from '@/components/toggle';
import type { SplitEntry, SplitToShow, StartsWith } from '@/core/tracker';
import { tracker } from '@/database';
import { confirmThenRun, runOrAlert } from '@/run-or-alert';
import { startsWithLine } from '@/split-labels';
import { space, useAppTheme } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';

// One Split: its name, whether it's the active one, and its Categories in
// the order they come up, each with what starting it brings. Every change is
// saved as it's made.
export default function SplitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  // Null once there's no such Split, e.g. after it's deleted.
  const split = useTrackerQuery(async () => (await tracker.getSplit(id)) ?? null, [id]);

  if (split === undefined) return null;
  if (split === null) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Split' }} />
        <EmptyState icon="delete" title="This split was deleted." />
      </Screen>
    );
  }

  // Only one Split is active, so turning this one on turns any other off.
  const setActive = async (active: boolean) => {
    await runOrAlert("Couldn't change the active split", () =>
      tracker.setActiveSplit(active ? id : null),
    );
  };

  const confirmDelete = async () => {
    const done = await confirmThenRun(
      {
        title: `Delete ${split.name}?`,
        message: 'Its categories stay, and past workouts are kept.',
        decline: 'Cancel',
        accept: 'Delete',
        destructive: true,
      },
      "Couldn't delete the split",
      () => tracker.deleteSplit(id),
    );
    if (done) router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: split.name }} />
      <NameField
        name={split.name}
        accessibilityLabel="Split name"
        failureTitle="Couldn't rename the split"
        rename={name => tracker.renameSplit(id, name)}
      />
      <ListGroup>
        <ListRow
          title="Active"
          subtitle="Today shows what's next up in it"
          trailing={
            <Toggle
              accessibilityLabel="Active split"
              value={split.isActive}
              onValueChange={setActive}
            />
          }
        />
      </ListGroup>
      <Section title="Categories, in order">
        {split.entries.length === 0 ? (
          <Card>
            <EmptyState
              icon="list"
              title="No categories yet"
              message="Add them in the order you do them."
            />
          </Card>
        ) : (
          <ListGroup>
            {split.entries.map((entry, index) => (
              <SplitEntryRow key={entry.id} split={split} entry={entry} index={index} />
            ))}
          </ListGroup>
        )}
        <Button
          variant={split.entries.length === 0 ? 'filled' : 'outlined'}
          size="large"
          icon="add"
          label="Add category"
          onPress={() =>
            router.push({ pathname: '/splits/choose-category', params: { splitId: id } })
          }
          style={styles.add}
        />
      </Section>
      <Button variant="text" destructive label="Delete split" onPress={confirmDelete} />
    </Screen>
  );
}

type RowProps = {
  split: SplitToShow;
  entry: SplitEntry & { startsWith: StartsWith };
  index: number;
};

// A Category at its place in the Split, with what starting it brings under
// its name, and buttons to move it and to take it out.
function SplitEntryRow({ split, entry, index }: RowProps) {
  const { colors } = useAppTheme();
  const { name } = entry.category;
  const isLast = index === split.entries.length - 1;

  const moveTo = (toIndex: number) =>
    runOrAlert("Couldn't move the category", () =>
      tracker.moveCategoryInSplit(entry.id, toIndex),
    );

  const confirmRemove = async () => {
    await confirmThenRun(
      {
        title: `Remove ${name} from ${split.name}?`,
        message: 'The category itself stays, with its workouts.',
        decline: 'Cancel',
        accept: 'Remove',
        destructive: true,
      },
      "Couldn't remove the category",
      () => tracker.removeCategoryFromSplit(entry.id),
    );
  };

  return (
    <ListRow
      title={name}
      // At the list's own size, up to two lines: shrunk to fit one, a long
      // list was too small to read.
      subtitle={startsWithLine(entry.startsWith)}
      leading={
        <View style={[styles.place, { backgroundColor: colors.secondaryContainer }]}>
          <AppText variant="labelLarge" style={{ color: colors.onSecondaryContainer }}>
            {index + 1}
          </AppText>
        </View>
      }
      trailing={
        <View style={styles.buttons}>
          <IconButton
            icon="arrow_upward"
            label={`Move ${name} up`}
            tone="muted"
            disabled={index === 0}
            onPress={() => moveTo(index - 1)}
          />
          <IconButton
            icon="arrow_downward"
            label={`Move ${name} down`}
            tone="muted"
            disabled={isLast}
            onPress={() => moveTo(index + 1)}
          />
          {/* Plain, not red: the question that follows is where the warning goes. */}
          <IconButton
            icon="delete"
            label={`Remove ${name}`}
            tone="muted"
            onPress={confirmRemove}
          />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  add: {
    marginTop: space.sm,
  },
  place: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The last button's touch area runs to the row's edge.
  buttons: {
    flexDirection: 'row',
    marginRight: -space.md,
  },
});
