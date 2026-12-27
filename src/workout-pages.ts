import {
  groupsOf,
  isDone,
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
      done: DoneButton | null;
      // Whose Set Drop set is offered for, by entry ID (see dropSetOffer).
      dropSetFor: string | undefined;
    }
  | {
      kind: 'block';
      key: string;
      // Its Exercises, in the block's order.
      entries: EntryToLog[];
      block: IntervalBlock;
      // Done, under the latest page; null on any other. Whether it can be
      // pressed depends on the time (see blockPageAt).
      done: Pick<DoneButton, 'label'> | null;
    }
  | { kind: 'end'; key: 'end' };

// Done, under the latest page: what it says, naming the page it goes to (see
// doneLabel); whether it can be pressed, once each of its Exercises is done,
// with a working Set; and whether it's filled, once another Set of each would
// be a Set more and moving on is the thing to do.
export type DoneButton = { label: string; enabled: boolean; filled: boolean };

// Where each page stands on the stepper: done once one of its Exercises is,
// with a working Set, or its block is started; here when it's on screen; to do
// otherwise, warmed up or not.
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
  // there: a working Set of any of its Exercises, or its block started. From
  // then on Done is the way on (#94). Warming up takes it away no more than it
  // lets Done be pressed. In a Superset one Exercise done takes it away while
  // Done waits for the rest: one that can't be done now is taken out of the
  // Superset, to come next.
  doAnotherFirst: string | null;
  // One step for each of the Workout's pages, in its order, and the line
  // under them: "3 of 6", or "All 6" at the end. Like Do another first, they
  // follow the page a swipe brings in.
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
  const label = doneLabel(all[holding(workout.nextEntryId)]);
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
          done: index === latest ? { label } : null,
        };
      }
      return {
        kind: 'exercise',
        key: page[0].id,
        entries,
        entry: entries.find(entry => entry.isDue) ?? entries[0],
        done:
          index === latest
            ? {
                label,
                enabled: entries.every(isDone),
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
  const page = onScreen !== -1 ? pages[onScreen] : undefined;

  return {
    pages,
    shown,
    // On the latest page, before a working Set is logged there or its block
    // started, as Done moves on from then.
    doAnotherFirst:
      page !== undefined &&
      page.kind !== 'end' &&
      onScreen === latest &&
      !page.entries.some(isDone)
        ? doAnotherFirstHint(page.entries)
        : null,
    steps: all.map((page, index) =>
      index === onScreen ? 'here' : page.some(isDone) ? 'done' : 'to do',
    ),
    stepLine: onScreen !== -1 ? `${onScreen + 1} of ${count}` : count === 1 ? '1 of 1' : `All ${count}`,
  };
}

// An Exercise drawn as the current one (see WorkoutPage).
function drawn(entry: EntryToLog): EntryToLog {
  return { ...entry, state: 'current' };
}

// A block's page at a moment: where its clock stands; Done, on the latest
// page, pressable and filled once the block is over; and whether a swipe can
// leave it, which it can't while the clock runs, so a stray one doesn't take
// the lifter away mid-block. The page draws it again each time it reads the
// clock.
export type BlockPageNow = { reading: ClockReading; done: DoneButton | null; swipes: boolean };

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
    done: page.done === null ? null : { ...page.done, enabled: over, filled: over },
    swipes: !running,
  };
}
