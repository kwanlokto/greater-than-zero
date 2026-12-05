import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { ListGroup, ListRow } from '@/components/list-row';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import type { Workout } from '@/core/tracker';
import { tracker } from '@/database';
import { runOrAlert } from '@/run-or-alert';
import { useToday } from '@/use-today';
import { useAllLoaded, useTrackerQuery } from '@/use-tracker-query';
import { lastDone, workoutExercises, workoutName } from '@/workout-labels';

// How many earlier Workouts each "Show more" adds.
const earlierPage = 20;

// Picks a Workout to do again: one of each kind done before, the latest of
// it, the most recently done first. Tapping one starts today's Workout from
// it, with what was logged then planned, and opens it. Every other finished
// Workout is under "Show earlier workouts", so any of them can be started
// without knowing its date.
export default function RepeatWorkoutScreen() {
  const router = useRouter();
  const today = useToday();
  const workouts = useTrackerQuery(() => tracker.getWorkoutsToRepeat(), []);
  // How many earlier Workouts to show. Undefined until they're asked for, so
  // the short list is what opens; one is read meanwhile, to know whether
  // there are any to offer.
  const [earlierLimit, setEarlierLimit] = useState<number>();
  const earlier = useTrackerQuery(
    () => tracker.getEarlierWorkouts(earlierLimit ?? 1),
    [earlierLimit],
  );
  // Drawn once both have loaded, so "Show earlier workouts" doesn't appear
  // after the rest.
  const ready = useAllLoaded([workouts, earlier]);
  // One tap starts one Workout, even if the lifter taps again while leaving.
  const starting = useRef(false);

  async function repeat(workout: Workout) {
    if (starting.current) return;
    starting.current = true;
    const started = await runOrAlert("Couldn't start the workout", () =>
      tracker.startWorkout({ repeatOf: workout.id }),
    );
    // The Workout takes this list's place, so leaving it goes back to Today.
    if (started) router.replace('/workout');
    else starting.current = false;
  }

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
          <WorkoutRows workouts={workouts} today={today} onRepeat={repeat} />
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
              <WorkoutRows workouts={earlier.workouts} today={today} onRepeat={repeat} />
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

type RowsProps = {
  workouts: Workout[];
  today: string;
  onRepeat: (workout: Workout) => void;
};

// Workouts to start again, each with what's in it and when it was done, so
// none is started blind.
function WorkoutRows({ workouts, today, onRepeat }: RowsProps) {
  return (
    <ListGroup>
      {workouts.map(workout => (
        <ListRow
          key={workout.id}
          title={workoutName(workout)}
          subtitle={workoutExercises(workout)}
          value={lastDone(workout.localDate, today)}
          trailingIcon="play_arrow"
          trailingIconTone="primary"
          accessibilityHint="Starts this workout again today"
          onPress={() => onRepeat(workout)}
        />
      ))}
    </ListGroup>
  );
}
