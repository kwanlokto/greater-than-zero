import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fabClearance } from '@/components/fab';
import { radius, space, useAppTheme } from '@/theme';

type Props = {
  children: ReactNode;
  // On a tab, the tab bar already keeps content clear of the system bar.
  onTab?: boolean;
  // A panel docked at the bottom of the screen, above the system bar, for
  // what has to stay in view and under a thumb.
  footer?: ReactNode;
  // The screen's floating add button. The content leaves room for it at the
  // end, so the last of it can scroll clear.
  fab?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
};

// The space to leave at the bottom of a screen that isn't on a tab, so
// nothing sits under Android's navigation bar.
export function useBottomInset(onTab = false): number {
  const insets = useSafeAreaInsets();
  return onTab ? 0 : insets.bottom;
}

// A screen's frame: the surface, even padding, content that scrolls and
// stays clear of the system bar, and an optional docked panel.
export function Screen({ children, onTab = false, footer, fab, contentStyle }: Props) {
  const { colors } = useAppTheme();
  const bottomInset = useBottomInset(onTab);
  // The footer keeps itself clear of the system bar; content above it needn't.
  const bottomSpace = (fab ? fabClearance : space.xl) + (footer ? 0 : bottomInset);

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, contentStyle, { paddingBottom: bottomSpace }]}
      >
        {children}
      </ScrollView>
      {footer && (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surfaceContainer,
              paddingBottom: space.lg + bottomInset,
            },
          ]}
        >
          {footer}
        </View>
      )}
      {fab}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    gap: space.lg,
  },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.sm,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
  },
});
