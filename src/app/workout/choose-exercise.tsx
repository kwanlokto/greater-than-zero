import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { alertPrompter } from '@/alert-prompter';
import { AppText } from '@/components/app-text';
import { ExerciseBrowser, ExerciseRow } from '@/components/exercise-browser';
import { Divider } from '@/components/list-row';
import type { EntryToLog, Exercise } from '@/core/tracker';
import { tracker } from '@/database';
import {
  choiceFor,
  chooseExercise,
  chooseFromWorkout,
  type ChoiceParams,
} from '@/exercise-choice';
import { space } from '@/theme';
import { useWorkoutInProgress } from '@/use-workout-in-progress';

export default function ChooseExerciseScreen() {
  const params = useLocalSearchParams<ChoiceParams>();
  const choice = choiceFor(params);
  const router = useRouter();
  const workout = useWorkoutInProgress();
  // One tap picks one Exercise, even if the lifter taps again while leaving.
  const choosing = useRef(false);

  if (!choice) return null;

  async function pick(choose: () => Promise<'placed' | 'refused'>) {
    if (choosing.current) return;
    choosing.current = true;
    if ((await choose()) === 'placed') router.back();
    else choosing.current = false;
  }

  const choose = (exercise: Exercise) =>
    pick(() => chooseExercise(tracker, alertPrompter, choice, exercise));
  const chooseEntry = (entry: EntryToLog) =>
    pick(() => chooseFromWorkout(tracker, alertPrompter, entry));

  // Choosing what's next in the Workout in progress, its own Exercises still
  // to do and those skipped come first, as the search finds them. The library
  // lists the rest but the current one, so picking one there adds another
  // Exercise.
  const inWorkout =
    params.nextIn !== undefined && workout?.id === params.nextIn ? workout.entries : [];
  const arrange = (found: Exercise[]) => {
    const isFound = (entry: EntryToLog) => found.some(({ id }) => id === entry.exercise.id);
    const toDo = inWorkout.filter(entry => entry.state === 'to do' && isFound(entry));
    const skipped = inWorkout.filter(entry => entry.state === 'skipped' && isFound(entry));
    const current = inWorkout.filter(entry => entry.state === 'current');
    const listed = [...toDo, ...skipped, ...current].map(entry => entry.exercise.id);
    const library = found.filter(exercise => !listed.includes(exercise.id));
    const above =
      toDo.length + skipped.length === 0 ? null : (
        <View>
          <EntryGroup title="To do" entries={toDo} onPress={chooseEntry} />
          <EntryGroup title="Skipped" entries={skipped} onPress={chooseEntry} />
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
        arrange={params.nextIn !== undefined ? arrange : undefined}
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
      {entries.map((entry, index) => (
        <View key={entry.id}>
          {index > 0 && <Divider />}
          <ExerciseRow
            exercise={entry.exercise}
            icon="arrow-forward-circle-outline"
            onPress={() => onPress(entry)}
          />
        </View>
      ))}
    </>
  );
}

function GroupTitle({ title }: { title: string }) {
  return (
    <AppText accessibilityRole="header" variant="overline" tone="muted" style={styles.title}>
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
