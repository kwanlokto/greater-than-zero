import {
  endsAs,
  groupsOf,
  pageHolding,
  readClock,
  type ClockReading,
  type EntryToLog,
  type IntervalBlock,
  type WorkoutToLog,
} from '@/core/tracker';
import { dropSetOffer, nextSetOf } from '@/next-set';
import { doAnotherFirstHint, doneLabel } from '@/workout-labels';

// The Workout screen (S09) as pages the lifter swipes between: each page
// reached, in the Workout's order, up to the latest, then the end once it's
// reached. A page is an Exercise on its own, a Superset, its Exercises
// together, or an Interval block. Worked out here from the Workout as read,
// so the screen only draws it.

// One page: an Exercise or a Superset, an Interval block, or the end, past
// the last. Each has a key that stays its own while the Workout changes
// around it: its first Exercise's entry ID.
export type WorkoutPage =
  | {
      kind: 'exercise';
      key: string;
      // Its Exercises, in order: one, or a Superset's. Each is drawn as the
      // current Exercise, which a page on screen has, so one a swipe or a
      // chip brings in looks as it will once it's there.
      entries: EntryToLog[];
      // The Exercise due, of those, as the Workout's read says: the current
      // one when the page is on screen, and otherwise the one coming to it
      // would make current.
      entry: EntryToLog;
      done: DoneButton;
      // Whose Set Drop set is offered for, by entry ID (see dropSetOffer).
      dropSetFor: string | undefined;
    }
  | {
      kind: 'block';
      key: string;
      // Its Exercises, in the block's order.
      entries: EntryToLog[];
      block: IntervalBlock;
      // Whether it can be pressed depends on the time (see blockPageAt).
      done: Pick<DoneButton, 'label' | 'isLast' | 'turnsTo'>;
    }
  | { kind: 'end'; key: 'end' };

// The button in the same place on every page (ADR 0004): what it says, "Next
// exercise: …" naming the page it goes to, or "Done" from the last, which goes
// to the end.
export type DoneButton = {
  label: string;
  isLast: boolean;
  // On a page before the latest, the key of the page after it, which the
  // button turns to as a swipe would, ending nothing. Undefined on the latest
  // page, where it's Done: it ends the page's Exercises and moves on.
  turnsTo?: string;
  // On the latest page, once each of its Exercises has a Set; always before it.
  enabled: boolean;
  // Once another Set of each of its Exercises would be a Set more, and moving
  // on is the thing to do.
  filled: boolean;
};

// Where each page stands on the stepper: done once it has Sets, or its block
// is started, here when it's on screen, to do otherwise.
export type Step = 'done' | 'here' | 'to do';

export type WorkoutPages = {
  // The pages the lifter can reach, in order: a swipe goes from one to the
  // next. Forward goes only as far as the latest page, or the end once it's
  // reached.
  pages: WorkoutPage[];
  // The page the Workout is on; -1 in an empty Workout, which has none.
  shown: number;
  // Do another first, the button that puts the latest page off for another
  // Exercise, by its TalkBack hint; null where it isn't offered. It's on the
  // latest page only while it's on screen, and only until something is done
  // there: a Set of any of its Exercises, or its block started. From then on
  // Done is the way on (#94).
  doAnotherFirst: string | null;
  // One step for each of the Workout's pages, in its order, and the line
  // under them: "3 of 6", "3 of 6 · Superset" on one, or "All 6" at the end.
  // Like Do another first, they follow the page a swipe brings in.
  steps: Step[];
  stepLine: string;
};

