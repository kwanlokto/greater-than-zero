import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { RestNotificationSync } from '@/components/rest-notification-sync';
import { problemOpeningData } from '@/core/tracker';
import { database } from '@/database';
import { FinishOnboardingContext, loadOnboardingDone, saveOnboardingDone } from '@/onboarding';
import { navigationThemeFor, space, useAppTheme } from '@/theme';
import { useResumeWorkoutOnLaunch } from '@/use-resume-workout-on-launch';
import migrations from '../../drizzle/migrations';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { colors, dark } = useAppTheme();
  const migration = useMigrations(database, migrations);
  // Why the data can't be opened, if it can't: a migration failed, or a newer
  // version of the app wrote it, which the migrations finish without noticing.
  const cantOpen = useMemo(() => {
    if (migration.error) return migration.error.message;
    if (!migration.success) return undefined;
    return problemOpeningData(database, migrations.journal.entries.length);
  }, [migration.error, migration.success]);
  const [onboarded, setOnboarded] = useState<boolean>();

  useEffect(() => {
    loadOnboardingDone()
      .then(setOnboarded)
      .catch(() => setOnboarded(false));
  }, []);

  const ready = migration.success && cantOpen === undefined && onboarded !== undefined;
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
  if (cantOpen !== undefined) return <CantOpenData why={cantOpen} />;
  if (!ready) return null;

  return (
    <ThemeProvider value={navigationThemeFor(dark)}>
      <FinishOnboardingContext value={finishOnboarding}>
        <Stack
          screenOptions={{
            // Headers sit flat on the screen's own background.
            headerStyle: { backgroundColor: colors.background },
            headerShadowVisible: false,
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: '700' },
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          <Stack.Protected guard={onboarded}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="settings" options={{ title: 'Settings' }} />
            <Stack.Screen name="macro-targets" options={{ title: 'Macro targets' }} />
            <Stack.Screen name="exercises/index" options={{ title: 'Exercise library' }} />
            <Stack.Screen name="exercises/new" options={{ title: 'New exercise' }} />
            <Stack.Screen name="exercises/[id]" options={{ title: 'Edit exercise' }} />
            <Stack.Screen name="categories/index" options={{ title: 'Categories' }} />
            <Stack.Screen name="rotations/index" options={{ title: 'Rotations' }} />
            <Stack.Screen name="rotations/new" options={{ title: 'New rotation' }} />
            <Stack.Screen name="rotations/[id]" options={{ title: 'Rotation' }} />
            <Stack.Screen
              name="rotations/choose-category"
              options={{ title: 'Add category', presentation: 'modal' }}
            />
            <Stack.Screen name="day/[date]" options={{ title: 'Day' }} />
            <Stack.Screen name="progress/all" options={{ title: 'Exercises' }} />
            <Stack.Screen name="progress/[exerciseId]" options={{ title: 'Progress' }} />
            <Stack.Screen name="weigh-ins" options={{ title: 'Weigh-ins' }} />
            <Stack.Screen name="meals/[id]" options={{ title: 'Meal' }} />
            <Stack.Screen name="meals/food-item" options={{ title: 'Food' }} />
            <Stack.Screen
              name="meals/choose-food"
              options={{ title: 'Add food', presentation: 'modal' }}
            />
            <Stack.Screen name="meals/portion" options={{ title: 'Add food' }} />
            <Stack.Screen
              name="meals/choose-past-meal"
              options={{ title: 'Copy a past meal', presentation: 'modal' }}
            />
            <Stack.Screen name="saved-foods/index" options={{ title: 'Saved foods' }} />
            <Stack.Screen name="saved-foods/new" options={{ title: 'New saved food' }} />
            <Stack.Screen name="saved-foods/[id]" options={{ title: 'Saved food' }} />
            {/* The Workout takes over the screen, covering the tabs. */}
            <Stack.Screen
              name="workout/index"
              options={{ title: 'Workout', presentation: 'fullScreenModal' }}
            />
            <Stack.Screen name="workout/choose-exercise" options={{ presentation: 'modal' }} />
            <Stack.Screen
              name="workout/overview"
              options={{ title: 'Workout overview', presentation: 'modal' }}
            />
            {/* A finished Workout, opened from History to edit. */}
            <Stack.Screen name="workout/[id]" options={{ title: 'Workout' }} />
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
        {onboarded && <RestNotificationSync />}
      </FinishOnboardingContext>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}

function CantOpenData({ why }: { why: string }) {
  const { colors } = useAppTheme();

  return (
    <View style={[styles.error, { backgroundColor: colors.background }]}>
      <AppText variant="heading">Couldn't open your data</AppText>
      <AppText tone="muted">{why}</AppText>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  error: {
    flex: 1,
    justifyContent: 'center',
    padding: space.xl,
    gap: space.sm,
  },
});
