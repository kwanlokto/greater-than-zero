import type { Workout } from '@/core/tracker';
import { inProgressTitle, loggedSetsOf } from '@/workout-labels';

// A link beside the first section's title. Splits is always there, last, so
// it's in the same place whatever leads.
export type TodayAction = 'start another' | 'splits';

// What leads Today, in its first section: the Workout in progress, the one
// finished today, or the ways to start one. `actions` are the section's own.
export type TodayLead =
  // Its name, or its day when it's backfilled, and how many Sets are logged.
  // The ways to start another stay, disabled.
  | {
      show: 'in progress';
      sectionTitle: string;
      title: string;
      sets: string;
      actions: TodayAction[];
      startDisabled: true;
    }
  | { show: 'done'; sectionTitle: string; workout: Workout; actions: TodayAction[] }
  | {
      show: 'start';
      sectionTitle: string;
      actions: TodayAction[];
      startDisabled: false;
    };

type TodayState = {
  inProgress: Workout | null;
  // The Workout finished last today, if any.
  doneToday: Workout | undefined;
  // The lifter chose "Start another" under the Workout done today.
  startingAnother: boolean;
};

export function todayLead({ inProgress, doneToday, startingAnother }: TodayState): TodayLead {
  if (inProgress) {
    return {
      show: 'in progress',
      sectionTitle: "Today's workout",
      title: inProgressTitle(inProgress),
      sets: loggedSetsOf(inProgress),
      // Changing a Split starts nothing, so it stays.
      actions: ['splits'],
      startDisabled: true,
    };
  }
  if (doneToday && !startingAnother) {
    return {
      show: 'done',
      sectionTitle: "Today's workout",
      workout: doneToday,
      actions: ['start another', 'splits'],
    };
  }
  return {
    show: 'start',
    sectionTitle: 'Start a workout',
    actions: ['splits'],
    startDisabled: false,
  };
}

// Today's tab, by its route's name.
const todayTab = 'index';

// Whether the Workout bar shows on the tab with this route name. Today has
// the In progress card in its place.
export function showsWorkoutBar(tab: string): boolean {
  return tab !== todayTab;
}
