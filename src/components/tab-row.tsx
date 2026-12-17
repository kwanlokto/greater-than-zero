import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { minTouch, ripple, useAppTheme } from '@/theme';

type Tab<K extends string> = { key: K; label: string };

type Props<K extends string> = {
  tabs: readonly Tab<K>[];
  selected: K;
  onSelect: (key: K) => void;
};

// Tabs across the top of a screen, each showing its own part of it: Material's
// primary tabs. The open one's label is in the accent, with a bar under it as
// wide as the label. They're tapped, not swiped, so a sideways drag on what's
// below never changes tab.
export function TabRow<K extends string>({ tabs, selected, onSelect }: Props<K>) {
  const { colors } = useAppTheme();

  return (
    <View
      accessibilityRole="tablist"
      style={[styles.row, { borderBottomColor: colors.outlineVariant }]}
    >
      {tabs.map(({ key, label }) => {
        const open = key === selected;
        const color = open ? colors.primary : colors.onSurfaceVariant;

        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: open }}
            onPress={() => onSelect(key)}
            android_ripple={ripple(color)}
            style={styles.tab}
          >
            <View style={styles.label}>
              <AppText variant="titleSmall" numberOfLines={1} style={{ color }}>
                {label}
              </AppText>
              {/* There from the first render, see-through until its tab is
                  open, as the navigation bar's pill is: Android draws a view
                  that turns up on a later render without its rounded
                  corners. */}
              <View
                collapsable={false}
                style={[
                  styles.indicator,
                  { backgroundColor: open ? colors.primary : 'transparent' },
                ]}
              />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

// Material's: a 3 dp bar with its top corners rounded.
const indicator = 3;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tab: {
    flex: 1,
    height: minTouch,
    alignItems: 'center',
  },
  // As wide as the label, the full height of the tab, so the bar under it
  // sits on the tab's bottom edge.
  label: {
    height: '100%',
    justifyContent: 'center',
  },
  indicator: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: indicator,
    borderTopLeftRadius: indicator,
    borderTopRightRadius: indicator,
  },
});
