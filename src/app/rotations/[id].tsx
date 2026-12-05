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
import type { Rotation, RotationEntry } from '@/core/tracker';
import { tracker } from '@/database';
import { confirmThenRun, runOrAlert } from '@/run-or-alert';
import { space, useAppTheme } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';

// One Rotation: its name, whether it's the active one, and its Categories in
// the order they come up. Every change is saved as it's made.
export default function RotationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  // Null once there's no such Rotation, e.g. after it's deleted.
  const rotation = useTrackerQuery(async () => (await tracker.getRotation(id)) ?? null, [id]);

  if (rotation === undefined) return null;
  if (rotation === null) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Rotation' }} />
        <EmptyState icon="delete" title="This rotation was deleted." />
      </Screen>
    );
  }

  // Only one Rotation is active, so turning this one on turns any other off.
  const setActive = async (active: boolean) => {
    await runOrAlert("Couldn't change the active rotation", () =>
      tracker.setActiveRotation(active ? id : null),
    );
  };

  const confirmDelete = async () => {
    const done = await confirmThenRun(
      {
        title: `Delete ${rotation.name}?`,
        message: 'Its categories stay, and past workouts are kept.',
        decline: 'Cancel',
        accept: 'Delete',
        destructive: true,
      },
      "Couldn't delete the rotation",
      () => tracker.deleteRotation(id),
    );
    if (done) router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: rotation.name }} />
      <NameField
        name={rotation.name}
        accessibilityLabel="Rotation name"
        failureTitle="Couldn't rename the rotation"
        rename={name => tracker.renameRotation(id, name)}
      />
      <ListGroup>
        <ListRow
          title="Active"
          subtitle="Today shows what's next up in it"
          trailing={
            <Toggle
              accessibilityLabel="Active rotation"
              value={rotation.isActive}
              onValueChange={setActive}
            />
          }
        />
      </ListGroup>
      <Section title="Categories, in order">
        {rotation.entries.length === 0 ? (
          <Card>
            <EmptyState
              icon="list"
              title="No categories yet"
              message="Add them in the order you do them."
            />
          </Card>
        ) : (
          <ListGroup>
            {rotation.entries.map((entry, index) => (
              <RotationEntryRow key={entry.id} rotation={rotation} entry={entry} index={index} />
            ))}
          </ListGroup>
        )}
        <Button
          variant={rotation.entries.length === 0 ? 'filled' : 'outlined'}
          size="large"
          icon="add"
          label="Add category"
          onPress={() =>
            router.push({ pathname: '/rotations/choose-category', params: { rotationId: id } })
          }
          style={styles.add}
        />
      </Section>
      <Button variant="text" destructive label="Delete rotation" onPress={confirmDelete} />
    </Screen>
  );
}

type RowProps = {
  rotation: Rotation;
  entry: RotationEntry;
  index: number;
};

// A Category at its place in the Rotation, with buttons to move it and to
// take it out.
function RotationEntryRow({ rotation, entry, index }: RowProps) {
  const { colors } = useAppTheme();
  const { name } = entry.category;
  const isLast = index === rotation.entries.length - 1;

  const moveTo = (toIndex: number) =>
    runOrAlert("Couldn't move the category", () =>
      tracker.moveCategoryInRotation(entry.id, toIndex),
    );

  const confirmRemove = async () => {
    await confirmThenRun(
      {
        title: `Remove ${name} from ${rotation.name}?`,
        message: 'The category itself stays, with its workouts.',
        decline: 'Cancel',
        accept: 'Remove',
        destructive: true,
      },
      "Couldn't remove the category",
      () => tracker.removeCategoryFromRotation(entry.id),
    );
  };

  return (
    <ListRow
      title={name}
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
