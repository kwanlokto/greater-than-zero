import type { Workout } from '@/core/tracker';
import { backfillTitle, loggedSetCount, workoutName } from '@/workout-labels';

// What leads Today: the Workout in progress, the one finished today, or the
// ways to start one.
export type TodayLead =
  // Its name, or its day when it's backfilled, and how many Sets are logged.
  | { show: 'in progress'; title: string; sets: string }
  | { show: 'done' }
  // With nothing next up, the section points the way to a Split.
  | { show: 'start'; pickSplit: boolean };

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
    const logged = inProgress.entries.reduce((count, entry) => count + entry.sets.length, 0);
    return {
      show: 'in progress',
      title: backfillTitle(inProgress) ?? workoutName(inProgress),
      sets: loggedSetCount(logged),
    };
  }
  if (doneToday && !startingAnother) return { show: 'done' };
  return { show: 'start', pickSplit: !hasNextUp };
}

// Whether the Workout bar shows on the tab with this route name. Today has
// the In progress card in its place.
export function showsWorkoutBar(tab: string): boolean {
  return tab !== 'index';
}

// What TalkBack says of a way to start while a Workout is in progress, which
// it can't start. Nothing on screen says it.
export const startDisabledHint = 'Finish or discard the workout in progress first';
