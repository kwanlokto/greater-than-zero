import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { muscleGroupsLine } from '@/category-labels';
import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';
import { Input } from '@/components/input';
import { ListGroup, ListRow } from '@/components/list-row';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import type { CategoryChoice } from '@/core/tracker';
import { tracker } from '@/database';
import { categoryNamed } from '@/new-category';
import { runOrAlert } from '@/run-or-alert';
import { space } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';

// Chooses the Category of a Workout, in progress or finished: one there
// already, a new one typed in, or none. A repeat of the Workout stays in it.
// A name the lifter has, whatever its capitals, picks that one; another opens
// New category, for its muscle groups. Each Category's muscle groups are
// changed from its edit button, as one in no Split has no other place.
export default function ChooseWorkoutCategoryScreen() {
  const { workoutId } = useLocalSearchParams<{ workoutId: string }>();
  const router = useRouter();
  const categories = useTrackerQuery(() => tracker.getCategories(), []);
  // Null once there's no such Workout.
  const workout = useTrackerQuery(
    async () => (await tracker.getWorkout(workoutId)) ?? null,
    [workoutId],
  );
  const [newName, setNewName] = useState('');

  async function choose(choice: CategoryChoice) {
    const chosen = await runOrAlert("Couldn't change the category", () =>
      tracker.setWorkoutCategory(workoutId, choice),
    );
    if (chosen) router.back();
  }

  async function chooseByName() {
    const named = await categoryNamed(tracker, newName);
    if (!named) return;
    if ('take' in named) await choose({ id: named.take });
    else router.navigate({ pathname: '/categories/new', params: { name: named.make, workoutId } });
  }

  if (!categories || workout === undefined) return null;

  return (
    <Screen>
      <Note>
        A category names a kind of workout, such as Push. Repeating this workout keeps it, and a
        split puts categories in order.
      </Note>
      <View style={styles.newCategory}>
        <Input
          value={newName}
          onChangeText={setNewName}
          placeholder="New category"
          accessibilityLabel="New category name"
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={chooseByName}
          style={styles.name}
        />
        {/* As tall as the box it's paired with. */}
        <Button
          size="large"
          label="Add"
          icon="add"
          disabled={!newName.trim()}
          // Guarded by the button: a double tap adds it once.
          onPress={chooseByName}
        />
      </View>
      <ListGroup>
        {categories.map(category => (
          <ListRow
            key={category.id}
            title={category.name}
            subtitle={muscleGroupsLine(category.muscleGroups)}
            selected={workout?.categoryId === category.id}
            accessibilityHint="Puts this workout in this category"
            onPress={() => choose({ id: category.id })}
            action={
              <IconButton
                icon="edit"
                label={`Change ${category.name}'s muscle groups`}
                onPress={() =>
                  router.navigate({
                    pathname: '/categories/muscle-groups',
                    params: { id: category.id },
                  })
                }
              />
            }
          />
        ))}
        <ListRow
          title="No category"
          selected={workout?.categoryId === null}
          onPress={() => choose(null)}
        />
      </ListGroup>
    </Screen>
  );
}

const styles = StyleSheet.create({
  newCategory: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  name: {
    flex: 1,
  },
});
