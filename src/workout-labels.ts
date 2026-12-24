import {
  dayNumberOf,
  describeLoad,
  describeSet,
  endsAs,
  groupsOf,
  readClock,
  type EntryToLog,
  type ExerciseEntry,
  type LastTime,
  type TrackingType,
  type UsualLength,
  type Workout,
  type WorkoutSet,
} from '@/core/tracker';
import { counted } from '@/counted';
import { formatLocalDate, formatLocalDateWithWeekday, formatTimeOfDay } from '@/dates';
import { formatElapsed } from '@/durations';
import { blockIdsOf, formatNames } from '@/interval-block-labels';
import { unbroken } from '@/text';

// Where a Set stands among its Exercise's Sets: a warm-up, which takes no
// number; working Set `set`, the working Sets numbered among themselves; or
// drop `drop` of working Set `set`, numbered among the drops of the Set it
// follows.
export type SetPlace =
  | { kind: 'warm-up' }
  | { kind: 'working'; set: number }
  | { kind: 'drop'; set: number; drop: number };

// Each of an Exercise's Sets' places, in order (see SetPlace): the one rule
// that numbers Sets, for their labels, and the Next set's heading and Last
// time. A warm-up doesn't part a Set from its drops.
export function setPlaces(sets: Pick<WorkoutSet, 'isWarmUp' | 'isDrop'>[]): SetPlace[] {
  let set = 0;
  let drop = 0;
  return sets.map((each): SetPlace => {
    if (each.isWarmUp) return { kind: 'warm-up' };
    if (each.isDrop) return { kind: 'drop', set, drop: ++drop };
    drop = 0;
    return { kind: 'working', set: ++set };
  });
}

// The place a Set logged next would take, of this kind (see SetPlace): a
// warm-up, the next working Set, or the next drop of the last working Set,
// after its drops so far.
export function nextPlace(
  sets: Pick<WorkoutSet, 'isWarmUp' | 'isDrop'>[],
  kind: SetPlace['kind'],
): SetPlace {
  const next = { isWarmUp: kind === 'warm-up', isDrop: kind === 'drop' };
  return setPlaces([...sets, next])[sets.length];
}

// The mark a Set's place gives its row: W for a warm-up, a working Set's
// number, and D and its number for a drop.
export function placeLabel(place: SetPlace): string {
  if (place.kind === 'warm-up') return 'W';
  return place.kind === 'drop' ? `D${place.drop}` : String(place.set);
}

// The mark at the start of each logged Set's row (see placeLabel): "W", "1",
// "D1", "D2", "2".
export function setLabels(sets: Pick<WorkoutSet, 'isWarmUp' | 'isDrop'>[]): string[] {
  return setPlaces(sets).map(placeLabel);
}

// How much either side of the median a range goes: a little for Workouts
// of the same kind, more for the Category's, which may hold other Exercises.
const sameKindMargin = 5;
const categoryMargin = 15;

// About how long a Workout takes, as a range of minutes around its Usual
// length's median, e.g. "50–60 min", or "40–70 min" from the Category's.
// The median goes to the nearest 5 minutes first, never under 5, so both
// ends are on 5s and the range is even either side.
export function lengthRange({ median, sameKind }: UsualLength): string {
  const middle = Math.max(5, Math.round(median / 60_000 / 5) * 5);
  const margin = sameKind ? sameKindMargin : categoryMargin;
  return `${Math.max(5, middle - margin)}–${middle + margin} min`;
}

// A line about a Workout to start, led by about how long it takes, e.g.
// "50–60 min · Bench Press, Dip": first, so a long line can't hide it. The
// line alone with no Usual length to go by.
export function withUsualLength(line: string, usualLength: UsualLength | null | undefined): string {
  return usualLength ? `${lengthRange(usualLength)} · ${line}` : line;
}

// A line on its own about how long a Workout takes, under Repeat on a past
// Workout (S11) or under "Start new workout" on a Category's list (S38):
// "Usually takes 50–60 min", or "Push workouts take 40–70 min" for a range
// from the Category, so it reads as the rougher one. Undefined with no Usual length
// to go by.
export function usuallyTakes(
  usualLength: UsualLength | null | undefined,
  categoryName: string | null,
): string | undefined {
  if (!usualLength) return undefined;
  const range = lengthRange(usualLength);
  return usualLength.sameKind || categoryName === null
    ? `Usually takes ${range}`
    : `${categoryName} workouts take ${range}`;
}

