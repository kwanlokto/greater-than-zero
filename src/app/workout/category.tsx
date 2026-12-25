import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { alertPrompter } from '@/alert-prompter';
import { muscleGroupsLine } from '@/category-labels';
import { Button } from '@/components/button';
import { IconButton } from '@/components/icon-button';
import { Input } from '@/components/input';
import { ListGroup, ListRow } from '@/components/list-row';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { tracker } from '@/database';
import { nameWorkout } from '@/name-workout';
import { categoryNamed } from '@/new-category';
import { space } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';

// Chooses the Category of a Workout whose Category can change (see
// canChangeCategory), opened from its title: one there already, a new one
// typed in, or none, to take a name off again. A repeat of the Workout stays
// in it.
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
  // Whether "No category" is a choice: only for a Workout that's in one. Kept
  // as it was when the screen opened, so the row doesn't come or go as the
  // screen closes.
  const [offersNone, setOffersNone] = useState<boolean>();
  if (workout && offersNone === undefined) setOffersNone(workout.categoryId !== null);

  async function choose(categoryId: string | null) {
    if (workout) await nameWorkout(tracker, alertPrompter, workout, categoryId, router.back);
  }

  async function chooseByName() {
    const named = await categoryNamed(tracker, newName);
    if (!named) return;
    if ('take' in named) await choose(named.take);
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
            onPress={() => choose(category.id)}
            action={
              <IconButton
                icon="edit"
                label={`Change ${category.name}'s muscle groups`}
                tone="muted"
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
        {offersNone && (
          <ListRow
            title="No category"
            // One of the choices, as the Categories above it are.
            selected={false}
            accessibilityHint="Takes this workout out of its category"
            onPress={() => choose(null)}
          />
        )}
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
