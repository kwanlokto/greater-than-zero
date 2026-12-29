import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScrollingText } from '@/components/scrolling-text';
import { space, textInset, useAppTheme } from '@/theme';

type Props = {
  title: string;
  // Small, beside the title, e.g. the date beside "Today".
  detail?: string;
  // A tab's bar: its title larger, as there's no way back beside it.
  large?: boolean;
  // Shown in place of the title's text, e.g. a title that's a button, or one
  // with something of its own under it.
  titleElement?: ReactNode;
  // Before the title: the way back, as an icon button.
  left?: ReactNode;
  // After the title: the screen's own actions.
  right?: ReactNode;
};

// The bar at the top of every screen: Material's top app bar, flat on the
// screen's own surface, and clear of the status bar.
export function AppBar({ title, detail, large = false, titleElement, left, right }: Props) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ backgroundColor: colors.surface, paddingTop: insets.top }}>
      <View style={[styles.bar, !left && styles.noLeft]}>
        {left}
        <View style={[styles.title, detail !== undefined && styles.titleAndDetail]}>
          {titleElement ?? <AppBarTitle title={title} large={large} />}
          {detail !== undefined && (
            <ScrollingText
              variant="bodyMedium"
              tone="muted"
              on={colors.surface}
              lineStyle={styles.detail}
            >
              {detail}
            </ScrollingText>
          )}
        </View>
        {right}
      </View>
    </View>
  );
}

// A bar's title as text: the bar's own, or part of a titleElement.
export function AppBarTitle({ title, large = false }: Pick<Props, 'title' | 'large'>) {
  const { colors } = useAppTheme();

  return (
    <ScrollingText
      accessibilityRole="header"
      variant={large ? 'headlineMedium' : 'titleLarge'}
      on={colors.surface}
    >
      {title}
    </ScrollingText>
  );
}

const styles = StyleSheet.create({
  // An icon button's touch area brings its icon 16 in from the screen's edge.
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 64,
    paddingHorizontal: space.xs,
    paddingVertical: space.xs,
  },
  // With nothing before it, the title starts where the sections' titles do.
  noLeft: {
    paddingLeft: space.lg + textInset,
  },
  title: {
    flex: 1,
    justifyContent: 'center',
  },
  // On one line, so the title stands where it does without a detail.
  titleAndDetail: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'baseline',
    gap: space.sm,
  },
  detail: {
    flexShrink: 1,
  },
});
