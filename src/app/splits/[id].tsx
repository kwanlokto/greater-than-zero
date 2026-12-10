import { Stack, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { alertPrompter } from '@/alert-prompter';
import { muscleGroupsLine } from '@/category-labels';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Input } from '@/components/input';
import { ListGroup, ListRow } from '@/components/list-row';
import { MoveAndRemoveButtons } from '@/components/move-and-remove-buttons';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { Toggle } from '@/components/toggle';
import type { Category } from '@/core/tracker';
import { tracker } from '@/database';
import { confirmThenRun } from '@/run-or-alert';
import {
  draftCategoryKey,
  draftOf,
  isChanged,
  mayLeaveDraft,
  saveSplitDraft,
  splitDrafts,
  withCategoryMoved,
  withCategoryRemoved,
  type DraftCategory,
  type SplitDraft,
} from '@/split-draft';
import { space } from '@/theme';
import { useSplitDraft } from '@/use-split-draft';
import { useTrackerQuery } from '@/use-tracker-query';

// One Split: its name, whether it's the active one, and its Categories in
// the order they come up, each by name and the muscle groups it trains, which
// a tap opens to change. Changes wait in a draft (see SplitDraft) until Save,
// which writes them all and goes back; leaving without it asks before they're
// lost.
export default function SplitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  // Null once there's no such Split, e.g. after it's deleted. Every Category,
  // for the muscle groups of those in the draft, which change on S45.
  const read = useTrackerQuery(async () => {
    const [split, categories] = await Promise.all([tracker.getSplit(id), tracker.getCategories()]);
    return { split: split ?? null, categories };
  }, [id]);
  const split = read?.split;
  const draft = useSplitDraft(id);
  // Once saved or deleted, leaving loses nothing, so it doesn't ask.
  const [leaving, setLeaving] = useState(false);

  // The draft starts as the Split is saved, and goes with the screen.
  useEffect(() => {
    if (split && !splitDrafts.get(id)) splitDrafts.open(id, draftOf(split));
  }, [id, split]);
  useEffect(() => () => splitDrafts.close(id), [id]);

  const changed = !leaving && !!split && !!draft && isChanged(draft, split);
  // The bar's arrow and the phone's back both ask first.
  usePreventRemove(changed, ({ data }) => {
    if (!split || !draft) return;
    void mayLeaveDraft(alertPrompter, split, draft).then(go => {
      if (go) navigation.dispatch(data.action);
    });
  });
  // After the prevention above has been lifted.
  useEffect(() => {
    if (leaving) router.back();
  }, [leaving, router]);

  if (split === undefined || !read) return null;
  if (split === null) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Split' }} />
        <EmptyState icon="delete" title="This split was deleted." />
      </Screen>
    );
  }
  if (!draft) return null;

  const change = (edit: (editing: SplitDraft) => SplitDraft) => splitDrafts.change(id, edit);

  const save = async () => {
    await saveSplitDraft(tracker, alertPrompter, split, draft, () => setLeaving(true));
  };

  // Deleting goes at once, whatever is unsaved.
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
    if (done) setLeaving(true);
  };

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: split.name,
          headerRight: () => (
            <Button
              variant="text"
              size="small"
              label="Save"
              accessibilityLabel="Save split"
              onPress={save}
              style={styles.save}
            />
          ),
        }}
      />
      <Input
        label="Name"
        value={draft.name}
        onChangeText={name => change(editing => ({ ...editing, name }))}
        autoCapitalize="words"
        returnKeyType="done"
        accessibilityLabel="Split name"
        strong
      />
      <ListGroup>
        <ListRow
          title="Active"
          subtitle="Today shows what's next up in it"
          trailing={
            <Toggle
              accessibilityLabel="Active split"
              value={draft.isActive}
              onValueChange={isActive => change(editing => ({ ...editing, isActive }))}
            />
          }
        />
      </ListGroup>
      <Section title="Categories, in order">
        {draft.categories.length === 0 ? (
          <Card>
            <EmptyState
              icon="list"
              title="No categories yet"
              message="Add them in the order you do them."
            />
          </Card>
        ) : (
          <ListGroup>
            {draft.categories.map((category, index) => (
              <SplitCategoryRow
                key={draftCategoryKey(category)}
                category={category}
                categories={read.categories}
                index={index}
                isLast={index === draft.categories.length - 1}
                onMove={toIndex => change(editing => withCategoryMoved(editing, index, toIndex))}
                onRemove={() => change(editing => withCategoryRemoved(editing, index))}
              />
            ))}
          </ListGroup>
        )}
      </Section>
      <Button
        variant={draft.categories.length === 0 ? 'filled' : 'outlined'}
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
  category: DraftCategory;
  // Every Category the lifter has, for the muscle groups of this one.
  categories: Category[];
  index: number;
  isLast: boolean;
  onMove: (toIndex: number) => void;
  onRemove: () => void;
};

// A Category at its place in the Split: its name and the muscle groups it
// trains, not its Exercises, as a Split holds Categories; and buttons to move
// it and to take it out, without asking, as nothing is lost until Save. A
// Category the lifter has opens its muscle groups, to change; a new one isn't
// made until Save, so it has none to open. No place number, as on S43: on a
// narrow phone it left a long name too little room.
function SplitCategoryRow({ category, categories, index, isLast, onMove, onRemove }: RowProps) {
  const router = useRouter();
  const groups =
    'id' in category
      ? (categories.find(({ id }) => id === category.id)?.muscleGroups ?? [])
      : category.muscleGroups;
  const open =
    'id' in category
      ? () =>
          router.navigate({ pathname: '/categories/muscle-groups', params: { id: category.id } })
      : undefined;

  return (
    <ListRow
      title={category.name}
      subtitle={muscleGroupsLine(groups)}
      accessibilityHint={open && 'Opens its muscle groups'}
      onPress={open}
      trailing={
        <MoveAndRemoveButtons
          name={category.name}
          index={index}
          isLast={isLast}
          onMove={onMove}
          onRemove={onRemove}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  // Clear of the bar's edge, where an icon button would bring its own room.
  save: {
    marginRight: space.sm,
  },
});
