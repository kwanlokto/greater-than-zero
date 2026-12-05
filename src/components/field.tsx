import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/app-text';
import { space, textInset } from '@/theme';

type Props = {
  label: string;
  // A line of help under it.
  hint?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

// A labelled choice in a form, e.g. "Main muscle group" over its chips. A
// text box carries its own label, in its outline (see Input).
export function Field({ label, hint, children, style }: Props) {
  return (
    <View style={[styles.field, style]}>
      <AppText variant="titleSmall" tone="muted" style={styles.text}>
        {label}
      </AppText>
      {children}
      {hint !== undefined && (
        <AppText variant="bodySmall" tone="muted" style={styles.text}>
          {hint}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: space.sm,
  },
  // Set on the screen, so in line with a section's title.
  text: {
    paddingHorizontal: textInset,
  },
});
