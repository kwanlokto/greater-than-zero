import { useState, type ReactElement } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/chip';
import { EmptyState } from '@/components/empty-state';
import { Fab, fabClearance } from '@/components/fab';
import type { IconName } from '@/components/icon';
import { Input } from '@/components/input';
import { ListRow } from '@/components/list-row';
import { useBottomInset } from '@/components/screen';
import { muscleGroups, type Exercise, type MuscleGroup } from '@/core/tracker';
import { tracker } from '@/database';
import { exerciseDetails, muscleGroupLabels } from '@/exercise-labels';
import { space, useAppTheme } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';

type Props = {
  renderExercise: (exercise: Exercise) => ReactElement;
  // Room to leave under the last row, e.g. for a floating button.
  bottomSpace?: number;
  // Offers a new Exercise, from a floating button and when nothing matches,
  // handing over what's typed in the search box as its name.
  onNewExercise?: (typedName: string) => void;
  // Lays out what the search found: rows of its own above the library's, and
  // the Exercises the library still lists. Without it, the library lists all.
  arrange?: (found: Exercise[]) => { above: ReactElement | null; library: Exercise[] };
};

// The Exercise library with a search bar and a muscle-group filter, its rows
// running the width of the screen.
export function ExerciseBrowser({
  renderExercise,
  bottomSpace = 0,
  onNewExercise,
  arrange,
}: Props) {
  const { colors } = useAppTheme();
  const bottomInset = useBottomInset();
  const [query, setQuery] = useState('');
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup>();
  const exercises = useTrackerQuery(
    () => tracker.searchExercises({ query, muscleGroup }),
    [query, muscleGroup],
  );
  const typedName = query.trim();
  const newExercise = onNewExercise && (() => onNewExercise(typedName));
  const { above, library } =
    arrange && exercises ? arrange(exercises) : { above: null, library: exercises ?? [] };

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
        <Chip
          label="All"
          selected={muscleGroup === undefined}
          onPress={() => setMuscleGroup(undefined)}
        />
        {muscleGroups.map(group => (
          <Chip
            key={group}
            label={muscleGroupLabels[group]}
            selected={group === muscleGroup}
            onPress={() => setMuscleGroup(group)}
          />
        ))}
      </ScrollView>
      <FlatList
        style={styles.list}
        data={library}
        keyExtractor={exercise => exercise.id}
        ListHeaderComponent={above}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        renderItem={({ item }) => renderExercise(item)}
        contentContainerStyle={{
          paddingBottom: bottomInset + bottomSpace + (newExercise ? fabClearance : 0),
        }}
        // Said only once the search is in, and nothing is listed at all.
        ListEmptyComponent={
          exercises && !above ? (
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
    marginTop: space.xs,
  },
  // Keeps its height: a ScrollView would otherwise give it up to the list.
  filterBar: {
    flexGrow: 0,
    flexShrink: 0,
  },
  list: {
    flex: 1,
  },
  // The chips bring their own room above and below.
  filters: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
  },
});
