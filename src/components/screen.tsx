import { createContext, useContext, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ScrollView as PageScrollView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fabClearance } from '@/components/fab';
import { KeypadScreen, useKeypadOpen } from '@/components/keypad';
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
  // What stays in view above the content as it scrolls or turns, such as the
  // Workout's stepper.
  top?: ReactNode;
  // The content is pages the lifter swipes between (see Pager), each a
  // ScreenPage that scrolls by itself, rather than one column.
  paged?: boolean;
};

// How a ScreenPage lays out its content: as the Screen it's in would.
const PageContent = createContext<StyleProp<ViewStyle>>(undefined);

// The space to leave at the bottom of a screen that isn't on a tab, so
// nothing sits under Android's navigation bar. The number keypad, while it's
// open, stands between them.
export function useBottomInset(onTab = false): number {
  const insets = useSafeAreaInsets();
  const keypadOpen = useKeypadOpen();
  return onTab || keypadOpen ? 0 : insets.bottom;
}

// A screen's frame: the surface, even padding, content that scrolls and
// stays clear of the system bar, and an optional docked panel. Its number
// boxes are one form, for the keypad's Next.
export function Screen({
  children,
  onTab = false,
  footer,
  fab,
  contentStyle,
  top,
  paged = false,
}: Props) {
  const { colors } = useAppTheme();
  const bottomInset = useBottomInset(onTab);
  // The keypad covers the panel, but for a slim line along its top edge.
  const keypadOpen = useKeypadOpen();
  // The footer keeps itself clear of the system bar; content above it needn't.
  // On a tab, the margin at the sides is the one above the tab bar too.
  const margin = onTab ? space.lg : space.xl;
  const bottomSpace = (fab ? fabClearance : margin) + (footer ? 0 : bottomInset);
  const content = [
    styles.content,
    // The one gap under what stays in view above.
    top !== undefined && styles.underTop,
    contentStyle,
    { paddingBottom: bottomSpace },
  ];

  return (
    <KeypadScreen>
      <View style={[styles.screen, { backgroundColor: colors.surface }]}>
        {top !== undefined && <View style={styles.top}>{top}</View>}
        {paged ? (
          <PageContent.Provider value={content}>
            <View style={styles.pages}>{children}</View>
          </PageContent.Provider>
        ) : (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={content}>
            {children}
          </ScrollView>
        )}
        {footer && (
          <View
            style={[
              styles.footer,
              keypadOpen && styles.slimFooter,
              {
                backgroundColor: colors.surfaceContainer,
                paddingBottom: (keypadOpen ? space.sm : space.lg) + bottomInset,
              },
            ]}
          >
            {footer}
          </View>
        )}
        {fab}
      </View>
    </KeypadScreen>
  );
}

// One page of a paged Screen: its content, laid out as the Screen's own, and
// scrolling by itself. Its scrolling gives way to a sideways swipe.
export function ScreenPage({ children }: { children: ReactNode }) {
  const content = useContext(PageContent);

  return (
    <PageScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={content}>
      {children}
    </PageScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  top: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
  },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    gap: space.lg,
  },
  underTop: {
    paddingTop: space.lg,
  },
  pages: {
    flex: 1,
  },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.sm,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
  },
  slimFooter: {
    paddingTop: space.sm,
  },
});
