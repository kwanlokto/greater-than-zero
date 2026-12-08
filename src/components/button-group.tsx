import { Children, isValidElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '@/theme';

type Props = {
  // The Buttons, in the order they're read.
  children: ReactNode;
};

// Buttons sharing the width they're given, as Google's own apps put two side
// by side: alike wide when every label fits, and one under the other, each the
// full width, when one doesn't, as on a narrow phone or with large text.
export function ButtonGroup({ children }: Props) {
  const buttons = Children.toArray(children).filter(isValidElement);

  return (
    <View style={styles.group}>
      {buttons.map(button => (
        <View key={button.key} style={styles.cell}>
          {button}
          {/* The others again, hidden and no height, so each cell starts
              as wide as the widest button: they grow alike from there, and
              when two don't fit side by side the row wraps rather than
              cutting a label short. */}
          {buttons
            .filter(other => other !== button)
            .map(other => (
              <View
                key={other.key}
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                pointerEvents="none"
                style={styles.ghost}
              >
                {other}
              </View>
            ))}
        </View>
      ))}
    </View>
  );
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
