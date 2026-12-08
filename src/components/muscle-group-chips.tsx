import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components/chip';
import { muscleGroups, type MuscleGroup } from '@/core/tracker';
import { muscleGroupLabels } from '@/exercise-labels';
import { space } from '@/theme';

type Props = {
  picked: readonly MuscleGroup[];
  onChange: (picked: MuscleGroup[]) => void;
  // The last one picked stays picked: a Category keeps at least one.
  keepOne?: boolean;
};

// The ten muscle groups as chips, several picked at once: those a Category
// trains.
export function MuscleGroupChips({ picked, onChange, keepOne = false }: Props) {
  function toggle(group: MuscleGroup) {
    if (!picked.includes(group)) onChange([...picked, group]);
    else if (!keepOne || picked.length > 1) onChange(picked.filter(other => other !== group));
  }

  return (
    <View style={styles.chips}>
      {muscleGroups.map(group => (
        <Chip
          key={group}
          label={muscleGroupLabels[group]}
          selected={picked.includes(group)}
          onPress={() => toggle(group)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // The chips bring their own room above and below, which keeps their rows 48
  // apart.
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space.sm,
  },
});
