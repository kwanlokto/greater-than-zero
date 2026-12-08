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
            android_ripple={{ color: alpha(colors.onSurface, 0.12), borderless: true, radius: 40 }}
            style={styles.tab}
          >
            <View
              style={[styles.pill, focused && { backgroundColor: colors.secondaryContainer }]}
            >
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
});
