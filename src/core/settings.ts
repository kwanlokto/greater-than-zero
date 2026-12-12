// The lifter's settings: the display unit, the rest timer, the default rest
// and the Macro targets. One row, which a migration inserts.

import { and, isNotNull } from 'drizzle-orm';

import { requireValidMacroTargets, type MacroTargets } from './food';
import { settings, workouts, type WeightUnit } from './schema';
import { inProgress } from './session-history';
import type { TrackerDatabase } from './tracker';

export function createSettings(db: TrackerDatabase) {
  async function getFallbackRestSeconds(): Promise<number> {
    const [row] = await db
      .select({ defaultRestSeconds: settings.defaultRestSeconds })
      .from(settings);
    return row.defaultRestSeconds;
  }

  async function getRestTimerOn(): Promise<boolean> {
    const [row] = await db.select({ restTimerOn: settings.restTimerOn }).from(settings);
    return row.restTimerOn;
  }

  async function getMacroTargets(): Promise<MacroTargets> {
    const [row] = await db
      .select({
        calories: settings.caloriesTarget,
        protein: settings.proteinTarget,
        carbs: settings.carbsTarget,
        fat: settings.fatTarget,
      })
      .from(settings);
    return row;
  }

  async function getDisplayUnit(): Promise<WeightUnit> {
    const [row] = await db.select({ displayUnit: settings.displayUnit }).from(settings);
    return row.displayUnit;
  }

  const commands = {
    getDisplayUnit,

    // The rest for Exercises without their own length.
    getFallbackRestSeconds,

    async setDisplayUnit(unit: WeightUnit): Promise<void> {
      await db.update(settings).set({ displayUnit: unit });
    },

    // Whether a logged Set starts a rest. On until the lifter switches it off.
    getRestTimerOn,

    // Switched off, a logged Set starts no rest, and the rest running in the
    // Workout in progress ends now, taking its countdown and notification
    // with it. Switched on, nothing starts until the next Set is logged. The
    // rest lengths stay as they were either way.
    async setRestTimerOn(on: boolean): Promise<void> {
      db.transaction(tx => {
        tx.update(settings).set({ restTimerOn: on }).run();
        if (on) return;
        tx.update(workouts)
          .set({ restEndsAt: null })
          .where(and(inProgress(), isNotNull(workouts.restEndsAt)))
          .run();
      });
    },

    getMacroTargets,

    // Replaces all four; null leaves one unset. Enforces problemWithMacroTargets.
    async setMacroTargets(targets: MacroTargets): Promise<void> {
      const { calories, protein, carbs, fat } = requireValidMacroTargets(targets);
      await db.update(settings).set({
        caloriesTarget: calories,
        proteinTarget: protein,
        carbsTarget: carbs,
        fatTarget: fat,
      });
    },
  };

  return { commands, getDisplayUnit, getFallbackRestSeconds, getRestTimerOn, getMacroTargets };
}
