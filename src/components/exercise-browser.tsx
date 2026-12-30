import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/chip';
import { EmptyState } from '@/components/empty-state';
import { Fab, fabClearance } from '@/components/fab';
import type { IconName } from '@/components/icon';
import { Input } from '@/components/input';
import { GroupedRow, ListGroup, ListRow } from '@/components/list-row';
import { useBottomInset } from '@/components/screen';
import { Section, SectionHeader } from '@/components/section';
import type { BestAndLast, Category, Exercise, MuscleGroup } from '@/core/tracker';
import { tracker } from '@/database';
import { choosingLines, exerciseDetails, otherGroupsLine } from '@/exercise-labels';
import { exerciseList, type ListedEntry, type ListFor } from '@/exercise-list';
import { narrowingFor, narrowsByCategory, startingGroupFor } from '@/exercise-narrowing';
import { exerciseSections } from '@/library-lists';
import { space, useAppTheme } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';

type Props = {
  renderExercise: (exercise: Exercise) => ReactElement;
  // Room to leave under the last row, e.g. for a floating button.
  bottomSpace?: number;
  // On a tab, whose bar already keeps the list clear of the system bar.
  onTab?: boolean;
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
  // What each Exercise was done at, by its ID, for the rows this draws itself:
  // the Workout's own Exercises. renderExercise has the library's.
  bestAndLast?: Map<string, BestAndLast>;
  // Rows above everything the list holds, such as Interval block on the
  // Workout's chooser.
  header?: ReactNode;
  // The library split into the lifter's own Exercises and Notch's, under a
  // title each (see exerciseSections), as the Library lists it. A chooser
  // keeps one list, so what's looked for isn't pushed down.
  sectioned?: boolean;
};

// A row of the library's list: the title of a group, or an Exercise and
// whether it's the first or last of its group.
type LibraryRow = { title: string } | { exercise: Exercise; first: boolean; last: boolean };

// Exercises as one group's rows, under its title if it has one.
function groupRows(exercises: Exercise[], title?: string): LibraryRow[] {
  return [
    ...(title === undefined ? [] : [{ title }]),
    ...exercises.map((exercise, index) => ({
      exercise,
      first: index === 0,
      last: index === exercises.length - 1,
    })),
  ];
}

// The Exercise library with a search bar and muscle-group chips, its rows in
// groups as every list's are. A search looks within the chip picked.
export function ExerciseBrowser({
  renderExercise,
  bottomSpace = 0,
  onTab = false,
  onNewExercise,
  listFor = { kind: 'library' },
  onChooseEntry,
  entryIcon = 'arrow_circle_right',
  bestAndLast,
  narrowTo = null,
  header,
  sectioned = false,
}: Props) {
  const { colors } = useAppTheme();
  const bottomInset = useBottomInset(onTab);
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
  const library = list?.library ?? [];
  const rows: LibraryRow[] = sectioned
    ? exerciseSections(library).flatMap(({ title, exercises: inIt }) => groupRows(inIt, title))
    : groupRows(library, list?.libraryTitled ? 'All exercises' : undefined);
  // Whether anything comes above the library's own rows.
  const above = Boolean(header) || Boolean(list?.doingNow) || Boolean(list?.toDo.length);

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
        data={rows}
        keyExtractor={row => ('title' in row ? `title ${row.title}` : row.exercise.id)}
        ListHeaderComponent={
          list && above ? (
            <View style={styles.above}>
              {header && <ListGroup>{header}</ListGroup>}
              {list.doingNow && (
                <Section title="Doing now">
                  <ListGroup>
                    <ListRow
                      title={list.doingNow.name}
                      subtitle={choosingLines(
                        list.doingNow,
                        bestAndLast?.get(list.doingNow.id),
                      )}
                      value="Current"
                      valueTone="primary"
                    />
                  </ListGroup>
                </Section>
              )}
              <EntryGroup
                title="To do"
                entries={list.toDo}
                icon={entryIcon}
                bestAndLast={bestAndLast}
                onPress={onChooseEntry}
              />
            </View>
          ) : null
        }
        // What the search finds only in the groups the chip leaves out: named,
        // to show them all.
        ListFooterComponent={
          list && list.otherGroups.length > 0 && allChip ? (
            <View style={(above || rows.length > 0) && styles.nextGroup}>
              <Section title="In other muscle groups">
                <ListGroup>
                  <ListRow
                    title="Show all exercises"
                    subtitle={otherGroupsLine(list.otherGroups)}
                    trailingIcon="search"
                    trailingIconTone="primary"
                    onPress={() => setChipKey(allChip.key)}
                  />
                </ListGroup>
              </Section>
            </View>
          ) : null
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        renderItem={({ item, index }) => (
          // A group's own gap stands above each but the first.
          <View style={index === 0 ? above && styles.nextGroup : 'title' in item && styles.nextGroup}>
            {'title' in item ? (
              <View style={styles.title}>
                <SectionHeader title={item.title} />
              </View>
            ) : (
              <GroupedRow first={item.first} last={item.last}>
                {renderExercise(item.exercise)}
              </GroupedRow>
            )}
          </View>
        )}
        contentContainerStyle={[
          styles.rows,
          { paddingBottom: bottomInset + bottomSpace + (newExercise ? fabClearance : 0) },
        ]}
        // Said only once the search is in, and it found nothing anywhere.
        ListEmptyComponent={
          list?.nothingFound ? (
            <View style={styles.nothingFound}>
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
            </View>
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
  bestAndLast?: Map<string, BestAndLast>;
  onPress?: (entry: ListedEntry<Exercise>) => void;
};

// Some of the Workout's own Exercises, in its order, each chosen when tapped.
function EntryGroup({ title, entries, icon, bestAndLast, onPress }: EntryGroupProps) {
  if (entries.length === 0) return null;
  return (
    <Section title={title}>
      <ListGroup>
        {entries.map(entry => (
          <ExerciseRow
            key={entry.id}
            exercise={entry.exercise}
            done={bestAndLast?.get(entry.exercise.id)}
            icon={icon}
            onPress={onPress && (() => onPress(entry))}
          />
        ))}
      </ListGroup>
    </Section>
  );
}

type RowProps = {
  exercise: Exercise;
  // What it was done at, shown in place of its details to choose it by.
  done?: BestAndLast;
  onPress?: () => void;
  // What pressing it does: a chevron opens it, anything else acts on it.
  icon?: IconName;
  // False under a section's title that says so already.
  marksCustom?: boolean;
};

export function ExerciseRow({ exercise, done, onPress, icon, marksCustom = true }: RowProps) {
  return (
    <ListRow
      title={exercise.name}
      subtitle={marksCustom ? choosingLines(exercise, done) : exerciseDetails(exercise)}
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
  // A Screen's margins. The chips' own room makes up the rest of the gap above.
  rows: {
    paddingHorizontal: space.lg,
    paddingTop: space.xs,
  },
  // The gaps a Screen and a Section have: between groups, and under a title.
  above: {
    gap: space.lg,
  },
  nextGroup: {
    marginTop: space.lg,
  },
  title: {
    marginBottom: space.sm,
  },
  // It has margins of its own, and its button's label can be long.
  nothingFound: {
    marginHorizontal: -space.lg,
  },
  // The chips bring their own room above and below.
  filters: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
  },
});
