import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { textInset } from '@/theme';

type Props = {
  children: ReactNode;
  // Smaller, for a footnote.
  small?: boolean;
  centred?: boolean;
};

// A line of help set straight on the screen, such as what a screen is for or
// why a list is empty: quiet, and starting where a section's title does.
export function Note({ children, small = false, centred = false }: Props) {
  return (
    <AppText
      variant={small ? 'bodySmall' : 'bodyMedium'}
      tone="muted"
      style={[styles.note, centred && styles.centred]}
    >
      {children}
    </AppText>
  );
}

const styles = StyleSheet.create({
  note: {
    paddingHorizontal: textInset,
  },
  centred: {
    textAlign: 'center',
  },
});
