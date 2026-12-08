import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { EmptyState } from '@/components/empty-state';
import { MuscleGroupChips } from '@/components/muscle-group-chips';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import type { MuscleGroup } from '@/core/tracker';
import { tracker } from '@/database';
import { runOrAlert } from '@/run-or-alert';
import { useTrackerQuery } from '@/use-tracker-query';

// The muscle groups a Category trains, which choosing an Exercise for it
// starts narrowed to. Opened from its row on a Split, or its edit button on
// Category. Each tap saves at once; the last one left stays.
export default function CategoryMuscleGroupsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Null once loaded when it isn't there.
  const category = useTrackerQuery(async () => (await tracker.getCategory(id)) ?? null, [id]);
  // What the lifter tapped, shown at once, so a quick second tap goes on from
  // the first rather than from what was read before it saved.
  const [tapped, setTapped] = useState<MuscleGroup[]>();

  if (category === undefined) return null;
  if (category === null) {
    return (
      <Screen>
        <EmptyState icon="delete" title="This category was deleted." />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: category.name }} />
      <Note>
        Choosing an exercise for {category.name} starts with these. A category keeps at least one.
      </Note>
      <MuscleGroupChips
        picked={tapped ?? category.muscleGroups}
        keepOne
        onChange={async picked => {
          setTapped(picked);
          const saved = await runOrAlert("Couldn't change the muscle groups", () =>
            tracker.setCategoryMuscleGroups(id, picked),
          );
          // Refused, it shows what's saved again.
          if (!saved) setTapped(undefined);
        }}
      />
    </Screen>
  );
}
