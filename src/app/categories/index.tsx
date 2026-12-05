import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { IconButton } from '@/components/icon-button';
import { Input } from '@/components/input';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import type { Category } from '@/core/tracker';
import { tracker } from '@/database';
import { confirmThenRun, runOrAlert } from '@/run-or-alert';
import { space } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';

// Every Category, to rename or delete. They're made where they're used: by
// naming a Workout.
export default function CategoriesScreen() {
  const categories = useTrackerQuery(() => tracker.getCategories(), []);

  return (
    <Screen>
      {categories?.length === 0 && (
        <EmptyState
          icon="sell"
          title="No categories yet"
          message="Give a workout a category, such as Push, by tapping its title. Repeating it keeps the category, and a rotation puts categories in order."
        />
      )}
      {categories && categories.length > 0 && (
        <Note>
          {"Renaming a category renames it on every workout in it. A new name is saved when you're done typing."}
        </Note>
      )}
      {categories?.map(category => (
        <CategoryRow key={category.id} category={category} />
      ))}
    </Screen>
  );
}

// One Category: its name in a box on the screen, like any other form's, to
// change, and a button beside it to delete it.
function CategoryRow({ category }: { category: Category }) {
  const [name, setName] = useState(category.name);

  // A name that's refused, blank or another Category's, is put back.
  async function rename() {
    if (name === category.name) return;
    const renamed = await runOrAlert("Couldn't rename the category", () =>
      tracker.renameCategory(category.id, name),
    );
    if (!renamed) setName(category.name);
  }

  const confirmDelete = () =>
    confirmThenRun(
      {
        title: `Delete ${category.name}?`,
        message: 'Its workouts stay in History, without a category. It leaves any rotation.',
        decline: 'Cancel',
        accept: 'Delete',
        destructive: true,
      },
      "Couldn't delete the category",
      () => tracker.deleteCategory(category.id),
    );

  return (
    <View style={styles.category}>
      <Input
        value={name}
        onChangeText={setName}
        onEndEditing={rename}
        autoCapitalize="words"
        returnKeyType="done"
        accessibilityLabel={`Name of ${category.name}`}
        strong
        style={styles.name}
      />
      {/* Plain, not red: the question that follows is where the warning goes. */}
      <IconButton
        icon="delete"
        label={`Delete ${category.name}`}
        tone="muted"
        onPress={confirmDelete}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // The button's icon lines up with the screen's content edge.
  category: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginRight: -space.md,
  },
  name: {
    flex: 1,
  },
});
