import {
  dueOn,
  pageHolding,
  pagesOf,
  type EntryToLog,
  type TurnFacts,
  type WorkoutToLog,
} from '@/core/tracker';
import { dropSetOffer, nextSetOf } from '@/next-set';
import { doneLabel } from '@/workout-labels';

// The Workout screen (S09) as pages the lifter swipes between: each page
// reached, in the Workout's order, up to the latest, then the end once it's
// reached. A page is an Exercise on its own, or a Superset, its Exercises
// together. Worked out here from the Workout as read, so the screen only
// draws it.

// One page: an Exercise or a Superset, or the end, past the last. Each has a
// key that stays its own while the Workout changes around it: its first
// Exercise's entry ID.
export type WorkoutPage =
  | {
      kind: 'exercise';
      key: string;
      // Its Exercises, in order: one, or a Superset's. Each is drawn as the
      // current Exercise, which a page on screen has, so one a swipe or a
      // chip brings in looks as it will once it's there.
      entries: EntryToLog[];
      // The Exercise due, of those: the current one when the page is on
      // screen, and otherwise the one coming to it would make current.
      entry: EntryToLog;
      done: DoneButton | null;
      // Whose Set Drop set is offered for, by entry ID (see dropSetOffer).
      dropSetFor: string | undefined;
    }
  | { kind: 'end'; key: 'end' };

// Done, under the latest page: what it says, naming the page it goes to;
// whether it can be pressed, once each of its Exercises has a Set; and
// whether it's filled, once another Set of each would be a Set more and
// moving on is the thing to do.
export type DoneButton = { label: string; enabled: boolean; filled: boolean };

// Where each page stands on the stepper: done once it has Sets, here when
// it's on screen, to do otherwise.
export type Step = 'done' | 'here' | 'to do';

export type WorkoutPages = {
  // The pages the lifter can reach, in order: a swipe goes from one to the
  // next. Forward goes only as far as the latest page, or the end once it's
  // reached.
  pages: WorkoutPage[];
  // The page the Workout is on; -1 in an empty Workout, which has none.
  shown: number;
  // Switch exercise, on the latest page only while it's on screen.
  showsSwitch: boolean;
  // One step for each of the Workout's pages, in its order, and the line
  // under them: "3 of 6", or "All 6" at the end. Like Switch exercise, they
  // follow the page a swipe brings in.
  steps: Step[];
  stepLine: string;
};

// `swipedTo` is the key of the page a swipe has turned to, while the Workout
// is still moving there: the stepper follows the swipe at once, rather than
// a moment later, once the Workout has moved and been read again.
export function workoutPages(workout: WorkoutToLog, swipedTo?: string): WorkoutPages {
  const { currentEntryId, latestEntryId, endReached } = workout;
  const all = pagesOf(workout.entries);
  const holding = (id: string | null) => all.findIndex(page => page.some(entry => entry.id === id));
  const latest = holding(latestEntryId);
  const current = holding(currentEntryId);
  const reached = endReached ? all : all.slice(0, latest + 1);
  const next = all[holding(workout.nextEntryId)];
  const pages: WorkoutPage[] = [
    ...reached.map((page, index): WorkoutPage => {
      const entries = page.map(drawn);
      const due =
        index === current
          ? entries.find(entry => entry.id === currentEntryId)!
          : dueOn(entries.map(turnFactsOf)).entry;
      return {
        kind: 'exercise',
        key: page[0].id,
        entries,
        entry: due,
        done:
          index === latest
            ? {
                label: doneLabel(next),
                enabled: entries.every(entry => entry.sets.length > 0),
                filled: entries.every(entry => nextSetOf(entry)?.isSetMore ?? false),
              }
            : null,
        dropSetFor: dropSetOffer(entries),
      };
    }),
    ...(endReached ? [{ kind: 'end' as const, key: 'end' as const }] : []),
  ];
  const shown = current !== -1 ? current : pages.length - 1;
  // The page on screen, as the stepper has it; -1 at the end.
  const swiped = pages.findIndex(page => page.key === swipedTo);
  const onScreen = swiped === -1 ? current : pages[swiped].kind === 'end' ? -1 : swiped;
  const count = all.length;

  return {
    pages,
    shown,
    showsSwitch: onScreen !== -1 && onScreen === latest,
    steps: all.map((page, index) =>
      index === onScreen ? 'here' : page.some(entry => entry.sets.length > 0) ? 'done' : 'to do',
    ),
    stepLine: onScreen !== -1 ? `${onScreen + 1} of ${count}` : count === 1 ? '1 of 1' : `All ${count}`,
  };
}

// An Exercise drawn as the current one (see WorkoutPage).
function drawn(entry: EntryToLog): EntryToLog {
  return { ...entry, state: 'current' };
}

// What decides whose turn it is on a Superset's page, from the entry as read.
function turnFactsOf(entry: EntryToLog): TurnFacts & { entry: EntryToLog } {
  return {
    id: entry.id,
    hasSets: entry.sets.length > 0,
    supersetId: entry.supersetId,
    workingSets: entry.sets.filter(set => !set.isWarmUp && !set.isDrop).length,
    plannedLeft: entry.plannedSets.length,
    dropPlannedNext: entry.plannedSets[0]?.isDrop ?? false,
    entry,
  };
}

// What the screen keeps of the latest page while it's on screen, to tell the
// moment its plan becomes done: its key, the Exercise due, which moving on
// goes through, and whether every one of its Exercises has its plan done.
// Null on any other page.
export type PlanWatch = { pageKey: string; entryId: string; planDone: boolean } | null;

export function planWatchOf(workout: WorkoutToLog): PlanWatch {
  const { currentEntryId, latestEntryId } = workout;
  if (currentEntryId === null) return null;
  const page = pageHolding(workout.entries, currentEntryId);
  if (!page.some(entry => entry.id === latestEntryId)) return null;
  return {
    pageKey: page[0].id,
    entryId: currentEntryId,
    planDone: page.every(entry => nextSetOf(drawn(entry))?.planDone ?? false),
  };
}

// Whether the Workout moves on by itself, as Done would: the moment the latest
// page's plan becomes done, the last planned Set of its last Exercise to
// finish one logged or skipped, with a Set from each plan logged (see
// NextSet.planDone). Not for a Set more, nor for a page with an Exercise that
// had nothing planned, nor on an earlier page, nor for every planned Set
// skipped with none logged.
export function movesOnByItself(before: PlanWatch, after: PlanWatch): boolean {
  return (
    before !== null &&
    after !== null &&
    before.pageKey === after.pageKey &&
    !before.planDone &&
    after.planDone
  );
}

// How long the screen waits after the plan becomes done before moving on, so
// the lifter sees the Set they logged land.
export const moveOnDelayMs = 1000;
