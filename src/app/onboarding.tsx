import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { MacroTargetsForm } from '@/components/macro-targets-form';
import { unitNames } from '@/components/unit-picker';
import { Wordmark } from '@/components/wordmark';
import { weightUnits, type MacroTargets, type WeightUnit } from '@/core/tracker';
import { tracker } from '@/database';
import { useFinishOnboarding } from '@/onboarding';
import { runOrAlert } from '@/run-or-alert';
import { alpha, radius, space, useAppTheme } from '@/theme';
import { useGuardedPress } from '@/use-guarded-press';

const noTargets: MacroTargets = { calories: null, protein: null, carbs: null, fat: null };

// First launch: the unit the lifter lifts in, then their daily Macro targets,
// which they may skip.
export default function OnboardingScreen() {
  const { colors } = useAppTheme();
  const finishOnboarding = useFinishOnboarding();
  const [step, setStep] = useState<'unit' | 'targets'>('unit');

  async function chooseUnit(unit: WeightUnit) {
    if (await runOrAlert("Couldn't save the unit", () => tracker.setDisplayUnit(unit))) {
      setStep('targets');
    }
  }

  async function saveTargets(targets: MacroTargets) {
    if (await runOrAlert("Couldn't save the targets", () => tracker.setMacroTargets(targets))) {
      await finishOnboarding();
    }
  }

  if (step === 'unit') {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.surface }]}>
        {/* The wordmark at the top, the question at the bottom, by the thumb. */}
        <View style={styles.unitStep}>
          <Wordmark height={32} color={colors.onSurface} />
          <View style={styles.question}>
            <StepCount step={1} />
            <AppText accessibilityRole="header" variant="headlineMedium">
              Which unit do you lift in?
            </AppText>
            <View style={styles.units}>
              {weightUnits.map(unit => (
                <UnitTile key={unit} unit={unit} onPress={() => chooseUnit(unit)} />
              ))}
            </View>
            <AppText variant="bodyMedium" tone="muted">
              You can change this later in Settings.
            </AppText>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.surface }]}>
      <ScrollView contentContainerStyle={styles.scrolling} keyboardShouldPersistTaps="handled">
        <StepCount step={2} />
        <AppText accessibilityRole="header" variant="headlineMedium">
          Daily targets
        </AppText>
        <AppText>How much do you aim to eat each day?</AppText>
        <AppText variant="bodyMedium" tone="muted">
          Optional: leave any blank, or skip them. You can set them later in Settings.
        </AppText>
        <MacroTargetsForm initial={noTargets} submitLabel="Save targets" onSubmit={saveTargets} />
        <Button variant="text" label="Skip for now" onPress={finishOnboarding} />
      </ScrollView>
    </SafeAreaView>
  );
}

function StepCount({ step }: { step: number }) {
  return (
    <AppText variant="labelLarge" tone="primary">
      Step {step} of 2
    </AppText>
  );
}

// One of the two units, as a tile to tap: choosing it moves on, so it's a
// button rather than a switch between the two. A second tap while it's saved
// is ignored.
function UnitTile({ unit, onPress }: { unit: WeightUnit; onPress: () => Promise<void> }) {
  const { colors } = useAppTheme();
  const { press, busy } = useGuardedPress(onPress);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unitNames[unit]}
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={press}
      android_ripple={{ color: alpha(colors.onSecondaryContainer, 0.12) }}
      style={[styles.unit, { backgroundColor: colors.secondaryContainer }]}
    >
      <AppText variant="headlineMedium" style={{ color: colors.onSecondaryContainer }}>
        {unit}
      </AppText>
      <AppText variant="bodyMedium" style={{ color: colors.onSecondaryContainer }}>
        {unitNames[unit]}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  unitStep: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: space.xl,
    paddingTop: space.xxl,
    paddingBottom: space.xl,
  },
  question: {
    gap: space.lg,
  },
  units: {
    flexDirection: 'row',
    gap: space.md,
  },
  unit: {
    flex: 1,
    justifyContent: 'flex-end',
    minHeight: 120,
    borderRadius: radius.xl,
    padding: space.lg,
    overflow: 'hidden',
  },
  scrolling: {
    padding: space.xl,
    gap: space.lg,
  },
});
