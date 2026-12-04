import {
  dayNumberOf,
  endsAs,
  type ExerciseEntry,
  type ExerciseState,
  type PlannedSet,
  type Workout,
  type WorkoutSet,
} from '@/core/tracker';
import { formatLocalDate, formatLocalDateWithWeekday, formatTimeOfDay } from '@/dates';

// The mark at the start of each Set's row: W for a warm-up, and the working
// Sets numbered among themselves. Any planned Sets follow, numbered on from the
// logged ones, a planned warm-up marked W too.
export function setLabels(
  sets: Pick<WorkoutSet, 'isWarmUp'>[],
  planned: Pick<PlannedSet, 'isWarmUp'>[] = [],
): string[] {
  let working = 0;
  const label = (set: { isWarmUp: boolean }) => (set.isWarmUp ? 'W' : String(++working));
  return [...sets.map(label), ...planned.map(label)];
}

// The heading over the current Exercise's next Set. While Sets are planned,
// it's the first planned one, and the heading says where it stands among
// those of its kind, warm-ups and working Sets counted apart as setLabels
// numbers them: "Warm-up 1 of 2", "Set 2 of 4". The total takes in the Sets
// logged beyond the plan. With none planned, the next Set is a new one, and
// the heading is the number the next working Set gets, "Set 3", or "Warm-up"
// when the new one is marked as one.
export function nextSetHeading(
  sets: Pick<WorkoutSet, 'isWarmUp'>[],
  planned: Pick<PlannedSet, 'isWarmUp'>[],
  newSet: { isWarmUp: boolean } = { isWarmUp: false },
): string {
  const { isWarmUp, number } = nextSetPlace(sets, planned, newSet);
  if (planned.length === 0) return isWarmUp ? 'Warm-up' : `Set ${number}`;
  const total = number - 1 + ofKind(isWarmUp, planned);
  return `${isWarmUp ? 'Warm-up' : 'Set'} ${number} of ${total}`;
}

// The Set from last time that the next Set matches, to beat: last time's
// working Set in the same place, its second against "Set 2". None for a
// warm-up, as last time keeps working Sets only, nor past the Sets it had.
export function lastTimeForNextSet<T>(
  lastTime: T[],
  sets: Pick<WorkoutSet, 'isWarmUp'>[],
  planned: Pick<PlannedSet, 'isWarmUp'>[],
  newSet: { isWarmUp: boolean } = { isWarmUp: false },
): T | undefined {
  const { isWarmUp, number } = nextSetPlace(sets, planned, newSet);
  return isWarmUp ? undefined : lastTime[number - 1];
}

// Where the current Exercise's next Set stands: whether it's a warm-up, and
// its number among those of its kind, as setLabels numbers them. While Sets
// are planned it's the first planned one; with none, it's a new one, a
// working Set unless marked as a warm-up.
function nextSetPlace(
  sets: Pick<WorkoutSet, 'isWarmUp'>[],
  planned: Pick<PlannedSet, 'isWarmUp'>[],
  newSet: { isWarmUp: boolean },
): { isWarmUp: boolean; number: number } {
  const isWarmUp = planned[0]?.isWarmUp ?? newSet.isWarmUp;
  return { isWarmUp, number: ofKind(isWarmUp, sets) + 1 };
}

// How many of these Sets are warm-ups, or working Sets.
function ofKind(isWarmUp: boolean, list: { isWarmUp: boolean }[]): number {
  return list.filter(set => set.isWarmUp === isWarmUp).length;
}

// When a Workout took place, e.g. "6:00 PM – 7:05 PM". A backfilled one's
// times are only when it was entered, so they aren't shown.
export function workoutTimes(workout: Workout): string {
  const { startedAt, finishedAt } = workout;
  if (workout.isBackfilled) return 'Added later';
  return finishedAt
    ? `${formatTimeOfDay(startedAt)} – ${formatTimeOfDay(finishedAt)}`
    : formatTimeOfDay(startedAt);
}

// "Workout for 10 Sep" while backfilling, naming the day it's being added to;
// undefined for a Workout being done now.
export function backfillTitle(workout: Workout): string | undefined {
  return workout.isBackfilled ? `Workout for ${formatLocalDate(workout.localDate)}` : undefined;
}

// What a Workout is called, wherever it's shown: its Category, e.g. "Push", or
// "Workout" when it has none.
export function workoutName(workout: Pick<Workout, 'categoryName'>): string {
  return workout.categoryName ?? 'Workout';
}

