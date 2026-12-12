import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Chip } from '@/components/chip';
import { EmptyState } from '@/components/empty-state';
import { Fab, fabClearance } from '@/components/fab';
import type { IconName } from '@/components/icon';
import { Input } from '@/components/input';
import { ListRow } from '@/components/list-row';
import { useBottomInset } from '@/components/screen';
import type { Category, Exercise, MuscleGroup } from '@/core/tracker';
import { tracker } from '@/database';
import { exerciseDetails, otherGroupsLine } from '@/exercise-labels';
import { exerciseList, type ListedEntry, type ListFor } from '@/exercise-list';
import { narrowingFor, narrowsByCategory, startingGroupFor } from '@/exercise-narrowing';
import { space, useAppTheme } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';

type Props = {
  renderExercise: (exercise: Exercise) => ReactElement;
  // Room to leave under the last row, e.g. for a floating button.
  bottomSpace?: number;
  // Offers a new Exercise, from a floating button and when nothing matches,
  // handing over what's typed in the search box as its name, and the muscle
  // group the list is narrowed to, if it's one.
  onNewExercise?: (typedName: string, muscleGroup?: MuscleGroup) => void;
  // The Category whose muscle groups the list starts narrowed to (see
  // narrowingFor). Without one, every group, as the library has.
  narrowTo?: Pick<Category, 'name' | 'muscleGroups'> | null;
  // What the list holds besides the library (see exerciseList). Without it,
  // the library alone.
  listFor?: ListFor<Exercise>;
  // One of the Workout's own Exercises tapped, to do it now or put it in a
  // Superset, and the icon its row is marked with for that.
  onChooseEntry?: (entry: ListedEntry<Exercise>) => void;
  entryIcon?: IconName;
  // Rows above everything the list holds, such as Interval block on the
  // Workout's chooser.
  header?: ReactNode;
};