// `swipedTo` is the key of the page a swipe has turned to, while the Workout
// is still moving there: the stepper follows the swipe at once, rather than
// a moment later, once the Workout has moved and been read again.
export function workoutPages(workout: WorkoutToLog, swipedTo?: string): WorkoutPages {
  const { currentEntryId, latestEntryId, endReached } = workout;
  const all = groupsOf(workout.entries);
  const holding = (id: string | null) => all.findIndex(page => page.some(entry => entry.id === id));
  const latest = holding(latestEntryId);
  const current = holding(currentEntryId);
  const reached = endReached ? all : all.slice(0, latest + 1);
  const next = all[holding(workout.nextEntryId)];
  // What the button says on a page reached, and where it turns to from one
  // before the latest: the page after it, or the end once that's reached.
  const doneSays = (index: number) => {
    const goesTo = index === latest ? next : all[index + 1];
    return {
      label: doneLabel(goesTo),
      isLast: goesTo === undefined,
      turnsTo: index === latest ? undefined : (goesTo?.[0].id ?? 'end'),
    };
  };
  const pages: WorkoutPage[] = [
    ...reached.map((page, index): WorkoutPage => {
      const entries = page.map(drawn);
      const block = entries[0].inBlock?.block;
      if (block) {
        return {
          kind: 'block',
          key: page[0].id,
          entries,
          block,
          done: doneSays(index),
        };
      }
      return {
        kind: 'exercise',
        key: page[0].id,
        entries,
        entry: entries.find(entry => entry.isDue) ?? entries[0],
        done: {
          ...doneSays(index),
          enabled: index !== latest || entries.every(entry => entry.sets.length > 0),
          filled: entries.every(entry => nextSetOf(entry)?.isSetMore ?? false),
        },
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
  const page = onScreen !== -1 ? pages[onScreen] : undefined;
  const isSuperset = page?.kind === 'exercise' && page.entries.length > 1;

  return {
    pages,
    shown,
    // On the latest page, before a Set is logged there or its block started,
    // as Done moves on from then.
    doAnotherFirst:
      page !== undefined &&
      page.kind !== 'end' &&
      onScreen === latest &&
      !page.entries.some(somethingDone)
        ? doAnotherFirstHint(page.entries)
        : null,
    steps: all.map((page, index) =>
      index === onScreen ? 'here' : page.some(somethingDone) ? 'done' : 'to do',
    ),
    stepLine:
      onScreen !== -1
        ? `${onScreen + 1} of ${count}${isSuperset ? ' · Superset' : ''}`
        : count === 1
          ? '1 of 1'
          : `All ${count}`,
  };
}

// An Exercise drawn as the current one (see WorkoutPage).
function drawn(entry: EntryToLog): EntryToLog {
  return { ...entry, state: 'current' };
}

// Whether an Exercise has a Set, or its block is started.
function somethingDone(entry: EntryToLog): boolean {
  return endsAs(entry) === 'done';
}

// A block's page at a moment: where its clock stands; its button, filled once
// the block is over, and pressable then too, or on a page before the latest
// whenever a swipe is; and whether a swipe can leave it, which it can't while
// the clock runs, so a stray one doesn't take the lifter away mid-block. The
// page draws it again each time it reads the clock.
export type BlockPageNow = { reading: ClockReading; done: DoneButton; swipes: boolean };

export function blockPageAt(
  page: Extract<WorkoutPage, { kind: 'block' }>,
  now: Date,
): BlockPageNow {
  const { settings, clock } = page.block;
  const reading = readClock(settings, page.entries.length, clock, now);
  const over = reading.phase === 'done';
  const running = clock.startedAt !== null && !reading.paused && !over;
  return {
    reading,
    done: {
      ...page.done,
      enabled: page.done.turnsTo === undefined ? over : !running,
      filled: over,
    },
    swipes: !running,
  };
}

// What the screen keeps of the latest page while it's on screen, to tell the
// moment its plan becomes done: its key, the Exercise due, which moving on
// goes through, whether every one of its Exercises has its plan done, and
// whether a drop set is under way on it, which holds the Workout there.
// Null on any other page.
export type PlanWatch = {
  pageKey: string;
  entryId: string;
  planDone: boolean;
  dropUnderWay: boolean;
} | null;

export function planWatchOf(workout: WorkoutToLog): PlanWatch {
  const { currentEntryId, latestEntryId } = workout;
  if (currentEntryId === null) return null;
  const page = pageHolding(workout.entries, currentEntryId);
  if (!page.some(entry => entry.id === latestEntryId) || page[0].inBlock) return null;
  return {
    pageKey: page[0].id,
    entryId: currentEntryId,
    planDone: page.every(entry => nextSetOf(drawn(entry))?.planDone ?? false),
    dropUnderWay: page.some(entry => entry.dropUnderWay),
  };
}

// Whether the Workout moves on by itself, as Done would: the moment the latest
// page's plan becomes done, the last planned Set of its last Exercise to
// finish one logged, or a planned drop ending it cancelled, with a Set from
// each plan logged (see NextSet.planDone). Not for a Set more, nor for a page
// with an Exercise that had nothing planned, nor on an earlier page, nor with
// a drop set under way, the lifter having pressed Drop set after the last
// planned Set.
export function movesOnByItself(before: PlanWatch, after: PlanWatch): boolean {
  return (
    before !== null &&
    after !== null &&
    before.pageKey === after.pageKey &&
    !before.planDone &&
    after.planDone &&
    !after.dropUnderWay
  );
}

// How long the screen waits after the plan becomes done before moving on, so
// the lifter sees the Set they logged land.
export const moveOnDelayMs = 1000;
