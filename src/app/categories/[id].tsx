import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { Fab } from '@/components/fab';
import { IconButton } from '@/components/icon-button';
import { ListGroup, ListRow } from '@/components/list-row';
import { Note } from '@/components/note';
import { PlaceBadge } from '@/components/place-badge';
import { Screen } from '@/components/screen';
import type { Exercise } from '@/core/tracker';
import { tracker } from '@/database';
import { runOrAlert } from '@/run-or-alert';
import { startsWithSource } from '@/split-labels';
import { space } from '@/theme';
import { useToday } from '@/use-today';
import { useTrackerQuery } from '@/use-tracker-query';

// The Exercises a Category's next Workout starts with, to change: in order,
// each to move, swap or take out, and more to add. It opens on what starting
// the Category would bring now, and the first change makes that list the
// lifter's own. Every change is saved as it's made.
export default function CategoryExercisesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  // Null once there's no such Category, e.g. after it's deleted.
  const category = useTrackerQuery(
    async () => (await tracker.getCategoryExercises(id)) ?? null,
    [id],
  );
  const today = useToday();

  if (category === undefined) return null;
  if (category === null) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Category' }} />
        <EmptyState icon="delete" title="This category was deleted." />
      </Screen>
    );
  }

  const { name, startsWith } = category;
  // navigate, not push, so a double tap opens the chooser once.
  const add = () =>
    router.navigate({ pathname: '/workout/choose-exercise', params: { categoryId: id } });

  return (
    <Screen fab={<Fab label="Add exercise" onPress={add} />}>
      <Stack.Screen options={{ title: name }} />
      {startsWith.exercises.length === 0 ? (
        <EmptyState
          icon="list"
          title="Starts empty"
          message={`Add exercises and your next ${name} workout starts with them.`}
        />
      ) : (
        <>
          <Note>
            Your next {name} workout starts with these, each with its sets from last time. Tap
            one to swap it.
          </Note>
          <ListGroup>
            {startsWith.exercises.map((exercise, index) => (
              <ExerciseRow
                key={exercise.id}
                categoryId={id}
                exercise={exercise}
                index={index}
                isLast={index === startsWith.exercises.length - 1}
              />
            ))}
          </ListGroup>
          {/* Under the list, as it changes with the first change: nothing
              above what's being pressed moves. */}
          <Note small>{startsWithSource(startsWith, today)}</Note>
        </>
      )}
    </Screen>
  );
}

type RowProps = {
  categoryId: string;
  exercise: Exercise;
  index: number;
  isLast: boolean;
};

// An Exercise at its place, swapped for another when tapped, with buttons to
// move it and to take it out. Taking one out asks nothing: adding it back is
// as quick.
function ExerciseRow({ categoryId, exercise, index, isLast }: RowProps) {
  const router = useRouter();
  const { name } = exercise;

  const moveTo = (toIndex: number) =>
    runOrAlert("Couldn't move the exercise", () =>
      tracker.moveExerciseInCategory(categoryId, exercise.id, toIndex),
    );
  const remove = () =>
    runOrAlert("Couldn't remove the exercise", () =>
      tracker.removeExerciseFromCategory(categoryId, exercise.id),
    );

  return (
    <ListRow
      title={name}
      accessibilityHint="Swaps it for another exercise"
      // navigate, not push, so a double tap opens the chooser once.
      onPress={() =>
        router.navigate({
          pathname: '/workout/choose-exercise',
          params: { categoryId, swapExerciseId: exercise.id },
        })
      }
      leading={<PlaceBadge place={index + 1} />}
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
          <IconButton icon="delete" label={`Remove ${name}`} tone="muted" onPress={remove} />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  // The last button's touch area runs to the row's edge.
  buttons: {
    flexDirection: 'row',
    marginRight: -space.md,
  },
});