// "Bench Press, Dip": the Exercises in a Workout, in order, each once. Shown
// wherever a Workout is offered to start from, so it's never started blind.
export function workoutExercises(workout: Pick<Workout, 'entries'>): string {
  return [...new Set(workout.entries.map(entry => entry.exercise.name))].join(', ');
}

// A finished Workout in a line, under its name on Today: when it took place,
// then how much was done, e.g. "6:00 PM – 7:05 PM · 3 exercises · 9 sets". An
// Exercise done twice counts once, one skipped not at all, and warm-ups count
// as Sets, as they do on the Workout bar.
export function doneWorkoutSummary(workout: Workout): string {
  const done = workout.entries.filter(entry => entry.state === 'done');
  const exercises = new Set(done.map(entry => entry.exercise.id)).size;
  const sets = workout.entries.reduce((count, entry) => count + entry.sets.length, 0);
  return [
    workoutTimes(workout),
    exercises === 1 ? '1 exercise' : `${exercises} exercises`,
    setCount(sets),
  ].join(' · ');
}

// "1 set", "4 sets": warm-ups count as Sets.
export function setCount(sets: number): string {
  return sets === 1 ? '1 set' : `${sets} sets`;
}

// What the current Exercise's logged Sets fold behind, above its next Set:
// "2 sets logged".
export function loggedSetCount(sets: number): string {
  return `${setCount(sets)} logged`;
}

// What each part of a Workout in progress is headed, where they're listed.
export const stateTitles: Record<ExerciseState, string> = {
  done: 'Done',
  current: 'Current',
  'to do': 'To do',
  skipped: 'Skipped',
};

// What finishing a Workout leaves undone, for the lifter to hear first: the
// Exercises with no Set logged, which stay in it, skipped, for its next
// repeat. Undefined when every one has a Set.
export function exercisesNotDone(workout: Pick<Workout, 'entries'>): string | undefined {
  const notDone = workout.entries.filter(entry => endsAs(entry) === 'skipped').length;
  if (notDone === 0) return undefined;
  return notDone === 1 ? "1 exercise wasn't done." : `${notDone} exercises weren't done.`;
}

// The button that ends the current Exercise for today: "Skip" before a Set is
// logged for it and "Done" after, naming the Exercise it goes to, e.g.
// "Done · next: Cable Fly", unless none is left to do.
export function moveOnLabel(
  current: Pick<ExerciseEntry, 'sets'>,
  next: Pick<ExerciseEntry, 'exercise'> | undefined,
): string {
  const end = endsAs(current) === 'done' ? 'Done' : 'Skip';
  return next ? `${end} · next: ${next.exercise.name}` : end;
}

// The button that opens the chooser instead: before a Set, to do another
// Exercise first and come back to this one; after, to choose what's next.
export function otherExerciseLabel(current: Pick<ExerciseEntry, 'sets'>): string {
  return endsAs(current) === 'done' ? 'Choose another' : 'Do another first';
}

// How far along a Workout in progress is, at the top of its screen: "1 done ·
// 3 to do", the current Exercise counting as to do until the lifter moves on,
// then "· 1 skipped" when any are.
export function workoutProgress(workout: Pick<Workout, 'entries'>): string {
  const count = (...states: ExerciseState[]) =>
    workout.entries.filter(entry => states.includes(entry.state)).length;
  const skipped = count('skipped');
  return [
    `${count('done')} done`,
    `${count('to do', 'current')} to do`,
    ...(skipped > 0 ? [`${skipped} skipped`] : []),
  ].join(' · ');
}

// What stands in for the Sets of an Exercise with none logged: "Skipped", or
// how many are planned, e.g. "3 sets planned", or "No sets yet".
export function unloggedLine(entry: Pick<ExerciseEntry, 'state' | 'plannedSets'>): string {
  if (entry.state === 'skipped') return 'Skipped';
  const planned = entry.plannedSets.length;
  if (planned === 0) return 'No sets yet';
  return planned === 1 ? '1 set planned' : `${planned} sets planned`;
}

// How long ago a Workout on `localDate` was done, against today: "today",
// "yesterday", "9 days ago", then its date once two weeks have passed.
export function lastDone(localDate: string, today: string): string {
  const days = dayNumberOf(today) - dayNumberOf(localDate);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return days < 14 ? `${days} days ago` : formatLocalDate(localDate);
}

// The line under a finished Workout's name when it's opened to edit: its date,
// then when it took place, e.g. "Saturday 12 Sep · 6:00 PM – 7:05 PM".
export function finishedWorkoutWhen(workout: Workout): string {
  return `${formatLocalDateWithWeekday(workout.localDate)} · ${workoutTimes(workout)}`;
}
