import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { muscleGroupsLine } from '@/category-labels';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Input } from '@/components/input';
import { ListGroup, ListRow } from '@/components/list-row';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { tracker } from '@/database';
import { categoryNamed } from '@/new-category';
import { runOrAlert } from '@/run-or-alert';
import { canAddToDraft, splitDrafts, withCategoryAdded, type DraftCategory } from '@/split-draft';
import { categoryOrderLine } from '@/split-labels';
import { space, textInset } from '@/theme';
import { useSplitDraft } from '@/use-split-draft';
import { useTrackerQuery } from '@/use-tracker-query';

// Picks Categories to add to the end of the Split being edited, in the order
// they're tapped: ones it can still take, or new ones by name, so a Split can
// be laid out before any of it is trained. A name the lifter has, whatever
// its capitals, adds that one; another opens New category, for its muscle
// groups, which comes back here. It stays open until Done, so a whole Split
// is one visit. What's added goes in the Split's draft, saved by Save on the
// Split's screen.
export default function ChooseSplitCategoryScreen() {
  const { splitId } = useLocalSearchParams<{ splitId: string }>();
  const router = useRouter();
  const draft = useSplitDraft(splitId);
  const all = useTrackerQuery(() => tracker.getCategories(), []);
  const [newName, setNewName] = useState('');

  function add(category: DraftCategory) {
    return runOrAlert("Couldn't add the category", async () =>
      splitDrafts.change(splitId, editing => withCategoryAdded(editing, category)),
    );
  }

  async function addByName() {
    const named = await categoryNamed(tracker, newName);
    if (!named) return;
    if ('make' in named) {
      // One already waiting in the draft to be made is added again by name.
      const waiting = draft?.categories.find(
        category => !('id' in category) && category.name.toLowerCase() === named.make.toLowerCase(),
      );
      if (waiting) {
        if (!(await add(waiting))) return;
      } else {
        router.navigate({ pathname: '/categories/new', params: { name: named.make, splitId } });
      }
    } else {
      const category = all?.find(({ id }) => id === named.take);
      // Refused, the name stays to fix.
      if (!category || !(await add({ id: category.id, name: category.name }))) return;
    }
    // Ready for the next name.
    setNewName('');
  }

  // Nothing to add to once the Split's screen has gone.
  if (!draft || !all) return null;
  // What's in it so far, and the Categories it can still take. Each one
  // added leaves the list.
  const none = draft.categories.length === 0;
  const added = categoryOrderLine(draft.categories.map(({ name }) => name));
  const addable = all.filter(({ id, name }) => canAddToDraft(draft, { id, name }));

  return (
    <Screen>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Button
              variant="text"
              size="small"
              label="Done"
              onPress={() => router.back()}
              style={styles.done}
            />
          ),
        }}
      />
      {/* What's in it so far, so each tap is seen to land, in order. One line
          from the start, so the first tap doesn't push the list down: the
          newest at its end stays in sight. */}
      <AppText
        variant="titleMedium"
        tone={none ? 'muted' : 'default'}
        numberOfLines={1}
        ellipsizeMode="head"
        style={styles.added}
      >
        {added}
      </AppText>
      <View style={styles.newCategory}>
        <Input
          value={newName}
          onChangeText={setNewName}
          placeholder="New category, e.g. Push"
          accessibilityLabel="New category name"
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={addByName}
          style={styles.name}
        />
        {/* As tall as the box it's paired with. */}
        <Button
          size="large"
          label="Add"
          icon="add"
          disabled={!newName.trim()}
          // Guarded by the button: a double tap adds it once.
          onPress={addByName}
        />
      </View>
      {addable.length > 0 ? (
        <ListGroup>
          {addable.map(category => (
            <ListRow
              key={category.id}
              title={category.name}
              subtitle={muscleGroupsLine(category.muscleGroups)}
              accessibilityLabel={`Add ${category.name}`}
              trailingIcon="add_circle"
              trailingIconTone="primary"
              // Guarded by the row, and by the core: a double tap adds it once.
              onPress={async () => {
                await add({ id: category.id, name: category.name });
              }}
            />
          ))}
        </ListGroup>
      ) : (
        <Note>
          Every category you have is in this split. Type a name to add a new one: starting it
          from Today begins an empty workout in it.
        </Note>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Clear of the bar's edge, where an icon button would bring its own room.
  done: {
    marginRight: space.sm,
  },
  added: {
    paddingHorizontal: textInset,
  },
  newCategory: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  name: {
    flex: 1,
  },
});
