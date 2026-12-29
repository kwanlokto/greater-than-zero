import { useRouter } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { View, type ColorValue } from 'react-native';

import { AppBar } from '@/components/app-bar';
import { Icon, type IconName } from '@/components/icon';
import { IconButton } from '@/components/icon-button';
import { useKeypadOpen } from '@/components/keypad';
import { NavBar } from '@/components/nav-bar';
import { WorkoutBar } from '@/components/workout-bar';
import { formatLocalDateWithShortWeekday } from '@/dates';
import { useAppTheme } from '@/theme';
import { showsWorkoutBar } from '@/today-lead';
import { useToday } from '@/use-today';

// Drawn solid while its tab is open, where the icon has a solid form, so the
// open tab stands out by more than its colour.
function tabIcon(name: IconName) {
  return ({ color, focused }: { color: ColorValue; focused: boolean }) => (
    <Icon name={name} color={color} filled={focused} />
  );
}

// The Workout bar sits just above the tabs, so it shows on every tab but
// Today, where the In progress card leads instead. The number keypad covers
// both while it's open.
function TabBarWithWorkout(props: BottomTabBarProps) {
  const { colors } = useAppTheme();
  const keypadOpen = useKeypadOpen();
  const tab = props.state.routes[props.state.index].name;
  if (keypadOpen) return null;

  return (
    <View style={{ backgroundColor: colors.surface }}>
      {showsWorkoutBar(tab) && <WorkoutBar />}
      <NavBar {...props} />
    </View>
  );
}

export default function TabsLayout() {
  const { colors } = useAppTheme();

  return (
    <Tabs
      tabBar={props => <TabBarWithWorkout {...props} />}
      screenOptions={{
        // A tab's bar: its name, large, and the way to Settings.
        header: ({ options, route }) => (
          <AppBar large title={options.title ?? route.name} right={<SettingsButton />} />
        ),
        sceneStyle: { backgroundColor: colors.surface },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Today', header: () => <TodayAppBar />, tabBarIcon: tabIcon('today') }}
      />
      <Tabs.Screen
        name="library"
        options={{ title: 'Library', tabBarIcon: tabIcon('library_books') }}
      />
      <Tabs.Screen
        name="history"
        options={{ title: 'History', tabBarIcon: tabIcon('calendar_month') }}
      />
      <Tabs.Screen name="food" options={{ title: 'Food', tabBarIcon: tabIcon('restaurant') }} />
      <Tabs.Screen
        name="progress"
        options={{ title: 'Progress', tabBarIcon: tabIcon('monitoring') }}
      />
    </Tabs>
  );
}

function SettingsButton() {
  const router = useRouter();

  return (
    <IconButton
      icon="settings"
      label="Settings"
      tone="muted"
      // navigate, not push, so a double tap can't open Settings twice.
      onPress={() => router.navigate('/settings')}
    />
  );
}

// "Today" with the date beside it, so the screen below needn't say it. Its
// weekday is cut short, to fit a narrow phone with large text.
function TodayAppBar() {
  const today = useToday();

  return (
    <AppBar
      large
      title="Today"
      detail={formatLocalDateWithShortWeekday(today)}
      right={<SettingsButton />}
    />
  );
}
