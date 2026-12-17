import type { Workout } from '@/core/tracker';
import { blockLines } from '@/interval-block-labels';
import { nextUpIn, type NextUpOrder, nextUpOrder, nothingNextUp } from '@/split-labels';
import { doneWorkoutSummary, inProgressTitle, loggedSetsOf } from '@/workout-labels';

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
      workout: Workout;
      title: string;
      sets: string;
      actions: TodayAction[];
      startDisabled: true;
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
      startDisabled: false;
      // Under Next up: the Split's Categories in order, the next one marked.
      order: NextUpOrder | null;
      // In place of Next up, when nothing is: why, on a card that opens the
      // Splits, or the empty one that's switched on.
      nothingNextUp: { title: string; detail: string; emptySplitId: string | null } | null;
    };

// The active Split, as Today reads it: its name and its Categories in order.
type ActiveSplit = {
  id: string;
  name: string;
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
      note: activeSplit && nextUp ? nextUpIn(activeSplit.name, nextUp.name) : null,
    };
  }
  const categories = activeSplit?.entries.map(({ category }) => category) ?? [];
  const nextIndex = categories.findIndex(({ id }) => id === nextUp?.id);
  // The section is the Split's while it has Categories to suggest. Otherwise
  // the card says "Start a workout", so the section doesn't.
  const following = activeSplit && categories.length > 0;
  return {
    show: 'start',
    sectionTitle: following ? activeSplit.name : "Today's workout",
    actions: ['splits'],
    startDisabled: false,
    // A Split of one Category has no order to show.
    order:
      categories.length < 2 || nextIndex === -1
        ? null
        : nextUpOrder(categories.map(({ name }) => name), nextIndex),
    nothingNextUp: following
      ? null
      : { ...nothingNextUp(activeSplit), emptySplitId: activeSplit?.id ?? null },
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
