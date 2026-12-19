import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Fab } from '@/components/fab';
import { ListGroup, ListRow } from '@/components/list-row';
import { MoveAndRemoveButtons, RemoveButton } from '@/components/move-and-remove-buttons';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { SupersetGroup } from '@/components/superset-group';
import type { StartingExercise } from '@/core/tracker';
import { tracker } from '@/database';
import { blockTitle, partLine } from '@/interval-block-labels';
import { confirmThenRun, runOrAlert } from '@/run-or-alert';
import { showToday } from '@/show-today';
import { startsWithSource } from '@/split-labels';
import { startingGroups, startingSections, type StartingGroup } from '@/starting-groups';
import { minTouch, space } from '@/theme';
import { useToday } from '@/use-today';
import { useTrackerQuery } from '@/use-tracker-query';
import { usuallyTakes } from '@/workout-labels';

// The Exercises a Category's next Workout starts with, to change and start
// it from: in order, each to move, swap or take out, and more to add; a
// Superset's together, moved as one, and an Interval block's under its
// title, moved and taken out as one. It opens
// on what starting the Category would bring now, and the first change makes
// that list the lifter's own. Every change is saved as it's made, so going
// back without starting keeps them for next time. Opened only by "New set of
// exercises" on the Category's list of Workouts (S38), from Next up.
export default function CategoryExercisesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  // The Category, null once there's no such Category, e.g. after it's
  // deleted, with about how long its next Workout takes: read together, so
  // the line under the list never arrives after it.
  const found = useTrackerQuery(async () => {
    const category = (await tracker.getCategoryExercises(id)) ?? null;
    return { category, usualLength: category && (await tracker.getStartingUsualLength(id)) };
  }, [id]);
  const category = found?.category;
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
  const usually = usuallyTakes(found?.usualLength, name);

  // A group moves as one: moving any of its Exercises moves it, and a block
  // is moved by its own.
  const moveGroup = (group: StartingGroup<StartingExercise>, way: 'up' | 'down') => {
    const to = way === 'up' ? group.up : group.down;
    if (to === undefined) return;
    const [first] = group.exercises;
    return runOrAlert("Couldn't move the exercise", () =>
      first.intervalBlockId !== null
        ? tracker.moveIntervalBlockInCategory(id, first.intervalBlockId, to)
        : tracker.moveExerciseInCategory(id, first.id, to),
    );
  };
  // Taking one out asks nothing: adding it back is as quick. One taken out
  // of a Superset leaves it.
  const remove = (exercise: StartingExercise) =>
    runOrAlert("Couldn't remove the exercise", () =>
      tracker.removeExerciseFromCategory(id, exercise.id),
    );
  // A block is asked about: it can't be added back here, as the chooser
  // adds Exercises only.
  const removeBlock = (blockId: string) =>
    confirmThenRun(
      {
        title: 'Remove this interval block?',
        message: 'Its settings and exercises go with it.',
        decline: 'Cancel',
        accept: 'Remove',
        destructive: true,
      },
      "Couldn't remove the block",
      () => tracker.removeIntervalBlockFromCategory(id, blockId),
    );

  // navigate, not push, so a double tap opens the chooser once.
  const add = () =>
    router.navigate({ pathname: '/workout/choose-exercise', params: { categoryId: id } });

  // As Next up's Start would (see StartsWith). Guarded by the button: a double
  // tap starts one Workout.
  const start = async () => {
    const started = await runOrAlert("Couldn't start the workout", () =>
      tracker.startCategory(id),
    );
    if (!started) return;
    // The new Workout sits on Today: this screen and the list under it close
    // first, so hiding it lands there.
    showToday(router);
    router.push('/workout');
  };

  return (
    <Screen fab={<Fab label="Add exercise" onPress={add} />}>
      <Stack.Screen
        options={{
          title: name,
          headerRight: () => (
            <Button
              size="small"
              label="Start"
              accessibilityLabel={`Start ${name} workout`}
              onPress={start}
              style={styles.start}
            />
          ),
        }}
      />
      {startsWith.exercises.length === 0 ? (
        <>
          <EmptyState
            icon="list"
            title="Starts empty"
            message={`Add exercises and your next ${name} workout starts with them.`}
          />
          {/* Why, unless it never had any: the lifter took them all out, or
              its latest Workout had none. */}
          {startsWith.from !== 'nothing' && (
            <Note small centred>
              {startsWithSource(startsWith, today)}
            </Note>
          )}
        </>
      ) : (
        <>
          <Note>
            Your next {name} workout starts with these, each with its sets from last time. Tap
            one to swap it.
          </Note>
          {/* Sections of Exercises on their own in one list of rows; a
              Superset or an Interval block in its own, under its heading,
              which moves it. */}
          {startingSections(startingGroups(startsWith.exercises)).map(section =>
            section.kind === 'block' ? (
              <BlockSection
                key={section.groups[0].exercises[0].id}
                group={section.groups[0]}
                index={section.index}
                onMove={to => moveGroup(section.groups[0], to < section.index ? 'up' : 'down')}
                onRemove={removeBlock}
              />
            ) : section.kind === 'superset' ? (
              <SupersetGroup
                key={section.groups[0].exercises[0].id}
                gap={space.sm}
                trailing={
                  // Lined up with the arrows of the rows on their own.
                  <View style={styles.supersetMoves}>
                    <MoveAndRemoveButtons
                      name="superset"
                      index={section.index}
                      isLast={section.groups[0].down === undefined}
                      onMove={to =>
                        moveGroup(section.groups[0], to < section.index ? 'up' : 'down')
                      }
                    />
                  </View>
                }
              >
                <ListGroup>
                  {section.groups[0].exercises.map(exercise => (
                    <ExerciseRow
                      key={exercise.id}
                      categoryId={id}
                      exercise={exercise}
                      trailing={
                        <RemoveButton name={exercise.name} onRemove={() => remove(exercise)} />
                      }
                    />
                  ))}
                </ListGroup>
              </SupersetGroup>
            ) : (
              <ListGroup key={section.groups[0].exercises[0].id}>
                {section.groups.map((group, offset) => {
                  const [exercise] = group.exercises;
                  const index = section.index + offset;
                  return (
                    <ExerciseRow
                      key={exercise.id}
                      categoryId={id}
                      exercise={exercise}
                      trailing={
                        <MoveAndRemoveButtons
                          name={exercise.name}
                          index={index}
                          isLast={group.down === undefined}
                          onMove={to => moveGroup(group, to < index ? 'up' : 'down')}
                          onRemove={() => remove(exercise)}
                        />
                      }
                    />
                  );
                })}
              </ListGroup>
            ),
          )}
          {/* Under the list, as they change with the first change and with
              every one: nothing above what's being pressed moves. */}
          <Note small>{startsWithSource(startsWith, today)}</Note>
          {usually && <Note small>{usually}</Note>}
        </>
      )}
    </Screen>
  );
}

