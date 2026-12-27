import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { FirstLineIcon } from '@/components/first-line-icon';
import { ListGroup, ListRow } from '@/components/list-row';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import type { UsualLength, Workout } from '@/core/tracker';
import { tracker } from '@/database';
import { runOrAlert } from '@/run-or-alert';
import { space, useAppTheme } from '@/theme';
import { useToday } from '@/use-today';
import { useAllLoaded, useTrackerQuery } from '@/use-tracker-query';
import {
  exerciseLines,
  firstLines,
  lastDone,
  usuallyTakes,
  withUsualLength,
  workoutName,
} from '@/workout-labels';

// How many earlier Workouts each "Show more" adds.
const earlierPage = 20;

// These Workouts, with their Usual lengths by ID, read together so a row
// never gains its length after it's drawn.
async function withUsualLengths<T extends { workouts: Workout[] }>(read: Promise<T>) {
  const found = await read;
  const usualLengths = await tracker.getUsualLengths(found.workouts.map(({ id }) => id));
  return { ...found, usualLengths };
}

// Picks a Workout to do again: from every kind done before, or, opened from
// the Next up card, from one Category's own.
export default function RepeatWorkoutScreen() {
  const { categoryId } = useLocalSearchParams<{ categoryId?: string }>();
  return categoryId === undefined ? (
    <EveryKind />
  ) : (
    <InCategory categoryId={categoryId} />
  );
}

// One of each kind done before, the latest of it, the most recently done
// first. Tapping one starts today's Workout from it, with what was logged
// then planned, and opens it. Every other finished Workout is under "Show
// earlier workouts", so any of them can be started without knowing its date.
function EveryKind() {
  const repeat = useRepeat();
  const today = useToday();
  const latest = useTrackerQuery(
    () => withUsualLengths(tracker.getWorkoutsToRepeat().then(workouts => ({ workouts }))),
    [],
  );
  const workouts = latest?.workouts;
  // How many earlier Workouts to show. Undefined until they're asked for, so
  // the short list is what opens; one is read meanwhile, to know whether
  // there are any to offer.
  const [earlierLimit, setEarlierLimit] = useState<number>();
  const earlier = useTrackerQuery(
    () => withUsualLengths(tracker.getEarlierWorkouts(earlierLimit ?? 1)),
    [earlierLimit],
  );
  // Drawn once both have loaded, so "Show earlier workouts" doesn't appear
  // after the rest.
  const ready = useAllLoaded([workouts, earlier]);
  if (!ready) return null;

  return (
    <Screen>
      {workouts?.length === 0 && (
        <EmptyState
          icon="fitness_center"
          title="No finished workouts yet"
          message="Once you finish a workout, you can start it again from here."
        />
      )}
      {workouts && workouts.length > 0 && (
        <>
          <Note>
            Tap a workout to start it again today, with the sets you logged then filled in.
          </Note>
          <WorkoutRows
            workouts={workouts}
            usualLengths={latest.usualLengths}
            today={today}
            onRepeat={repeat}
          />
          {earlierLimit === undefined && earlier && earlier.workouts.length > 0 && (
            <Button
              variant="text"
              icon="history"
              label="Show earlier workouts"
              onPress={() => setEarlierLimit(earlierPage)}
            />
          )}
          {earlierLimit !== undefined && earlier && (
            <Section title="Earlier workouts">
              <WorkoutRows
                workouts={earlier.workouts}
                usualLengths={earlier.usualLengths}
                today={today}
                onRepeat={repeat}
              />
              {earlier.more && (
                <Button
                  variant="text"
                  label="Show more"
                  onPress={() => setEarlierLimit(earlierLimit + earlierPage)}
                />
              )}
            </Section>
          )}
        </>
      )}
    </Screen>
  );
}

