import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { alpha, maxFontScale, radius, space, type, useAppTheme } from '@/theme';

// The tabs along the bottom of the screen: Material's navigation bar. The open
// tab's icon sits in a pill, and each tab's `tabBarIcon` draws its icon solid
// while it's open.
export function NavBar({ state, descriptors, navigation, insets }: BottomTabBarProps) {
  const { colors } = useAppTheme();

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        { backgroundColor: colors.surfaceContainer, paddingBottom: insets.bottom },
      ]}
    >
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const focused = state.index === index;
        const label = options.title ?? route.name;
        const color = focused ? colors.onSecondaryContainer : colors.onSurfaceVariant;

        const open = () => {
          const press = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !press.defaultPrevented) navigation.navigate(route.name, route.params);
        };

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
            accessibilityState={{ selected: focused }}
            onPress={open}
            onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            style={styles.tab}
          >
            {({ pressed }) => (
              <>
                {/* A view of its own from the first render, see-through until
                    its tab is open: Android builds a view that only starts
                    drawing on a later render from that render's changes
                    alone, so a tab opened after the bar was up got the
                    pill's colour without its rounded corners (as the
                    calendar's days did). */}
                <View
                  collapsable={false}
                  style={[
                    styles.pill,
                    { backgroundColor: focused ? colors.secondaryContainer : 'transparent' },
                  ]}
                >
                  {/* The press shows on the pill, open or not, as Material's
                      navigation bar has it, rather than over the whole tab.
                      There from the first render too, for the same reason. */}
                  <View
                    collapsable={false}
                    style={[
                      styles.pressed,
                      {
                        backgroundColor: pressed ? alpha(colors.onSurface, 0.12) : 'transparent',
                      },
                    ]}
                  />
                  {options.tabBarIcon?.({ focused, color, size: 24 })}
                </View>
                <Text
                  maxFontSizeMultiplier={maxFontScale}
                  numberOfLines={1}
                  style={[
                    type.labelMedium,
                    { color: focused ? colors.onSurface : colors.onSurfaceVariant },
                  ]}
                >
                  {label}
                </Text>
              </>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    minHeight: 80,
  },
  pill: {
    width: 64,
    height: 32,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The pressed tab's wash, filling the pill.
  pressed: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.full,
  },
});
