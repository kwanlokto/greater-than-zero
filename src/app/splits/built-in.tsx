import { Stack, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { alertPrompter } from '@/alert-prompter';
import { mayLeaveBuiltInSwitch, saveBuiltInSwitch } from '@/built-in-split-switch';
import { muscleGroupsLine } from '@/category-labels';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { ListGroup, ListRow } from '@/components/list-row';
import { Note } from '@/components/note';
import { Screen } from '@/components/screen';
import { Toggle } from '@/components/toggle';
import { tracker } from '@/database';
import { space, textInset } from '@/theme';
import { useTrackerQuery } from '@/use-tracker-query';

// A built-in Split, used as it is: its name, whether it's the active one, and
// its Categories in order, by name and the muscle groups each trains (the
// lifter's Categories of those names, which every phone has). Only the switch
// changes, and only on Save, which goes back; leaving without it asks before
// the change is lost. The Library lists only the ones the lifter has no Split
// of the name of; reached for one anyway, from a link, the switch is theirs.
export default function BuiltInSplitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  // Null once loaded when there's no such built-in Split.
  const split = useTrackerQuery(async () => (await tracker.getBuiltInSplit(id)) ?? null, [id]);
  // Where the lifter set the switch, until Save; null while untouched.
  const [switchedOn, setSwitchedOn] = useState<boolean | null>(null);
  // Once saved, leaving loses nothing, so it doesn't ask.
  const [leaving, setLeaving] = useState(false);

  const isOn = switchedOn ?? split?.isActive ?? false;
  const changed = !leaving && !!split && isOn !== split.isActive;
  // The bar's arrow and the phone's back both ask first.
  usePreventRemove(changed, ({ data }) => {
    if (!split) return;
    void mayLeaveBuiltInSwitch(alertPrompter, split, isOn).then(go => {
      if (go) navigation.dispatch(data.action);
    });
  });
  // After the prevention above has been lifted.
  useEffect(() => {
    if (leaving) router.back();
  }, [leaving, router]);

  if (split === undefined) return null;
  if (split === null) {
    return (
      <Screen>
        <EmptyState icon="delete" title="There's no such split." />
      </Screen>
    );
  }

  const save = async () => {
    await saveBuiltInSwitch(tracker, alertPrompter, split, isOn, () => setLeaving(true));
  };

  return (
    <Screen>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Button
              variant="text"
              size="small"
              label="Save"
              accessibilityLabel="Save split"
              disabled={!changed}
              onPress={save}
              style={styles.save}
            />
          ),
        }}
      />
      {/* In full here: the bar would cut the longer names. */}
      <AppText accessibilityRole="header" variant="titleLarge" style={styles.name}>
        {split.name}
      </AppText>
      <ListGroup>
        <ListRow
          title="Active"
          subtitle="Today shows what's next up in it"
          trailing={
            <Toggle accessibilityLabel="Active split" value={isOn} onValueChange={setSwitchedOn} />
          }
        />
      </ListGroup>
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
  save: {
    marginRight: space.sm,
  },
});
