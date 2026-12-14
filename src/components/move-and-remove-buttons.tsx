import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/icon-button';
import { space } from '@/theme';

type Props = {
  // What the row is, for the buttons' labels: "Move Push up".
  name: string;
  index: number;
  isLast: boolean;
  // Moves it to `toIndex`, counting from 0.
  onMove: (toIndex: number) => void | Promise<unknown>;
  // Without it, only the buttons that move it.
  onRemove?: () => void | Promise<unknown>;
};

// The buttons at the end of a row in a list the lifter puts in order: up a
// place, down a place, and remove. Remove is plain, not red: a question that
// follows is where a warning goes.
export function MoveAndRemoveButtons({ name, index, isLast, onMove, onRemove }: Props) {
  return (
    <View style={styles.buttons}>
      <IconButton
        icon="arrow_upward"
        label={`Move ${name} up`}
        tone="muted"
        disabled={index === 0}
        onPress={() => onMove(index - 1)}
      />
      <IconButton
        icon="arrow_downward"
        label={`Move ${name} down`}
        tone="muted"
        disabled={isLast}
        onPress={() => onMove(index + 1)}
      />
      {onRemove && <RemoveIcon name={name} onRemove={onRemove} />}
    </View>
  );
}

type RemoveProps = Pick<Props, 'name'> & { onRemove: NonNullable<Props['onRemove']> };

// Remove on its own, for a row that's moved with others: at the row's end as
// the buttons above end it.
export function RemoveButton({ name, onRemove }: RemoveProps) {
  return (
    <View style={styles.buttons}>
      <RemoveIcon name={name} onRemove={onRemove} />
    </View>
  );
}

// The button alone, without the pull to the row's edge, which the buttons
// around it already have: given twice, it drew the icon too near the edge.
function RemoveIcon({ name, onRemove }: RemoveProps) {
  return <IconButton icon="delete" label={`Remove ${name}`} tone="muted" onPress={onRemove} />;
}

const styles = StyleSheet.create({
  // The last button's touch area runs to the row's edge.
  buttons: {
    flexDirection: 'row',
    marginRight: -space.md,
  },
});