// One Category's finished Workouts, newest first, those that read the same
// once (see getCategoryWorkouts), under a way to start an empty one in it
// instead. Every row is in the Category, so each leads with its Exercises
// rather than its name.
function InCategory({ categoryId }: { categoryId: string }) {
  const startHere = useStartHere();
  const repeat = useRepeat();
  const today = useToday();
  // Null once there's no such Category, e.g. after it's deleted. With about
  // how long a new Workout in it takes, read together so the row never gains
  // its line after it's drawn.
  const category = useTrackerQuery(async () => {
    const found = await tracker.getCategory(categoryId);
    return found
      ? { ...found, usualLength: await tracker.getNewWorkoutUsualLength(categoryId) }
      : null;
  }, [categoryId]);
  const [limit, setLimit] = useState(earlierPage);
  const page = useTrackerQuery(
    () => withUsualLengths(tracker.getCategoryWorkouts(categoryId, limit)),
    [categoryId, limit],
  );
  const ready = useAllLoaded([category, page]);
  // Named after the Category it opens, so blank until that's known.
  if (!ready) return <Stack.Screen options={{ title: category?.name ?? '' }} />;
  if (category === null) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Category' }} />
        <EmptyState icon="delete" title="This category was deleted." />
      </Screen>
    );
  }

  const name = category?.name ?? '';
  const workouts = page?.workouts ?? [];
  return (
    <Screen>
      <Stack.Screen options={{ title: name }} />
      <ListGroup>
        <ListRow
          title="Start new workout"
          subtitle={usuallyTakes(category?.usualLength, name)}
          icon="add"
          // Starts it here, as each card does, rather than opening a screen.
          trailingIcon="play_arrow"
          trailingIconTone="primary"
          accessibilityHint={`Starts an empty ${name} workout`}
          onPress={() => startHere(() => tracker.startWorkout({ categoryId }))}
        />
      </ListGroup>
      {workouts.length === 0 ? (
        <EmptyState
          icon="fitness_center"
          title={`No finished ${name} workouts yet`}
          message="Once you finish one, you can start it again from here."
        />
      ) : (
        <>
          <Note>
            Tap a workout to start it again today, with the sets you logged then filled in.
          </Note>
          <View style={styles.cards}>
            {workouts.map(workout => (
              <RepeatCard
                key={workout.id}
                line={withUsualLength(
                  lastDone(workout.localDate, today),
                  page?.usualLengths[workout.id],
                )}
                // Every line, as two of the Category's Workouts can differ
                // late in the list.
                exercises={{ lines: exerciseLines(workout.entries), more: 0 }}
                onPress={() => repeat(workout)}
              />
            ))}
          </View>
          {page?.more && (
            <Button
              variant="text"
              label="Show more"
              onPress={() => setLimit(limit + earlierPage)}
            />
          )}
        </>
      )}
    </Screen>
  );
}

// Starts today's Workout as `start` does and opens it in the list's place,
// so leaving it goes back to Today. One tap starts one Workout, even if the
// lifter taps again while leaving.
function useStartHere() {
  const router = useRouter();
  const starting = useRef(false);
  return async (start: () => Promise<unknown>) => {
    if (starting.current) return;
    starting.current = true;
    const started = await runOrAlert("Couldn't start the workout", start);
    if (started) router.replace('/workout');
    else starting.current = false;
  };
}

// Starts today's Workout from a finished one, with what was logged then
// planned (see useStartHere).
function useRepeat() {
  const startHere = useStartHere();
  return (workout: Workout) => startHere(() => tracker.startWorkout({ repeatOf: workout.id }));
}

type RowsProps = {
  workouts: Workout[];
  // Each one's Usual length by ID (see getUsualLengths).
  usualLengths: Record<string, UsualLength | null>;
  today: string;
  onRepeat: (workout: Workout) => void;
};

// How many of a Workout's lines a card of every kind shows: its first few,
// so the list stays a list to choose from.
const linesShown = 4;

// Workouts to start again, each with about how long it takes, when it was
// done and what's in it, so none is started blind.
function WorkoutRows({ workouts, usualLengths, today, onRepeat }: RowsProps) {
  return (
    <View style={styles.cards}>
      {workouts.map(workout => (
        <RepeatCard
          key={workout.id}
          title={workoutName(workout)}
          line={withUsualLength(lastDone(workout.localDate, today), usualLengths[workout.id])}
          exercises={firstLines(exerciseLines(workout.entries), linesShown)}
          onPress={() => onRepeat(workout)}
        />
      ))}
    </View>
  );
}

type RepeatCardProps = {
  // Its Category, or none where every card is in one.
  title?: string;
  // About how long it takes and when it was done.
  line: string;
  // What's in it, a line each (see exerciseLines), and how many more.
  exercises: { lines: string[]; more: number };
  onPress: () => void;
};

// One Workout to start again: the whole card starts it.
function RepeatCard({ title, line, exercises, onPress }: RepeatCardProps) {
  const { colors } = useAppTheme();

  return (
    <Card onPress={onPress} accessibilityHint="Starts this workout again today" style={styles.card}>
      <View style={styles.text}>
        <View>
          {title !== undefined && <AppText variant="bodyLarge">{title}</AppText>}
          <AppText variant="bodyMedium" tone="muted">
            {line}
          </AppText>
        </View>
        <View>
          {exercises.lines.map(each => (
            <AppText key={each} variant="bodyMedium">
              {each}
            </AppText>
          ))}
          {exercises.more > 0 && (
            <AppText variant="bodyMedium" tone="muted">
              and {exercises.more} more
            </AppText>
          )}
        </View>
      </View>
      <FirstLineIcon
        variant={title === undefined ? 'bodyMedium' : 'bodyLarge'}
        name="play_arrow"
        color={colors.primary}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  cards: {
    gap: space.sm,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.lg,
  },
  text: {
    flex: 1,
    gap: space.sm,
  },
});
