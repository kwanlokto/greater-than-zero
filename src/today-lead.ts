import type { Workout } from '@/core/tracker';
import { blockLines } from '@/interval-block-labels';
import { nextUpIn, nothingNextUp } from '@/split-labels';
import { doneWorkoutSummary, inProgressTitle, loggedSetsOf } from '@/workout-labels';

// A link beside the first section's title. The Splits aren't one: they're in
// the Library, a tab of their own.
export type TodayAction = 'start another';

// What leads Today, in its first section: the Workout in progress, the one
// finished today, or the ways to start one. `actions` are the section's own.
export type TodayLead =
  // Its name, or its day when it's backfilled, and how many Sets are logged.
  // The ways to start another go, so Today fits a small phone: only one
  // Workout can be in progress.
  | {
      show: 'in progress';
      sectionTitle: string;
      workout: Workout;
      title: string;
      sets: string;
      actions: TodayAction[];
    }
  | {
      show: 'done';
      sectionTitle: string;
      workout: Workout;
      actions: TodayAction[];
      // Under the Workout: what's next up, and from which Split.
      note: string | null;
    }
  | {
      show: 'start';
      sectionTitle: string;
      actions: TodayAction[];
      // In place of Next up, when nothing is: why, on a card that opens the
      // empty Split that's switched on, when it's the lifter's own, or else the
      // Library's Splits.
      nothingNextUp: { title: string; detail: string; emptySplitId: string | null } | null;
    };

// The active Split, as Today reads it: its name and its Categories in order,
// and whether it's a built-in one, which S33 doesn't open.
type ActiveSplit = {
  id: string;
  name: string;
  builtIn: boolean;
  entries: { category: { id: string; name: string } }[];
};

type TodayState = {
  inProgress: Workout | null;
  // The Workout finished last today, if any.
  doneToday: Workout | undefined;
  // The lifter chose "Start another" under the Workout done today.
  startingAnother: boolean;
  // Null with none switched on.
  activeSplit: ActiveSplit | null;
  // The Category next up from it. Null with no active Split, or an empty one.
  nextUp: { id: string; name: string } | null;
};

export function todayLead({
  inProgress,
  doneToday,
  startingAnother,
  activeSplit,
  nextUp,
}: TodayState): TodayLead {
  if (inProgress) {
    return {
      show: 'in progress',
      sectionTitle: "Today's workout",
      workout: inProgress,
      title: inProgressTitle(inProgress),
      sets: loggedSetsOf(inProgress),
      actions: [],
    };
  }
  if (doneToday && !startingAnother) {
    return {
      show: 'done',
      sectionTitle: "Today's workout",
      workout: doneToday,
      actions: ['start another'],
      note: activeSplit && nextUp ? nextUpIn(activeSplit.name, nextUp.name) : null,
    };
  }
  // The section is the Split's while it has Categories to suggest. Otherwise
  // the card says "Start a workout", so the section doesn't. The Split's
  // order isn't on Today, for room: it's on the Library's Splits.
  const following = activeSplit && activeSplit.entries.length > 0;
  return {
    show: 'start',
    sectionTitle: following ? activeSplit.name : "Today's workout",
    actions: [],
    nothingNextUp: following
      ? null
      : {
          ...nothingNextUp(activeSplit),
          emptySplitId: activeSplit && !activeSplit.builtIn ? activeSplit.id : null,
        },
  };
}

// The line on the card of the Workout done today: what each Interval block
// came to, then its times and counts, all on one line. It's cut short at the
// end, so a result, which matters more, comes first.
export function doneTodayLine(workout: Workout, now: Date): string {
  return [...blockLines(workout.entries, now), doneWorkoutSummary(workout)].join(' · ');
}

// Today's tab, by its route's name.
const todayTab = 'index';

// Whether the Workout bar shows on the tab with this route name. Today has
// the In progress card in its place.
export function showsWorkoutBar(tab: string): boolean {
  return tab !== todayTab;
}
