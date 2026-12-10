import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';

import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { Input } from '@/components/input';
import { MuscleGroupChips } from '@/components/muscle-group-chips';
import { Screen } from '@/components/screen';
import type { MuscleGroup } from '@/core/tracker';
import { tracker } from '@/database';
import { newCategoryFor } from '@/new-category';
import { runOrAlert } from '@/run-or-alert';
import { useTrackerQuery } from '@/use-tracker-query';

// A Category by a name the lifter doesn't have yet, typed on Category (for a
// Workout) or Add category (for a Split), with the muscle groups it trains:
// at least one. A built-in Category's name, typed or changed to, picks its
// groups, until the lifter picks their own.
// Create puts the Workout in it, or adds it to the Split being edited, to be
// made when the Split is saved.
type Params = { name?: string; workoutId?: string; splitId?: string };

export default function NewCategoryScreen() {
  const { name: typed = '', ...openedFor } = useLocalSearchParams<Params>();
  const opened = newCategoryFor(openedFor);
  const router = useRouter();
  const [name, setName] = useState(typed);
  // The groups of the built-in Category of the name in the box, none for
  // another: they follow the name as it's changed.
  const builtIn = useTrackerQuery(() => tracker.getBuiltInMuscleGroups(name), [name]);
  // Undefined until the lifter picks, so the built-in ones show until then;
  // once picked, the lifter's stay whatever the name becomes.
  const [picked, setPicked] = useState<MuscleGroup[]>();
  // One tap makes one Category, even if the lifter taps again while leaving.
  const creating = useRef(false);

  if (!opened || builtIn === undefined) return null;
  const groups = picked ?? builtIn;

  async function create() {
    if (!opened || creating.current) return;
    creating.current = true;
    const made = await runOrAlert("Couldn't make the category", () =>
      opened.create(tracker, { name, muscleGroups: groups }),
    );
    // Stays to fix the name, or pick a group, and try again.
    if (!made) {
      creating.current = false;
      return;
    }
    router.dismiss(opened.screensBack);
  }

  return (
    <Screen>
      <Input
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Push"
        autoCapitalize="words"
        strong
      />
      <Field
        label="Muscle groups"
        hint="Choosing an exercise for this category starts with these. Pick one or more."
      >
        <MuscleGroupChips picked={groups} onChange={setPicked} />
      </Field>
      <Button
        size="large"
        label="Create category"
        disabled={!name.trim() || groups.length === 0}
        onPress={create}
      />
    </Screen>
  );
}