// The Exercise library with a search bar and muscle-group chips, its rows
// running the width of the screen. A search looks within the chip picked.
export function ExerciseBrowser({
  renderExercise,
  bottomSpace = 0,
  onNewExercise,
  listFor = { kind: 'library' },
  onChooseEntry,
  entryIcon = 'arrow_circle_right',
  narrowTo = null,
  header,
}: Props) {
  const { colors } = useAppTheme();
  const bottomInset = useBottomInset();
  const [query, setQuery] = useState('');
  const narrowing = useMemo(() => narrowingFor(narrowTo), [narrowTo]);
  const [chipKey, setChipKey] = useState(narrowing.firstKey);
  const chip = narrowing.chips.find(({ key }) => key === chipKey) ?? narrowing.chips[0];
  const groups = chip.muscleGroups;
  const exercises = useTrackerQuery(
    () => tracker.searchExercises({ query, muscleGroups: groups }),
    [query, groups?.join()],
  );
  // What the search finds in every muscle group, when a Category's chip
  // narrows it: the Workout's own are listed by it, and what the chip leaves
  // out is named. With no Category, the chips narrow everything, as they
  // always have.
  const narrowedByCategory = narrowsByCategory(narrowing, chip);
  const searchedEverywhere = useTrackerQuery(
    async () => (narrowedByCategory ? tracker.searchExercises({ query }) : null),
    [query, narrowedByCategory],
  );
  const typedName = query.trim();
  const newExercise =
    onNewExercise && (() => onNewExercise(typedName, startingGroupFor(chip)));
  const list =
    exercises &&
    exerciseList({
      found: exercises,
      searched: searchedEverywhere ?? exercises,
      typed: typedName !== '',
      narrowedByCategory,
      listFor,
    });
  const allChip = narrowing.chips.find(({ muscleGroups }) => muscleGroups === undefined);

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <Input
        value={query}
        onChangeText={setQuery}
        onClear={() => setQuery('')}
        icon="search"
        placeholder="Search exercises"
        autoCorrect={false}
        returnKeyType="search"
        search
        style={styles.search}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={styles.filterBar}
        contentContainerStyle={styles.filters}
      >
        {narrowing.chips.map(({ key, label }) => (
          <Chip
            key={key}
            label={label}
            selected={key === chip.key}
            onPress={() => setChipKey(key)}
          />
        ))}
      </ScrollView>
      <FlatList
        style={styles.list}
        data={list?.library ?? []}
        keyExtractor={exercise => exercise.id}
        ListHeaderComponent={
          list && (
            <>
              {header}
              {list.doingNow && (
                <>
                  <GroupTitle title="Doing now" />
                  <ListRow
                    title={list.doingNow.name}
                    subtitle={exerciseDetails(list.doingNow)}
                    value="Current"
                    valueTone="primary"
                  />
                </>
              )}
              <EntryGroup
                title="To do"
                entries={list.toDo}
                icon={entryIcon}
                onPress={onChooseEntry}
              />
              {list.alreadyIn && (
                <EmptyState
                  icon="search"
                  title={`Already in ${list.alreadyIn.category}`}
                  message={list.alreadyIn.exercises.map(({ name }) => name).join(', ')}
                />
              )}
              {list.libraryTitled && <GroupTitle title="All exercises" />}
            </>
          )
        }
        // What the search finds only in the groups the chip leaves out: named,
        // to show them all.
        ListFooterComponent={
          list && list.otherGroups.length > 0 && allChip ? (
            <>
              <GroupTitle title="In other muscle groups" />
              <ListRow
                title="Show all exercises"
                subtitle={otherGroupsLine(list.otherGroups)}
                trailingIcon="search"
                trailingIconTone="primary"
                onPress={() => setChipKey(allChip.key)}
              />
            </>
          ) : null
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        renderItem={({ item }) => renderExercise(item)}
        contentContainerStyle={{
          paddingBottom: bottomInset + bottomSpace + (newExercise ? fabClearance : 0),
        }}
        // Said only once the search is in, and it found nothing anywhere.
        ListEmptyComponent={
          list?.nothingFound ? (
            <EmptyState
              icon="search"
              title="No exercises match."
              // The way on from a search that found nothing: make it.
              action={
                newExercise && {
                  label: typedName ? `New exercise “${typedName}”` : 'New exercise',
                  icon: 'add',
                  onPress: newExercise,
                }
              }
            />
          ) : null
        }
      />
      {newExercise && <Fab label="New exercise" onPress={newExercise} />}
    </View>
  );
}

type EntryGroupProps = {
  title: string;
  entries: ListedEntry<Exercise>[];
  icon: IconName;
  onPress?: (entry: ListedEntry<Exercise>) => void;
};

// Some of the Workout's own Exercises, in its order, each chosen when tapped.
function EntryGroup({ title, entries, icon, onPress }: EntryGroupProps) {
  if (entries.length === 0) return null;
  return (
    <>
      <GroupTitle title={title} />
      {entries.map(entry => (
        <ExerciseRow
          key={entry.id}
          exercise={entry.exercise}
          icon={icon}
          onPress={onPress && (() => onPress(entry))}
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

type RowProps = {
  exercise: Exercise;
  onPress?: () => void;
  // What pressing it does: a chevron opens it, anything else acts on it.
  icon?: IconName;
};

export function ExerciseRow({ exercise, onPress, icon }: RowProps) {
  const details = exercise.isCustom
    ? `${exerciseDetails(exercise)} · Custom`
    : exerciseDetails(exercise);

  return (
    <ListRow
      title={exercise.name}
      subtitle={details}
      trailingIcon={icon}
      trailingIconTone={icon === 'chevron_right' ? 'muted' : 'primary'}
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  search: {
    marginHorizontal: space.lg,
    marginTop: space.sm,
  },
  // Keeps its height: a ScrollView would otherwise give it up to the list.
  filterBar: {
    flexGrow: 0,
    flexShrink: 0,
  },
  list: {
    flex: 1,
  },
  title: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.xs,
  },
  // The chips bring their own room above and below.
  filters: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
  },
});
