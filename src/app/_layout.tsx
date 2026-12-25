import { GoogleSansFlex_400Regular } from '@expo-google-fonts/google-sans-flex/400Regular';
import { GoogleSansFlex_500Medium } from '@expo-google-fonts/google-sans-flex/500Medium';
import { GoogleSansFlex_700Bold } from '@expo-google-fonts/google-sans-flex/700Bold';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { useFonts } from 'expo-font';
import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState, type ComponentProps } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AppBar } from '@/components/app-bar';
import { AppText } from '@/components/app-text';
import { DialogHost } from '@/components/dialog-host';
import { IconButton } from '@/components/icon-button';
import { KeypadHost } from '@/components/keypad';
import { RestNotificationSync } from '@/components/rest-notification-sync';
import { problemOpeningData } from '@/core/tracker';
import { database } from '@/database';
import { FinishOnboardingContext, loadOnboardingDone, saveOnboardingDone } from '@/onboarding';
import { fonts, navigationThemeFor, space, useAppTheme } from '@/theme';
import { useResumeWorkoutOnLaunch } from '@/use-resume-workout-on-launch';
import migrations from '../../drizzle/migrations';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { colors, dark } = useAppTheme();
  const migration = useMigrations(database, migrations);
  // Why the data can't be opened, if it can't: a migration failed, or a newer
  // version of the app wrote it, which the migrations finish without noticing.
  const cantOpen = useMemo((): CantOpen | undefined => {
    if (migration.error) {
      // Drizzle's own message is the statement that failed, and its cause why.
      const { cause, message } = migration.error;
      return { why: migrationFailed, error: cause instanceof Error ? cause.message : message };
    }
    if (!migration.success) return undefined;
    const why = problemOpeningData(database, migrations.journal.entries.length);
    return why === undefined ? undefined : { why };
  }, [migration.error, migration.success]);
  const [onboarded, setOnboarded] = useState<boolean>();
  // The fonts all text is set in. Should they fail to load, the phone's own
  // font stands in rather than the app never opening.
  const [fontsLoaded, fontsFailed] = useFonts({
    [fonts.regular]: GoogleSansFlex_400Regular,
    [fonts.medium]: GoogleSansFlex_500Medium,
    [fonts.bold]: GoogleSansFlex_700Bold,
  });

  useEffect(() => {
    loadOnboardingDone()
      .then(setOnboarded)
      .catch(() => setOnboarded(false));
  }, []);

  const ready =
    migration.success &&
    cantOpen === undefined &&
    onboarded !== undefined &&
    (fontsLoaded || fontsFailed !== null);
  const resumeChecked = useResumeWorkoutOnLaunch(ready && onboarded === true);

  // Kept up until any Workout left in progress is on its way back, rather than
  // showing Today first.
  const canHideSplash = cantOpen !== undefined || (ready && (!onboarded || resumeChecked));
  useEffect(() => {
    if (canHideSplash) SplashScreen.hide();
  }, [canHideSplash]);

  async function finishOnboarding() {
    await saveOnboardingDone();
    setOnboarded(true);
  }

  // Nothing reads the database until its migrations have been applied, or at
  // all when they leave it something this app can't use.
  if (cantOpen !== undefined) return <CantOpenData {...cantOpen} />;
  if (!ready) return null;

  return (
    // Swipes, such as between a Workout's Exercises, are recognised under it.
    // Its surface shows where the number keypad is still sliding in.
    <GestureHandlerRootView style={[styles.root, { backgroundColor: colors.surface }]}>
      <ThemeProvider value={navigationThemeFor(dark)}>
        <FinishOnboardingContext value={finishOnboarding}>
          {/* The number keypad docks below the screens, which shrink for it. */}
          <KeypadHost>
            <Stack
              screenOptions={{
                // Every screen's bar is the app's own, flat on the screen's surface.
                header: props => <StackAppBar {...props} />,
                contentStyle: { backgroundColor: colors.surface },
              }}
            >
              <Stack.Protected guard={onboarded}>
                <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                <Stack.Screen name="settings" options={{ title: 'Settings' }} />
                <Stack.Screen name="macro-targets" options={{ title: 'Macro targets' }} />
                <Stack.Screen name="exercises/new" options={{ title: 'New exercise' }} />
                {/* A screen named after what it opens, here and below, has a blank
                    title until that's loaded, so no stand-in word shows first. */}
                <Stack.Screen name="exercises/[id]" options={{ title: '' }} />
                <Stack.Screen name="categories/new" options={{ title: 'New category' }} />
                <Stack.Screen name="categories/muscle-groups" options={{ title: '' }} />
                <Stack.Screen name="splits/new" options={{ title: 'New split' }} />
                <Stack.Screen name="splits/built-in" options={{ title: 'Built-in split' }} />
                <Stack.Screen name="splits/[id]" options={{ title: '' }} />
                <Stack.Screen
                  name="splits/choose-category"
                  options={{ title: 'Add category', presentation: 'modal' }}
                />
                <Stack.Screen name="day/[date]" options={{ title: 'Day' }} />
                <Stack.Screen name="progress/all" options={{ title: 'Exercises' }} />
                <Stack.Screen name="progress/[exerciseId]" options={{ title: '' }} />
                <Stack.Screen name="weigh-ins" options={{ title: 'Weigh-ins' }} />
                <Stack.Screen name="meals/[id]" options={{ title: '' }} />
                <Stack.Screen name="meals/food-item" options={{ title: '' }} />
                <Stack.Screen
                  name="meals/choose-food"
                  options={{ title: 'Add food', presentation: 'modal' }}
                />
                <Stack.Screen name="meals/portion" options={{ title: '' }} />
                <Stack.Screen
                  name="meals/choose-past-meal"
                  options={{ title: 'Copy a past meal', presentation: 'modal' }}
                />
                <Stack.Screen name="saved-foods/index" options={{ title: 'Saved foods' }} />
                <Stack.Screen name="saved-foods/new" options={{ title: 'New saved food' }} />
                <Stack.Screen name="saved-foods/[id]" options={{ title: '' }} />
                {/* The Workout takes over the screen, covering the tabs. */}
                <Stack.Screen
                  name="workout/index"
                  options={{ title: 'Workout', presentation: 'fullScreenModal' }}
                />
                <Stack.Screen name="workout/choose-exercise" options={{ presentation: 'modal' }} />
                <Stack.Screen
                  name="workout/interval-block"
                  options={{ title: 'New interval block', presentation: 'modal' }}
                />
                {/* A finished Workout, opened from History to edit. */}
                <Stack.Screen name="workout/[id]" options={{ title: '' }} />
                <Stack.Screen
                  name="workout/category"
                  options={{ title: 'Category', presentation: 'modal' }}
                />
                <Stack.Screen
                  name="workout/repeat"
                  options={{ title: 'Repeat a workout', presentation: 'modal' }}
                />
              </Stack.Protected>
              <Stack.Protected guard={!onboarded}>
                <Stack.Screen name="onboarding" options={{ headerShown: false }} />
              </Stack.Protected>
            </Stack>
          </KeypadHost>
          {onboarded && <RestNotificationSync />}
          {/* Over every screen, so a question or a refusal shows wherever it's raised. */}
          <DialogHost />
        </FinishOnboardingContext>
        <StatusBar style="auto" />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

// What the Stack hands the function that draws a screen's bar.
type StackOptions = Exclude<
  NonNullable<ComponentProps<typeof Stack>['screenOptions']>,
  (...args: never[]) => unknown
>;
type StackBarProps = Parameters<NonNullable<StackOptions['header']>>[0];

// A screen's bar: its title, the way back before it and the screen's own
// actions after it. A screen that slid up over the others closes with an X;
// any other goes back with an arrow.
function StackAppBar({ options, route, back, navigation }: StackBarProps) {
  const { colors } = useAppTheme();
  const title =
    typeof options.headerTitle === 'string' ? options.headerTitle : (options.title ?? route.name);
  const slidUp = options.presentation === 'modal' || options.presentation === 'fullScreenModal';
  const item = { canGoBack: back !== undefined, tintColor: colors.onSurface };

  return (
    <AppBar
      title={title}
      titleElement={
        typeof options.headerTitle === 'function'
          ? options.headerTitle({ children: title, tintColor: colors.onSurface })
          : undefined
      }
      left={
        options.headerLeft
          ? options.headerLeft(item)
          : back && (
              <IconButton
                icon={slidUp ? 'close' : 'arrow_back'}
                label={slidUp ? 'Close' : 'Back'}
                onPress={navigation.goBack}
              />
            )
      }
      right={options.headerRight?.(item)}
    />
  );
}

type CantOpen = {
  // Why, and what the lifter can do about it.
  why: string;
  // What went wrong in the database's own words, to send on when asking for
  // help.
  error?: string;
};

const migrationFailed =
  "Close Notch and open it again. If this keeps happening, update the app. Don't uninstall it, or your data will be lost.";

function CantOpenData({ why, error }: CantOpen) {
  const { colors } = useAppTheme();

  return (
    <ScrollView
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={styles.error}
    >
      <AppText variant="headlineSmall">Couldn't open your data</AppText>
      <AppText tone="muted">{why}</AppText>
      {error !== undefined && (
        <AppText variant="bodySmall" tone="muted" selectable>
          {error}
        </AppText>
      )}
      <StatusBar style="auto" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  // In the middle of the screen, and scrolling once it's longer than that.
  error: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: space.xl,
    gap: space.sm,
  },
});
