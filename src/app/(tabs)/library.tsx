import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ExerciseBrowser, ExerciseRow } from '@/components/exercise-browser';
import { Fab, fabClearance } from '@/components/fab';
import { ListGroup, ListRow } from '@/components/list-row';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { TabRow } from '@/components/tab-row';
import { tracker } from '@/database';
import { splitsLines, splitsSections, splitsTitles } from '@/library-lists';
import { describeBuiltInOrder, describeCategoryOrder } from '@/split-labels';
import { useAppTheme } from '@/theme';
import { useAllLoaded, useTrackerQuery } from '@/use-tracker-query';

type LibraryTab = 'splits' | 'exercises';

const tabs = [
  { key: 'splits', label: 'Splits' },
  { key: 'exercises', label: 'Exercises' },
] as const;

function isLibraryTab(tab: string | undefined): tab is LibraryTab {
  return tabs.some(({ key }) => key === tab);
}

// The tab the lifter last chose, while the app runs, for the Library to come
// back to. Not kept for the next launch, which opens on Splits.
let lastTab: LibraryTab = 'splits';

// The lifter's Splits and the built-in ones, and the Exercise library, a tab
// each. A link can ask for a tab, as Today's card asks for Splits.
export default function LibraryScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { tab: asked } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<LibraryTab>(isLibraryTab(asked) ? asked : lastTab);

  function open(next: LibraryTab) {
    lastTab = next;
    setTab(next);
  }

  useEffect(() => {
    if (!isLibraryTab(asked)) return;
    open(asked);
    // Cleared once it's open, so asking for the same tab again opens it again.
    router.setParams({ tab: undefined });
  }, [asked, router]);

  return (
    <View style={[styles.library, { backgroundColor: colors.surface }]}>
      <TabRow tabs={tabs} selected={tab} onSelect={open} />
      {tab === 'splits' ? <SplitsTab /> : <ExercisesTab />}
    </View>
  );
}

// The active Split first, the lifter's or a built-in one, as it decides
// what's next up; then the lifter's other Splits, each opening to change or
// delete it; then the built-in Splits they have none of the name of, each
// opening to switch it on or off.
function SplitsTab() {
  const router = useRouter();
  const splits = useTrackerQuery(() => tracker.getSplits(), []);
  const builtIn = useTrackerQuery(() => tracker.getBuiltInSplitsToPick(), []);
  // Drawn once both are there, so neither section arrives late, and the
  // active Split is found in whichever list has it.
  const ready = useAllLoaded([splits, builtIn]);

  function openYours(id: string) {
    router.push({ pathname: '/splits/[id]', params: { id } });
  }
  function openBuiltIn(id: string) {
    // navigate, not push, so a double tap opens it once.
    router.navigate({ pathname: '/splits/built-in', params: { id } });
  }

  const sections = ready && splits && builtIn ? splitsSections(splits, builtIn) : undefined;
  const active = sections?.active;

  return (
    <Screen
      onTab
      fab={<Fab label="New split" onTab onPress={() => router.push('/splits/new')} />}
    >
      {sections && (
        <Section title={splitsTitles.active}>
          {active ? (
            <>
              <Note>{splitsLines.active}</Note>
              <ListGroup>
                {active.kind === 'yours' ? (
                  <ListRow
                    title={active.split.name}
                    subtitle={describeCategoryOrder(active.split)}
                    highlighted
                    onPress={() => openYours(active.split.id)}
                  />
                ) : (
                  <ListRow
                    title={active.split.name}
                    subtitle={describeBuiltInOrder(active.split)}
                    highlighted
                    onPress={() => openBuiltIn(active.split.id)}
                  />
                )}
              </ListGroup>
            </>
          ) : (
            <Note>{splitsLines.noneActive}</Note>
          )}
        </Section>
      )}
      {sections && (
        <Section title={splitsTitles.yours}>
          {sections.yours.length === 0 ? (
            <Note>{splitsLines.noneYours}</Note>
          ) : (
            <ListGroup>
              {sections.yours.map(split => (
                <ListRow
                  key={split.id}
                  title={split.name}
                  subtitle={describeCategoryOrder(split)}
                  onPress={() => openYours(split.id)}
                />
              ))}
            </ListGroup>
          )}
        </Section>
      )}
      {sections && sections.builtIn.length > 0 && (
        <Section title={splitsTitles.builtIn}>
          <ListGroup>
            {sections.builtIn.map(split => (
              <ListRow
                key={split.id}
                title={split.name}
                subtitle={describeBuiltInOrder(split)}
                onPress={() => openBuiltIn(split.id)}
              />
            ))}
          </ListGroup>
        </Section>
      )}
    </Screen>
  );
}

// The Exercise library, the lifter's own apart from Notch's. Every Exercise
// opens, for its note, rest and rep range; the lifter's own also to rename,
// regroup or hide.
function ExercisesTab() {
  const router = useRouter();

  return (
    <>
      <ExerciseBrowser
        onTab
        sectioned
        bottomSpace={fabClearance}
        renderExercise={exercise => (
          <ExerciseRow
            exercise={exercise}
            icon="chevron_right"
            marksCustom={false}
            onPress={() =>
              router.push({ pathname: '/exercises/[id]', params: { id: exercise.id } })
            }
          />
        )}
      />
      <Fab label="New exercise" onTab onPress={() => router.push('/exercises/new')} />
    </>
  );
}

const styles = StyleSheet.create({
  library: {
    flex: 1,
  },
});
