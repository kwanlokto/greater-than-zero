import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { alertPrompter } from '@/alert-prompter';
import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { ExerciseBrowser, ExerciseRow } from '@/components/exercise-browser';
import type { EntryToLog, Exercise, MuscleGroup } from '@/core/tracker';
import { tracker } from '@/database';
import {
  categoryChoices,
  choiceFor,
  chooseExercise,
  chooseFromWorkout,
  chooserGroups,
  type ChoiceParams,
} from '@/exercise-choice';
import { space } from '@/theme';
import { useAllLoaded, useTrackerQuery } from '@/use-tracker-query';
import { useWorkoutInProgress } from '@/use-workout-in-progress';
import { stateTitles } from '@/workout-labels';

export default function ChooseExerciseScreen() {
  const params = useLocalSearchParams<ChoiceParams>();
  const choice = choiceFor(params);
  const router = useRouter();
  const workout = useWorkoutInProgress();
  // Choosing for a Category, it with the Exercises its next Workout starts
  // with already, which are left out (see categoryChoices). Null when
  // choosing for a Workout, or once the Category is deleted.
  const { categoryId } = params;
  const category = useTrackerQuery(
    async () =>
      categoryId === undefined ? null : ((await tracker.getCategoryExercises(categoryId)) ?? null),
    [categoryId],
  );
  // The Category whose muscle groups the list starts narrowed to: the one
  // chosen for, or the Workout's. Null for a Workout in no Category.
  const choosingFor = choice?.choosingFor;
  const narrowTo = useTrackerQuery(
    async () => (choosingFor ? tracker.getNarrowingCategory(choosingFor) : null),
    [JSON.stringify(choosingFor)],
  );
  // Listed once they're known, so none is listed and then taken away, and the
  // chips are the Category's from the start.
  const ready = useAllLoaded(categoryId === undefined ? [narrowTo] : [category, narrowTo]);
  // One tap picks one Exercise, even if the lifter taps again while leaving.
  const choosing = useRef(false);

  if (!choice) return null;

  async function pick(run: () => Promise<'placed' | 'refused'>) {
    if (choosing.current) return;
    choosing.current = true;
    if ((await run()) === 'placed') router.back();
    else choosing.current = false;
  }

  const choose = (exercise: Exercise) =>
    pick(() => chooseExercise(tracker, alertPrompter, choice, exercise));
  const chooseEntry = (entry: EntryToLog) =>
    pick(() => chooseFromWorkout(tracker, alertPrompter, entry));

  // Choosing what's next in the Workout in progress, its own Exercises come
  // first (see chooserGroups).
  const inWorkout =
    params.nextIn !== undefined && workout?.id === params.nextIn ? workout.entries : [];
  const arrangeNext = (found: Exercise[], searched: Exercise[]) => {
    const { toDo, skipped, library } = chooserGroups(inWorkout, found, searched);
    const above =
      toDo.length + skipped.length === 0 ? null : (
        <View>
          <EntryGroup title={stateTitles['to do']} entries={toDo} onPress={chooseEntry} />
          <EntryGroup title={stateTitles.skipped} entries={skipped} onPress={chooseEntry} />
          {library.length > 0 && <GroupTitle title="All exercises" />}
        </View>
      );
    return { above, library };
  };

  // Choosing for a Category, the Exercises it starts with already are left
  // out, and named when they're all the search found (see categoryChoices).
  const arrangeForCategory = (found: Exercise[]) => {
    const inCategory = category?.startsWith.exercises ?? [];
    const { library, alreadyThere } = categoryChoices(found, inCategory);
    const above =
      category && alreadyThere.length > 0 ? (
        <EmptyState
          icon="search"
          title={`Already in ${category.name}`}
          message={alreadyThere.map(({ name }) => name).join(', ')}
        />
      ) : null;
    return { above, library };
  };

  return (
    <>
      <Stack.Screen options={{ title: choice.title }} />
      {ready && (
        <ExerciseBrowser
          renderExercise={exercise => (
            <ExerciseRow exercise={exercise} icon={choice.icon} onPress={() => choose(exercise)} />
          )}
          narrowTo={narrowTo}
          // One the library lacks is made without leaving the Workout: New
          // exercise is told what this chooser was opened for, and does it,
          // starting with the muscle group the list is narrowed to, if one.
          onNewExercise={(name, muscleGroup?: MuscleGroup) =>
            router.navigate({
              pathname: '/exercises/new',
              params: { name, ...(muscleGroup && { muscleGroup }), ...choice.params },
            })
          }
          arrange={
            categoryId !== undefined
              ? arrangeForCategory
              : params.nextIn !== undefined
                ? arrangeNext
                : undefined
          }
        />
      )}
    </>
  );
}

type EntryGroupProps = {
  title: string;
  entries: EntryToLog[];
  onPress: (entry: EntryToLog) => void;
};

// Some of the Workout's own Exercises, in its order, each done now when tapped.
function EntryGroup({ title, entries, onPress }: EntryGroupProps) {
  if (entries.length === 0) return null;
  return (
    <>
      <GroupTitle title={title} />
      {entries.map(entry => (
        <ExerciseRow
          key={entry.id}
          exercise={entry.exercise}
          icon="arrow_circle_right"
          onPress={() => onPress(entry)}
        />
      ))}
    </>
  );
}

function GroupTitle({ title }: { title: string }) {
  return (
    <AppText accessibilityRole="header" variant="titleSmall" tone="muted" style={styles.title}>
      {title}
    </AppText>
  );
}

const styles = StyleSheet.create({
  title: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.xs,
  },
});
