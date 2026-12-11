import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { space, textInset, useAppTheme } from '@/theme';

type Props = {
  children: ReactNode;
  // The room between its Exercises: what the list it stands in has between
  // its own.
  gap: number;
  // At the heading's end: buttons for the Superset as a whole.
  trailing?: ReactNode;
  // Inside a card, whose text it lines up with; otherwise straight on the
  // screen, its heading set in as such text is (ADR 0004).
  inCard?: boolean;
};

// A Superset's Exercises together, as they were done in turn: under a
// "Superset" heading, set in behind a rule that runs down beside them.
export function SupersetGroup({ children, gap, trailing, inCard = false }: Props) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.group}>
      <View style={[styles.heading, !inCard && styles.onScreen]}>
        <AppText variant="titleSmall" tone="muted" style={styles.title}>
          Superset
        </AppText>
        {trailing}
      </View>
      <View style={[styles.members, { gap, borderLeftColor: colors.outlineVariant }]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: space.sm,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  onScreen: {
    paddingLeft: textInset,
  },
  title: {
    flex: 1,
  },
  members: {
    borderLeftWidth: 2,
    paddingLeft: space.md,
  },
});
