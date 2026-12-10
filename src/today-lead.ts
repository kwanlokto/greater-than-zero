import type { Workout } from '@/core/tracker';
import { inProgressTitle, loggedSetsOf } from '@/workout-labels';

// What leads Today, in its first section: the Workout in progress, the one
// finished today, or the ways to start one. `action` is the section's own.
export type TodayLead =
  // Its name, or its day when it's backfilled, and how many Sets are logged.
  // The ways to start another stay, disabled.
  | {
      show: 'in progress';
      sectionTitle: string;
      title: string;
      sets: string;
      action: null;
      startDisabled: true;
    }
  | { show: 'done'; sectionTitle: string; workout: Workout; action: 'start another' }
  // With nothing next up, the section points the way to a Split.
  | {
      show: 'start';
      sectionTitle: string;
      action: 'pick a split' | null;
      startDisabled: false;
    };

type TodayState = {
  inProgress: Workout | null;
  // The Workout finished last today, if any.
  doneToday: Workout | undefined;
  // The lifter chose "Start another" under the Workout done today.
  startingAnother: boolean;
  hasNextUp: boolean;
};

export function todayLead({
  inProgress,
  doneToday,
  startingAnother,
  hasNextUp,
}: TodayState): TodayLead {
  if (inProgress) {
    return {
      show: 'in progress',
      sectionTitle: "Today's workout",
      title: inProgressTitle(inProgress),
      sets: loggedSetsOf(inProgress),
      action: null,
      startDisabled: true,
    };
  }
  if (doneToday && !startingAnother) {
    return {
      show: 'done',
      sectionTitle: "Today's workout",
      workout: doneToday,
      action: 'start another',
    };
  }
  return {
    show: 'start',
    sectionTitle: 'Start a workout',
    action: hasNextUp ? null : 'pick a split',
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
