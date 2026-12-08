import { useMemo, useState, type ReactElement } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/chip';
import { EmptyState } from '@/components/empty-state';
import { Fab, fabClearance } from '@/components/fab';
import type { IconName } from '@/components/icon';
import { Input } from '@/components/input';
import { ListRow } from '@/components/list-row';
import { useBottomInset } from '@/components/screen';
import type { Category, Exercise, MuscleGroup } from '@/core/tracker';
import { tracker } from '@/database';
import { exerciseDetails, otherMatchesLine } from '@/exercise-labels';
import { narrowingFor, offersAllExercises, startingGroupFor } from '@/exercise-narrowing';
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
  // Lays out what the search found: rows of its own above the library's, and
  // the Exercises the library still lists. Without it, the library lists all.
  // `searched` is what the search finds in every muscle group, for rows of
  // its own that the chip picked mustn't hide.
  arrange?: (
    found: Exercise[],
    searched: Exercise[],
  ) => { above: ReactElement | null; library: Exercise[] };
};

// The Exercise library with a search bar and muscle-group chips, its rows
// running the width of the screen. A search looks within the chip picked.
export function ExerciseBrowser({
  renderExercise,
  bottomSpace = 0,
  onNewExercise,
  arrange,
  narrowTo = null,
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
  // narrows it: the rows above the library's go by it, and when the chip's
  // list is empty its Exercises are offered. With no Category, the chips
  // narrow everything, as they always have.
  const narrowedByCategory = narrowing.byCategory && groups !== undefined;
  const searchedEverywhere = useTrackerQuery(
    async () => (narrowedByCategory ? tracker.searchExercises({ query }) : null),
    [query, narrowedByCategory],
  );
  const searched = searchedEverywhere ?? exercises ?? [];
  const typedName = query.trim();
  const newExercise =
    onNewExercise && (() => onNewExercise(typedName, startingGroupFor(chip)));
  const { above, library } =
    arrange && exercises
      ? arrange(exercises, searched)
      : { above: null, library: exercises ?? [] };
  const allChip = narrowing.chips.find(({ muscleGroups }) => muscleGroups === undefined);
  const offersAll =
    allChip &&
    offersAllExercises({ narrowing, chip, listed: library.length, inLibrary: searched.length });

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
          exercises && !above && offersAll ? (
            // The other muscle groups have some the chip's list hasn't:
            // offered first, so the lifter doesn't make one they already
            // have.
            <EmptyState
              icon="search"
              title="No exercises match here."
              message={otherMatchesLine(searched.length)}
              action={{
                label: 'Show all exercises',
                icon: 'search',
                onPress: () => setChipKey(allChip.key),
              }}
            />
          ) : exercises && !above ? (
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
  // The chips bring their own room above and below.
  filters: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
  },
});
