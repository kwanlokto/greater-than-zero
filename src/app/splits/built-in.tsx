import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef } from 'react';
import { StyleSheet } from 'react-native';

import { muscleGroupsLine } from '@/category-labels';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { ListGroup, ListRow } from '@/components/list-row';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { tracker } from '@/database';
import { runOrAlert } from '@/run-or-alert';
import { textInset } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';

// A built-in Split before it's used: its Categories in order, by name and the
// muscle groups each trains (the lifter's own for a name they have, as using
// it keeps theirs), as built-in Categories bring no Exercises. "Use this split" makes it the
// lifter's own, switched on, and opens it. New split lists only the ones the
// lifter has no Split of the name of; reached for one anyway, from a link, it
// switches theirs on instead, as they left it.
export default function BuiltInSplitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  // Null once loaded when there's no such built-in Split.
  const split = useTrackerQuery(async () => (await tracker.getBuiltInSplit(id)) ?? null, [id]);
  // One tap makes one Split, even if the lifter taps again while leaving.
  const using = useRef(false);

  async function use() {
    if (using.current) return;
    using.current = true;
    const made = await runOrAlert("Couldn't use the split", () =>
      tracker.createSplitFromBuiltIn(id),
    );
    if (!made) {
      using.current = false;
      return;
    }
    // The Split takes the place of this preview and of New split under it,
    // so going back from it returns to where New split was opened.
    router.dismiss();
    router.replace({ pathname: '/splits/[id]', params: { id: made.result.id } });
  }

  if (split === undefined) return null;
  if (split === null) {
    return (
      <Screen>
        <EmptyState icon="delete" title="There's no such split." />
      </Screen>
    );
  }

  return (
    <Screen>
      {/* In full here: the bar would cut the longer names. */}
      <AppText accessibilityRole="header" variant="titleLarge" style={styles.name}>
        {split.name}
      </AppText>
      <Button size="large" label="Use this split" onPress={use} />
      <Note>Its categories come up in this order.</Note>
      <ListGroup>
        {split.categories.map((category, index) => (
          <ListRow
            key={category.id}
            title={`${index + 1}. ${category.name}`}
            subtitle={muscleGroupsLine(category.muscleGroups)}
          />
        ))}
      </ListGroup>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Set straight on the screen, so in line with the Note's text.
  name: {
    paddingHorizontal: textInset,
  },
});
