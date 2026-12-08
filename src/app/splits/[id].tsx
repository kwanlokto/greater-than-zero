import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { muscleGroupsLine } from '@/category-labels';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { ListGroup, ListRow } from '@/components/list-row';
import { MoveAndRemoveButtons } from '@/components/move-and-remove-buttons';
import { NameField } from '@/components/name-field';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { Toggle } from '@/components/toggle';
import type { Split, SplitEntry } from '@/core/tracker';
import { tracker } from '@/database';
import { confirmThenRun, runOrAlert } from '@/run-or-alert';
import { useTrackerQuery } from '@/use-tracker-query';

// One Split: its name, whether it's the active one, and its Categories in
// the order they come up, each by name and the muscle groups it trains, which
// a tap opens to change. Every change is saved as it's made.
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
      </Section>
      <Button
        variant={split.entries.length === 0 ? 'filled' : 'outlined'}
        size="large"
        icon="add"
        label="Add category"
        onPress={() =>
          router.push({ pathname: '/splits/choose-category', params: { splitId: id } })
        }
      />
      <Button variant="text" destructive label="Delete split" onPress={confirmDelete} />
    </Screen>
  );
}

type RowProps = {
  split: Split;
  entry: SplitEntry;
  index: number;
};

// A Category at its place in the Split: its name and the muscle groups it
// trains, not its Exercises, as a Split holds Categories; and buttons to move
// it and to take it out. The row opens its muscle groups, to change. No place
// number, as on S43: on a narrow phone it left a long name too little room.
function SplitEntryRow({ split, entry, index }: RowProps) {
  const router = useRouter();
  const { id, name, muscleGroups } = entry.category;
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
      subtitle={muscleGroupsLine(muscleGroups)}
      accessibilityHint="Opens its muscle groups"
      onPress={() => router.navigate({ pathname: '/categories/muscle-groups', params: { id } })}
      trailing={
        <MoveAndRemoveButtons
          name={name}
          index={index}
          isLast={isLast}
          onMove={moveTo}
          onRemove={confirmRemove}
        />
      }
    />
  );
}