// The Next up card's label: "Next up · 50–60 min", or "Next up" with no
// Usual length to go by. Here, as the card's detail line is full.
export function nextUpLabel(usualLength: UsualLength | null): string {
  return usualLength ? `Next up · ${lengthRange(usualLength)}` : 'Next up';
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

// "Push for 10 Sep" while backfilling, or "Workout for 10 Sep" in no Category,
// naming the day it's being added to; undefined for a Workout being done now.
export function backfillTitle(workout: Workout): string | undefined {
  return workout.isBackfilled
    ? `${workoutName(workout)} for ${formatLocalDate(workout.localDate)}`
    : undefined;
}

// What a Workout in progress is headed: its name, with the day it's for when
// backfilled.
export function inProgressTitle(workout: Workout): string {
  return backfillTitle(workout) ?? workoutName(workout);
}

// What a Workout is called, wherever it's shown: its Category, e.g. "Push", or
// "Workout" when it has none.
export function workoutName(workout: Pick<Workout, 'categoryName'>): string {
  return workout.categoryName ?? 'Workout';
}

// A line of a recorded Exercise (see recordedLines): Sets in a row at one
// weight, a warm-up's marked, or a drop under its Set.
export type RecordedLine = { text: string; kind: 'working' | 'warm-up' | 'drop' };

// An Exercise's Sets as History writes them, a line per weight: Sets in a row
// of one kind at the same weight share a line, their reps in turn, "65 kg ×
// 8, 8". A warm-up is a line of its own kind, and each drop a line under the
// Set it drops from, which a Set after it doesn't join, so the line stays
// that Set's.
export function recordedLines(
  trackingType: TrackingType,
  sets: Pick<WorkoutSet, 'weight' | 'displayWeight' | 'reps' | 'isWarmUp' | 'isDrop'>[],
): RecordedLine[] {
  const lines: (RecordedLine & { load: string; reps: number[]; dropped: boolean })[] = [];
  for (const set of sets) {
    const load = describeLoad(trackingType, set);
    const kind = set.isDrop ? 'drop' : set.isWarmUp ? 'warm-up' : 'working';
    const last = lines[lines.length - 1];
    if (kind === 'drop') {
      if (last) last.dropped = true;
    } else if (last && last.kind === kind && last.load === load && !last.dropped) {
      last.reps.push(set.reps);
      continue;
    }
    lines.push({ text: '', kind, load, reps: [set.reps], dropped: false });
  }
  return lines.map(({ kind, load, reps }) => ({
    kind,
    text: `${load.charAt(0).toUpperCase()}${load.slice(1)} × ${reps.join(', ')}`,
  }));
}

// What a Workout holds, a line for each thing done in it, in order: an
// Exercise by name, a Superset's joined, "Lateral Raise + Triceps Pushdown",
// and an Interval block by its format, "EMOM · Kettlebell Swing, Box Jump".
// A line the Workout holds twice is listed once. Shown wherever a Workout is
// offered to start from, so it's never started blind.
export function exerciseLines(
  entries: Pick<ExerciseEntry, 'id' | 'supersetId' | 'intervalBlockId' | 'inBlock' | 'exercise'>[],
): string[] {
  const lines = groupsOf(entries).map(group => {
    const names = group.map(entry => entry.exercise.name);
    const block = group[0].inBlock?.block;
    return block ? `${formatNames[block.settings.format]} · ${names.join(', ')}` : names.join(' + ');
  });
  return [...new Set(lines)];
}

// The first `most` of those lines, and how many more there are, for a list
// of Workouts that keeps each short.
export function firstLines(lines: string[], most: number): { lines: string[]; more: number } {
  // "and 1 more" takes a line as the one it stands for would.
  if (lines.length <= most + 1) return { lines, more: 0 };
  return { lines: lines.slice(0, most), more: lines.length - most };
}

// A finished Workout in a line, under its name on Today: when it took place,
// then how much was done, e.g. "6:00 PM – 7:05 PM · 3 exercises · 9 sets". An
// Exercise done twice counts once, one skipped not at all, and warm-ups count
// as Sets, as they do on the Workout bar. Its Interval blocks have lines of
// their own (see blockLines), so their Exercises aren't counted here, and a
// Workout of blocks alone has only its times.
export function doneWorkoutSummary(workout: Workout): string {
  const done = workout.entries.filter(entry => entry.state === 'done' && !entry.inBlock);
  const exercises = new Set(done.map(entry => entry.exercise.id)).size;
  const sets = workout.entries.reduce((count, entry) => count + entry.sets.length, 0);
  return [
    workoutTimes(workout),
    ...(exercises > 0 ? [counted(exercises, 'exercise')] : []),
    ...(sets > 0 ? [setCount(sets)] : []),
  ].join(' · ');
}

// "1 set", "4 sets": warm-ups count as Sets.
export function setCount(sets: number): string {
  return sets === 1 ? '1 set' : `${sets} sets`;
}

// What the current Exercise's logged Sets fold behind, above its next Set:
// "2 sets logged". Said before the first too, so the line is there from the
// start and the next Set doesn't move down when it's logged.
export function loggedSetCount(sets: number): string {
  return sets === 0 ? 'No sets logged yet' : `${setCount(sets)} logged`;
}

// The same, for every Set logged in a Workout, with the Interval blocks
// started, whose work isn't Sets: "4 sets logged · 1 interval block started".
export function loggedSetsOf(workout: Pick<Workout, 'entries'>): string {
  const sets = workout.entries.reduce((count, entry) => count + entry.sets.length, 0);
  const started = blockIdsOf(
    workout.entries.filter(entry => entry.inBlock?.block.clock.startedAt),
  ).size;
  if (started === 0) return loggedSetCount(sets);
  const blocks = `${counted(started, 'interval block')} started`;
  return sets === 0 ? blocks : `${loggedSetCount(sets)} · ${blocks}`;
}

// How long a Workout in progress has run, "12:34": none for a backfilled one,
// whose times are only when it was typed in.
export function workoutElapsed(workout: Workout, now: Date): string | undefined {
  if (workout.isBackfilled) return undefined;
  return formatElapsed((now.getTime() - workout.startedAt.getTime()) / 1000);
}

// A Workout in progress in a line, on the Workout bar and Today's card: how
// long it has run, then what's logged, "12:34 · 4 sets logged".
export function inProgressLine(workout: Workout, now: Date): string {
  const elapsed = workoutElapsed(workout, now);
  return [...(elapsed ? [elapsed] : []), loggedSetsOf(workout)].join(' · ');
}

// What finishing a Workout leaves out, for the lifter to hear first: the
// Exercises with no Set logged, and the Interval blocks not started, which
// aren't kept in it. Undefined when every one has a Set or was started.
export function exercisesLeftOut(workout: Pick<Workout, 'entries'>): string | undefined {
  const skipped = workout.entries.filter(entry => endsAs(entry) === 'skipped');
  const exercises = skipped.filter(entry => !entry.inBlock).length;
  const blocks = blockIdsOf(skipped).size;
  const parts = [
    ...(exercises > 0 ? [`${counted(exercises, 'exercise')} with no sets`] : []),
    ...(blocks > 0 ? [`${counted(blocks, 'interval block')} not started`] : []),
  ];
  if (parts.length === 0) return undefined;
  return `${parts.join(' and ')} will be left out.`;
}

// What Finish workout? (D01) says first: what finishing leaves out (see
// exercisesLeftOut), and that the Interval block under way at `now`, started
// and not over, ends with it. Undefined when there's neither.
export function finishingMessage(workout: Pick<Workout, 'entries'>, now: Date): string | undefined {
  const underWay = groupsOf(workout.entries).some(group => {
    const block = group[0].inBlock?.block;
    if (!block?.clock.startedAt) return false;
    return readClock(block.settings, group.length, block.clock, now).phase !== 'done';
  });
  const parts = [
    exercisesLeftOut(workout),
    underWay ? 'The interval block under way will end, keeping what was done.' : undefined,
  ].filter(part => part !== undefined);
  return parts.length > 0 ? parts.join(' ') : undefined;
}

// The button that moves on from a page, naming the Exercise it goes to, e.g. "Next exercise: Cable Fly", or "Next: Superset" when it goes
// to one and "Next: Tabata" to an Interval block, by its format, neither being
// a single Exercise; "Done" from the last. `next` is the next page's Exercises.
export function doneLabel(
  next: Pick<ExerciseEntry, 'exercise' | 'inBlock'>[] | undefined,
): string {
  if (!next || next.length === 0) return 'Done';
  const block = next[0].inBlock?.block;
  if (block) return `Next: ${formatNames[block.settings.format]}`;
  return next.length > 1 ? 'Next: Superset' : `Next exercise: ${next[0].exercise.name}`;
}

// Do another first's TalkBack hint, naming what the page on screen puts off:
// "Picks an exercise to do now, with Bench Press after it", or "… with this
// superset after it" and "… with this Tabata after it", by its format. The
// button's name stays the words it shows. `page` is that page's Exercises.
export function doAnotherFirstHint(page: Pick<ExerciseEntry, 'exercise' | 'inBlock'>[]): string {
  const block = page[0].inBlock?.block;
  const after = block
    ? `this ${formatNames[block.settings.format]}`
    : page.length > 1
      ? 'this superset'
      : page[0].exercise.name;
  return `Picks an exercise to do now, with ${after} after it`;
}

// What stands in for the Sets of an Exercise with none logged: "Skipped", or
// how many are planned, e.g. "3 sets planned", or "No sets yet".
export function unloggedLine(entry: Pick<ExerciseEntry, 'state' | 'plannedSets'>): string {
  if (entry.state === 'skipped') return 'Skipped';
  const planned = entry.plannedSets.length;
  if (planned === 0) return 'No sets yet';
  return planned === 1 ? '1 set planned' : `${planned} sets planned`;
}

// In last time's place on the Workout screen for an Exercise or an Interval
// block with no last time, so the line is there on every page. It needn't be
// the first time: an Exercise done before only in a block or warmed up, or in
// a block of other Exercises, has none either.
export const noLastTimeLine = 'No last time yet';

// The Exercise's last time, to beat: "Last time, 20 Dec: 65 kg × 8, 65 kg × 7",
// with the `sets` of it chosen by the card, each kept in one piece where the
// line wraps; or with none chosen, e.g. for a warm-up, just when that was.
// Null when it wasn't done before.
export function lastTimeLine(
  { lastTime, exercise }: Pick<EntryToLog, 'lastTime' | 'exercise'>,
  sets: LastTime['sets'],
): string | null {
  if (!lastTime) return null;
  const when = `Last time, ${formatLocalDate(lastTime.localDate)}`;
  if (sets.length === 0) return when;
  return `${when}: ${sets.map(set => unbroken(describeSet(exercise.trackingType, set))).join(', ')}`;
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
