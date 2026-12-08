import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { alertPrompter } from '@/alert-prompter';
import { AppText } from '@/components/app-text';
import { ExerciseBrowser, ExerciseRow } from '@/components/exercise-browser';
import type { EntryToLog, Exercise } from '@/core/tracker';
import { tracker } from '@/database';
import {
  choiceFor,
  chooseExercise,
  chooseFromWorkout,
  chooserGroups,
  leftToAdd,
  type ChoiceParams,
} from '@/exercise-choice';
import { space } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';
import { useWorkoutInProgress } from '@/use-workout-in-progress';
import { stateTitles } from '@/workout-labels';

export default function ChooseExerciseScreen() {
  const params = useLocalSearchParams<ChoiceParams>();
  const choice = choiceFor(params);
  const router = useRouter();
  const workout = useWorkoutInProgress();
  // Choosing for a Category, the Exercises its next Workout starts with
  // already, which are left out (see leftToAdd).
  const { categoryId } = params;
  const inCategory = useTrackerQuery(
    async () =>
      categoryId === undefined
        ? []
        : ((await tracker.getCategoryExercises(categoryId))?.startsWith.exercises ?? []),
    [categoryId],
  );
  // One tap picks one Exercise, even if the lifter taps again while leaving.
  const choosing = useRef(false);

  if (!choice) return null;
  // Drawn once they're known, so none is listed and then taken away.
  if (inCategory === undefined) return null;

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
  const arrangeNext = (found: Exercise[]) => {
    const { toDo, skipped, library } = chooserGroups(inWorkout, found);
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

  return (
    <>
      <Stack.Screen options={{ title: choice.title }} />
      <ExerciseBrowser
        renderExercise={exercise => (
          <ExerciseRow exercise={exercise} icon={choice.icon} onPress={() => choose(exercise)} />
        )}
        // One the library lacks is made without leaving the Workout: New
        // exercise is told what this chooser was opened for, and does it.
        onNewExercise={name =>
          router.navigate({ pathname: '/exercises/new', params: { name, ...choice.params } })
        }
        arrange={
          params.nextIn !== undefined
            ? arrangeNext
            : categoryId !== undefined
              ? found => ({ above: null, library: leftToAdd(found, inCategory) })
              : undefined
        }
      />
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
