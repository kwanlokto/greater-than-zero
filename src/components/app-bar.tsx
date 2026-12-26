import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { space, useAppTheme } from '@/theme';

type Props = {
  title: string;
  // A line under the title, e.g. the date under "Today".
  subtitle?: string;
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
export function AppBar({ title, subtitle, large = false, titleElement, left, right }: Props) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ backgroundColor: colors.surface, paddingTop: insets.top }}>
      <View style={[styles.bar, !left && styles.noLeft]}>
        {left}
        <View style={styles.title}>
          {titleElement ?? <AppBarTitle title={title} large={large} />}
          {subtitle !== undefined && (
            <AppText variant="bodyMedium" tone="muted" numberOfLines={1}>
              {subtitle}
            </AppText>
          )}
        </View>
        {right}
      </View>
    </View>
  );
}

// A bar's title as text: the bar's own, or part of a titleElement.
export function AppBarTitle({ title, large = false }: Pick<Props, 'title' | 'large'>) {
  return (
    <AppText
      accessibilityRole="header"
      variant={large ? 'headlineMedium' : 'titleLarge'}
      numberOfLines={1}
    >
      {title}
    </AppText>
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
  noLeft: {
    paddingLeft: space.lg,
  },
  title: {
    flex: 1,
    justifyContent: 'center',
  },
});
