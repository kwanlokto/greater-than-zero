import { pageHolding, type Tracker, type WorkoutToLog } from '@/core/tracker';
import { confirmAndRun, type Prompter } from '@/prompter';
import { doneLabel, shortDoneLabel, thisPage } from '@/workout-labels';

// How long the lifter has to say they're staying.
const secondsToAnswer = 10;

// Asks whether to stay on the Workout's page on screen, for a Set more, once
// its plan is done (see asksToStay): "Stay on Bench Press?". Otherwise it moves
// on, as Done would, to the next page or, from the last, the end. No answer
// moves on too, so a lifter who has put the phone down needn't pick it up.
// `signal` takes the question back, and so does any other question, as Finish
// pressed just before it came up asks one: either way it stays. Says which it
// was.
export async function stayOrMoveOn(
  tracker: Tracker,
  prompter: Prompter,
  workout: Pick<WorkoutToLog, 'entries' | 'currentEntryId' | 'nextEntryId'>,
  signal?: AbortSignal,
): Promise<'stayed' | 'moved on'> {
  const { entries, currentEntryId, nextEntryId } = workout;
  if (currentEntryId === null) return 'stayed';
  const next = pageHolding(entries, nextEntryId);
  const isLast = next.length === 0;
  const goesTo = isLast ? "That's every exercise." : doneLabel(next);
  const moved = await confirmAndRun(
    prompter,
    {
      title: `Stay on ${thisPage(pageHolding(entries, currentEntryId))}?`,
      message: goesTo,
      decline: 'Stay',
      accept: shortDoneLabel(next),
      countdown: {
        seconds: secondsToAnswer,
        message: isLast ? `${goesTo} Moving on in` : `${goesTo} in`,
      },
      signal,
      givesWay: true,
    },
    "Couldn't move on",
    () => tracker.endExercise(currentEntryId),
  );
  return moved ? 'moved on' : 'stayed';
}