type BlockSectionProps = {
  group: StartingGroup<StartingExercise>;
  index: number;
  onMove: (toIndex: number) => Promise<unknown> | undefined;
  onRemove: (blockId: string) => Promise<unknown>;
};

// An Interval block, under its title, with buttons to move it and take it
// out as one: its Exercises in turn, each with its weight and its target.
// They aren't swapped one at a time, as a block is set up on S46.
function BlockSection({ group, index, onMove, onRemove }: BlockSectionProps) {
  const [first] = group.exercises;
  const block = first.inBlock!;
  const blockId = first.intervalBlockId!;
  const title = blockTitle(block.settings, group.exercises.length);

  return (
    <SupersetGroup
      title={title}
      gap={space.sm}
      trailing={
        <View style={styles.blockMoves}>
          <MoveAndRemoveButtons
            name={title}
            index={index}
            isLast={group.down === undefined}
            onMove={to => onMove(to)}
            onRemove={() => onRemove(blockId)}
          />
        </View>
      }
    >
      <ListGroup>
        {group.exercises.map(exercise => {
          const { weight, weightUnit, targetReps } = exercise.inBlock!;
          const load =
            weight !== null && weightUnit !== null ? { value: weight, unit: weightUnit } : null;
          return (
            <ListRow
              key={exercise.id}
              title={exercise.name}
              subtitle={partLine(load, targetReps)}
            />
          );
        })}
      </ListGroup>
    </SupersetGroup>
  );
}

type RowProps = {
  categoryId: string;
  exercise: StartingExercise;
  // Its buttons: to move it and take it out, or in a Superset, which moves
  // as one, to take it out.
  trailing: ReactNode;
};

// An Exercise at its place, swapped for another when tapped, which keeps its
// place in a Superset. No place number: on a narrow phone it left a long name
// too little room.
function ExerciseRow({ categoryId, exercise, trailing }: RowProps) {
  const router = useRouter();

  return (
    <ListRow
      title={exercise.name}
      accessibilityHint="Swaps it for another exercise"
      // navigate, not push, so a double tap opens the chooser once.
      onPress={() =>
        router.navigate({
          pathname: '/workout/choose-exercise',
          params: { categoryId, swapExerciseId: exercise.id },
        })
      }
      trailing={trailing}
    />
  );
}

const styles = StyleSheet.create({
  // Where the Workout screen's Finish sits.
  start: {
    marginRight: space.sm,
  },
  // A row's own padding, and the room its remove button takes.
  supersetMoves: {
    marginRight: space.lg + minTouch,
  },
  // A row's own padding: a block's heading has a remove button too.
  blockMoves: {
    marginRight: space.lg,
  },
});
