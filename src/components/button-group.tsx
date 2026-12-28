import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '@/theme';

type Props = {
  // The Buttons, in the order they're read.
  children: ReactNode;
  // Buttons that take one's place as the screen changes, such as Resume for
  // Pause: laid out hidden too, so the group keeps its shape when they swap.
  alternates?: ReactNode;
};

// Buttons sharing the width they're given, as Google's own apps put two side
// by side: alike wide when every label fits, and one under the other, each the
// full width, when one doesn't, as on a narrow phone or with large text.
export function ButtonGroup({ children, alternates }: Props) {
  const buttons = snugged(children);
  const swapped = snugged(alternates);
  // A hidden copy measures, and is never pressed, even with a keyboard.
  const ghostOf = (button: ReactElement) =>
    cloneElement(button as ReactElement<{ disabled?: boolean }>, { disabled: true });

  return (
    <View style={styles.group}>
      {buttons.map(button => (
        <View key={button.key} style={styles.cell}>
          {button}
          {/* The others again, and the alternates, hidden and no height, so
              each cell starts as wide as the widest button: they grow alike
              from there, and when two don't fit side by side the row wraps
              rather than cutting a label short. */}
          {[...buttons.filter(other => other !== button), ...swapped].map((other, index) => (
            <View
              key={index}
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
              pointerEvents="none"
              style={styles.ghost}
            >
              {ghostOf(other)}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function snugged(buttons: ReactNode) {
  return Children.toArray(buttons)
    .filter(isValidElement)
    .map(button => cloneElement(button as ReactElement<{ snug?: boolean }>, { snug: true }));
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  cell: {
    flexGrow: 1,
  },
  ghost: {
    height: 0,
    overflow: 'hidden',
    opacity: 0,
  },
});
