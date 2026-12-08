import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { Input } from '@/components/input';
import { MuscleGroupChips } from '@/components/muscle-group-chips';
import { Screen } from '@/components/screen';
import type { MuscleGroup, NewCategory } from '@/core/tracker';
import { tracker } from '@/database';
import { runOrAlert } from '@/run-or-alert';
import { space } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';

// A Category by a name the lifter doesn't have yet, typed on Category (for a
// Workout) or Add category (for a Split), with the muscle groups it trains:
// at least one. A built-in Category's name starts with its groups picked.
// Create puts the Workout in it, or adds it to the Split.
type Params = { name?: string; workoutId?: string; splitId?: string };

export default function NewCategoryScreen() {
  const { name: typed = '', workoutId, splitId } = useLocalSearchParams<Params>();
  const router = useRouter();
  const [name, setName] = useState(typed);
  // The groups of the built-in Category of the name typed, none for another.
  const builtIn = useTrackerQuery(() => tracker.getBuiltInMuscleGroups(typed), [typed]);
  // Undefined until the lifter picks, so the built-in ones show until then.
  const [picked, setPicked] = useState<MuscleGroup[]>();
  // One tap makes one Category, even if the lifter taps again while leaving.
  const creating = useRef(false);

  if (builtIn === undefined) return null;
  const groups = picked ?? builtIn;

  async function create() {
    if (creating.current) return;
    creating.current = true;
    const wanted: NewCategory = { name, muscleGroups: groups };
    const made = await runOrAlert("Couldn't make the category", async () => {
      if (workoutId !== undefined) await tracker.setWorkoutCategory(workoutId, wanted);
      else await tracker.addCategoryToSplit(splitId ?? '', wanted);
    });
    // Stays to fix the name, or pick a group, and try again.
    if (!made) {
      creating.current = false;
      return;
    }
    // For a Workout, back to it past Category, which this replaces as Add
    // did. For a Split, back to Add category, open for more.
    router.dismiss(workoutId !== undefined ? 2 : 1);
  }

  return (
    <Screen>
      <View style={styles.form}>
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
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: space.lg,
  },
});
