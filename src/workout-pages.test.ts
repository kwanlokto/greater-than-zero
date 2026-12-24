import { createTestDatabase } from '@/core/test-database';
import {
  clockAt,
  doWorkoutWithEach,
  entriesOf,
  findExerciseByName,
  startWorkoutWith,
  startWorkoutWithEach,
} from '@/core/test-helpers';
import { createTracker, type BlockSettings, type Tracker } from '@/core/tracker';
import {
  blockPageAt,
  movesOnByItself,
  planWatchOf,
  workoutPages,
  type WorkoutPage,
} from '@/workout-pages';

// The Workout's pages as its screen reads them.
async function pagesOf(tracker: Tracker, workoutId: string) {
  const workout = await tracker.getWorkout(workoutId);
  if (!workout) throw new Error('No such Workout');
  return workoutPages(workout);
}

// What each page is, by its Exercises' names, or "end".
function pageNames(pages: ReturnType<typeof workoutPages>) {
  return pages.pages.map(page => {
    if (page.kind === 'end') return 'end';
    return page.kind === 'block' ? `[${namesOf(page.entries)}]` : namesOf(page.entries);
  });
}

function namesOf(entries: { exercise: { name: string } }[]) {
  return entries.map(entry => entry.exercise.name).join(' + ');
}

// Each Exercise page's button, by its Exercises' names.
function doneOn(pages: ReturnType<typeof workoutPages>) {
  return Object.fromEntries(
    pages.pages.flatMap(page =>
      page.kind === 'exercise' ? [[namesOf(page.entries), page.done]] : [],
    ),
  );
}

// The Exercise due on each Exercise page, by name.
function dueOn(pages: ReturnType<typeof workoutPages>) {
  return pages.pages.flatMap(page => (page.kind === 'exercise' ? [page.entry.exercise.name] : []));
}

const set = { weight: 60, reps: 8 };

// A Workout in progress: Bench Press and Barbell Row in a Superset, then
// Dip, nothing logged.
async function startBenchAndRow(tracker: Tracker) {
  const {
    workout,
    entries: [bench, dip],
  } = await startWorkoutWithEach(tracker, ['Bench Press', 'Dip']);
  const rowExercise = await findExerciseByName(tracker, 'Barbell Row');
  const { id: rowId } = await tracker.supersetWith(bench.id, { exerciseId: rowExercise.id });
  return { workout, bench, rowId, dip };
}

// A repeat, in progress, of a Superset of Bench Press and Barbell Row done
// once round, then Dip: a Set of each planned.
async function repeatOfBenchAndRow(tracker: Tracker) {
  const { workout, bench, rowId, dip } = await startBenchAndRow(tracker);
  await tracker.logSet(bench.id, set, 'kg');
  await tracker.logSet(rowId, set, 'kg');
  await tracker.endExercise(bench.id);
  await tracker.logSet(dip.id, { weight: null, reps: 10 }, 'kg');
  await tracker.finishWorkout(workout.id);
  const repeat = await tracker.startWorkout({ repeatOf: workout.id });
  const [benchToday, rowToday, dipToday] = await entriesOf(tracker, repeat.id);
  return { repeat, bench: benchToday, row: rowToday, dip: dipToday };
}

// A Workout in progress repeating Bench Press, Dip and Cable Fly, a Set of
// each planned.
async function repeatOfPushDay(tracker: Tracker) {
  const done = await doWorkoutWithEach(tracker, ['Bench Press', 'Dip', 'Cable Fly']);
  const repeat = await tracker.startWorkout({ repeatOf: done.id });
  const [bench, dip, fly] = await entriesOf(tracker, repeat.id);
  return { repeat, bench, dip, fly };
}

async function doAndMoveOn(tracker: Tracker, entryId: string) {
  await tracker.logSet(entryId, { weight: 20, reps: 10 }, 'kg');
  await tracker.endExercise(entryId);
}

describe("A Workout's pages", () => {
  it('are the Exercises reached, up to the latest, which is on screen', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);

    const first = await pagesOf(tracker, repeat.id);
    expect(pageNames(first)).toEqual(['Bench Press']);
    expect(first.shown).toBe(0);

    await doAndMoveOn(tracker, bench.id);
    const second = await pagesOf(tracker, repeat.id);
    expect(pageNames(second)).toEqual(['Bench Press', 'Dip']);
    expect(second.shown).toBe(1);
  });

  it('go forward from an earlier Exercise as far as the latest', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);

    await tracker.goToExercise(bench.id);

    const back = await pagesOf(tracker, repeat.id);
    expect(pageNames(back)).toEqual(['Bench Press', 'Dip']);
    expect(back.shown).toBe(0);
  });

  it('draw each Exercise as the current one, as it is once on screen', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);

    const { pages } = await pagesOf(tracker, repeat.id);
    expect(pages.map(page => page.kind === 'exercise' && page.entry.state)).toEqual([
      'current',
      'current',
    ]);
  });

  it('end with the end once it is reached, shown after Done on the last', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip, fly } = await repeatOfPushDay(tracker);
    for (const entry of [bench, dip, fly]) await doAndMoveOn(tracker, entry.id);

    const atEnd = await pagesOf(tracker, repeat.id);
    expect(pageNames(atEnd)).toEqual(['Bench Press', 'Dip', 'Cable Fly', 'end']);
    expect(atEnd).toMatchObject({
      shown: 3,
      doAnotherFirst: null,
      steps: ['done', 'done', 'done'],
      stepLine: 'All 3',
    });

    await tracker.goToExercise(fly.id);
    expect(await pagesOf(tracker, repeat.id)).toMatchObject({ shown: 2 });
  });

  it('are none in a Workout with no Exercises', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await tracker.startWorkout();

    expect(await pagesOf(tracker, workout.id)).toMatchObject({
      pages: [],
      shown: -1,
      doAnotherFirst: null,
      steps: [],
    });
  });
});

describe('A Superset', () => {
  it('is one page and one step, showing the Exercise due', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await startBenchAndRow(tracker);

    const first = await pagesOf(tracker, workout.id);
    expect(pageNames(first)).toEqual(['Bench Press + Barbell Row']);
    expect(dueOn(first)).toEqual(['Bench Press']);
    expect(first).toMatchObject({
      shown: 0,
      steps: ['here', 'to do'],
      stepLine: '1 of 2 · Superset',
    });

    await tracker.logSet(bench.id, set, 'kg');
    const second = await pagesOf(tracker, workout.id);
    expect(pageNames(second)).toEqual(['Bench Press + Barbell Row']);
    expect(dueOn(second)).toEqual(['Barbell Row']);
  });

  it('draws each of its Exercises as the current one, as a chip brings it up', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout } = await startBenchAndRow(tracker);

    const [page] = (await pagesOf(tracker, workout.id)).pages;
    expect(page.kind === 'exercise' && page.entries.map(entry => entry.state)).toEqual([
      'current',
      'current',
    ]);
  });

  it("shows the Exercise due on a page off screen as the Workout's read has it", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench, rowId } = await startBenchAndRow(tracker);
    await tracker.logSet(bench.id, set, 'kg');
    await tracker.logSet(rowId, set, 'kg');
    await tracker.logSet(bench.id, set, 'kg');
    await tracker.endExercise(rowId);

    const pages = await pagesOf(tracker, workout.id);
    expect(pageNames(pages)).toEqual(['Bench Press + Barbell Row', 'Dip']);
    expect(dueOn(pages)).toEqual(['Barbell Row', 'Dip']);
    expect(pages).toMatchObject({ shown: 1, steps: ['done', 'here'], stepLine: '2 of 2' });
  });

  it('has Done once each of its Exercises has a Set, filled once each would take a Set more', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, row } = await repeatOfBenchAndRow(tracker);
    const done = async () =>
      doneOn(await pagesOf(tracker, repeat.id))['Bench Press + Barbell Row'];

    expect(await done()).toEqual({
      label: 'Next exercise: Dip',
      isLast: false,
      enabled: false,
      filled: false,
    });
    await tracker.confirmPlannedSet(bench.plannedSets[0].id, set);
    expect(await done()).toEqual({
      label: 'Next exercise: Dip',
      isLast: false,
      enabled: false,
      filled: false,
    });
    await tracker.confirmPlannedSet(row.plannedSets[0].id, set);
    expect(await done()).toEqual({
      label: 'Next exercise: Dip',
      isLast: false,
      enabled: true,
      filled: true,
    });
  });

  it('moves on by itself once every one of its plans is done', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, row } = await repeatOfBenchAndRow(tracker);
    const watch = async () => planWatchOf((await tracker.getWorkout(repeat.id))!);

    const before = await watch();
    await tracker.confirmPlannedSet(bench.plannedSets[0].id, set);
    const halfway = await watch();
    expect(movesOnByItself(before, halfway)).toBe(false);
    await tracker.confirmPlannedSet(row.plannedSets[0].id, set);
    const after = await watch();
    expect(movesOnByItself(halfway, after)).toBe(true);
    // Moving on goes through the Exercise due by then.
    expect(after?.entryId).toBe((await tracker.getWorkout(repeat.id))?.currentEntryId);
  });

  it("never moves on by itself with an Exercise that has nothing planned", async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, row } = await repeatOfBenchAndRow(tracker);
    const fly = await findExerciseByName(tracker, 'Cable Fly');
    const { id: flyId } = await tracker.supersetWith(bench.id, { exerciseId: fly.id });
    await tracker.confirmPlannedSet(bench.plannedSets[0].id, set);
    const watch = async () => planWatchOf((await tracker.getWorkout(repeat.id))!);

    const before = await watch();
    await tracker.confirmPlannedSet(row.plannedSets[0].id, set);
    await tracker.logSet(flyId, set, 'kg');

    expect(movesOnByItself(before, await watch())).toBe(false);
  });

  it('offers Drop set for the Set just logged on it', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench, rowId } = await startBenchAndRow(tracker);
    const offer = async () => {
      const [page] = (await pagesOf(tracker, workout.id)).pages;
      return page.kind === 'exercise' ? page.dropSetFor : undefined;
    };

    expect(await offer()).toBeUndefined();
    await tracker.logSet(bench.id, set, 'kg');
    expect(await offer()).toBe(bench.id);
    await tracker.logSet(rowId, set, 'kg');
    expect(await offer()).toBe(rowId);
  });
});

describe('Done and Do another first', () => {
  it('show on the latest Exercise, Done pressable once it has a Set', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);

    const before = await pagesOf(tracker, repeat.id);
    expect(doneOn(before)).toEqual({
      'Bench Press': { label: 'Next exercise: Dip', isLast: false, enabled: false, filled: false },
    });
    expect(before.doAnotherFirst).toBe('Picks an exercise to do now, with Bench Press after it');

    await tracker.logSet(bench.id, { weight: 60, reps: 10 }, 'kg');
    expect(doneOn(await pagesOf(tracker, repeat.id))['Bench Press']).toMatchObject({
      enabled: true,
    });
  });

  it("take Do another first away once the page on screen has a Set, a warm-up's too, and bring it back on the next", async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);

    await tracker.logSet(bench.id, { weight: 40, reps: 10, isWarmUp: true }, 'kg');
    expect((await pagesOf(tracker, repeat.id)).doAnotherFirst).toBeNull();

    await tracker.endExercise(bench.id);
    expect((await pagesOf(tracker, repeat.id)).doAnotherFirst).toBe(
      'Picks an exercise to do now, with Dip after it',
    );
    await tracker.logSet(dip.id, { weight: null, reps: 12 }, 'kg');
    expect((await pagesOf(tracker, repeat.id)).doAnotherFirst).toBeNull();
  });

  it("take Do another first away from a Superset's page once any of its Exercises has a Set", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, bench } = await startBenchAndRow(tracker);
    expect((await pagesOf(tracker, workout.id)).doAnotherFirst).toBe(
      'Picks an exercise to do now, with this superset after it',
    );

    await tracker.logSet(bench.id, { weight: 60, reps: 8 }, 'kg');

    // Barbell Row, due now, has none yet.
    const pages = await pagesOf(tracker, workout.id);
    expect(dueOn(pages)).toEqual(['Barbell Row']);
    expect(pages.doAnotherFirst).toBeNull();
  });

  it('fill Done once another Set would be a Set more', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);

    await tracker.confirmPlannedSet(bench.plannedSets[0].id, { weight: 60, reps: 10 });

    expect(doneOn(await pagesOf(tracker, repeat.id))['Bench Press']).toMatchObject({
      filled: true,
    });
  });

  it('turn an earlier page forward as a swipe does, ending nothing, with Do another first off', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);

    await tracker.goToExercise(bench.id);

    const back = await pagesOf(tracker, repeat.id);
    expect(doneOn(back)).toEqual({
      'Bench Press': {
        label: 'Next exercise: Dip',
        isLast: false,
        turnsTo: back.pages[1].key,
        enabled: true,
        filled: false,
      },
      Dip: { label: 'Next exercise: Cable Fly', isLast: false, enabled: false, filled: false },
    });
    expect(back.doAnotherFirst).toBeNull();
  });

  it('go from an earlier page to the one after it, whatever is planned there', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, row, dip } = await repeatOfBenchAndRow(tracker);
    await tracker.confirmPlannedSet(bench.plannedSets[0].id, set);
    await tracker.confirmPlannedSet(row.plannedSets[0].id, set);
    await tracker.endExercise(bench.id);
    await tracker.logSet(dip.id, { weight: null, reps: 10 }, 'kg');
    const fly = await findExerciseByName(tracker, 'Cable Fly');
    await tracker.endExercise(dip.id);
    await tracker.addExerciseToWorkout(repeat.id, fly.id);

    const pages = await pagesOf(tracker, repeat.id);
    expect(pages.pages.map(page => page.kind !== 'end' && page.done.turnsTo)).toEqual([
      pages.pages[1].key,
      pages.pages[2].key,
      undefined,
    ]);
    // Dip's next is the Exercise after it, though the plan has a Set left.
    expect(doneOn(pages).Dip).toMatchObject({
      label: 'Next exercise: Cable Fly',
      enabled: true,
      filled: false,
    });
  });

  it('turn the last page to the end once the end is reached', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip, fly } = await repeatOfPushDay(tracker);
    for (const entry of [bench, dip, fly]) await doAndMoveOn(tracker, entry.id);
    await tracker.goToExercise(fly.id);

    expect(doneOn(await pagesOf(tracker, repeat.id))['Cable Fly']).toMatchObject({
      label: 'Done',
      isLast: true,
      turnsTo: 'end',
      enabled: true,
    });
  });

  it('name no next Exercise on the last', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);
    await doAndMoveOn(tracker, dip.id);

    expect(doneOn(await pagesOf(tracker, repeat.id))['Cable Fly'].label).toBe('Done');
  });
});

describe('The stepper', () => {
  it('marks each Exercise done, here or to do, and counts where the lifter is', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);

    expect(await pagesOf(tracker, repeat.id)).toMatchObject({
      steps: ['here', 'to do', 'to do'],
      stepLine: '1 of 3',
    });

    await doAndMoveOn(tracker, bench.id);
    expect(await pagesOf(tracker, repeat.id)).toMatchObject({
      steps: ['done', 'here', 'to do'],
      stepLine: '2 of 3',
    });

    await tracker.goToExercise(bench.id);
    expect(await pagesOf(tracker, repeat.id)).toMatchObject({
      steps: ['here', 'to do', 'to do'],
      stepLine: '1 of 3',
    });
  });

  it('follows a swipe at once, before the Workout has moved', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);
    const workout = await tracker.getWorkout(repeat.id);
    if (!workout) throw new Error('No such Workout');

    // On Dip, swiped back to Bench Press.
    expect(workoutPages(workout, bench.id)).toMatchObject({
      shown: 1,
      steps: ['here', 'to do', 'to do'],
      stepLine: '1 of 3',
      doAnotherFirst: null,
    });
    // Swiped to the page already on screen: as without a swipe.
    expect(workoutPages(workout, dip.id)).toMatchObject({
      shown: 1,
      steps: ['done', 'here', 'to do'],
      stepLine: '2 of 3',
      doAnotherFirst: 'Picks an exercise to do now, with Dip after it',
    });
  });

  it('follows a swipe to the end and back from it', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench, dip, fly } = await repeatOfPushDay(tracker);
    await doAndMoveOn(tracker, bench.id);
    await doAndMoveOn(tracker, dip.id);
    await doAndMoveOn(tracker, fly.id);
    const atEnd = await tracker.getWorkout(repeat.id);
    await tracker.goToExercise(fly.id);
    const backOnFly = await tracker.getWorkout(repeat.id);
    if (!atEnd || !backOnFly) throw new Error('No such Workout');

    expect(workoutPages(atEnd, fly.id)).toMatchObject({
      shown: 3,
      steps: ['done', 'done', 'here'],
      stepLine: '3 of 3',
    });
    expect(workoutPages(backOnFly, 'end')).toMatchObject({
      shown: 2,
      steps: ['done', 'done', 'done'],
      stepLine: 'All 3',
      doAnotherFirst: null,
    });
  });

  it('counts one of one at the end of a Workout of one', async () => {
    const tracker = createTracker(createTestDatabase());
    const workout = await tracker.startWorkout();
    const squat = await findExerciseByName(tracker, 'Squat');
    const entry = await tracker.addExerciseToWorkout(workout.id, squat.id);
    await doAndMoveOn(tracker, entry.id);

    expect((await pagesOf(tracker, workout.id)).stepLine).toBe('1 of 1');
  });
});

describe('Moving on by itself', () => {
  // What the screen watches, before and after `change`.
  async function watchAcross(tracker: Tracker, workoutId: string, change: () => Promise<unknown>) {
    const before = planWatchOf((await tracker.getWorkout(workoutId))!);
    await change();
    const after = planWatchOf((await tracker.getWorkout(workoutId))!);
    return movesOnByItself(before, after);
  }

  it('happens as the last planned Set of the latest Exercise is logged', async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);

    expect(
      await watchAcross(tracker, repeat.id, () =>
        tracker.confirmPlannedSet(bench.plannedSets[0].id, { weight: 60, reps: 10 }),
      ),
    ).toBe(true);
  });

  it('happens as a planned drop that ends the plan is cancelled', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    await tracker.logSet(entry.id, { weight: 100, reps: 8 }, 'kg');
    await tracker.startDropSet(entry.id);
    await tracker.logSet(entry.id, { weight: 80, reps: 6 }, 'kg');
    await tracker.finishWorkout(workout.id);
    const repeat = await tracker.startWorkout({ repeatOf: workout.id });
    const [bench] = await entriesOf(tracker, repeat.id);
    await tracker.confirmPlannedSet(bench.plannedSets[0].id, { weight: 100, reps: 8 });

    expect(await watchAcross(tracker, repeat.id, () => tracker.cancelDropSet(bench.id))).toBe(true);
  });

  it("doesn't happen with a drop set under way, nor once that drop is logged", async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);

    expect(
      await watchAcross(tracker, repeat.id, async () => {
        await tracker.confirmPlannedSet(bench.plannedSets[0].id, { weight: 60, reps: 10 });
        await tracker.startDropSet(bench.id);
      }),
    ).toBe(false);
    expect(
      await watchAcross(tracker, repeat.id, () =>
        tracker.logSet(bench.id, { weight: 50, reps: 10 }, 'kg'),
      ),
    ).toBe(false);
  });

  it("doesn't happen for a Set more, nor for an Exercise with nothing planned", async () => {
    const tracker = createTracker(createTestDatabase());
    const { repeat, bench } = await repeatOfPushDay(tracker);
    await tracker.confirmPlannedSet(bench.plannedSets[0].id, { weight: 60, reps: 10 });

    expect(
      await watchAcross(tracker, repeat.id, () =>
        tracker.logSet(bench.id, { weight: 60, reps: 8 }, 'kg'),
      ),
    ).toBe(false);

    const squat = await findExerciseByName(tracker, 'Squat');
    const added = await tracker.addExerciseToWorkout(repeat.id, squat.id);
    expect(
      await watchAcross(tracker, repeat.id, () =>
        tracker.logSet(added.id, { weight: 100, reps: 5 }, 'kg'),
      ),
    ).toBe(false);
  });

  it("doesn't happen on an earlier Exercise gone back to", async () => {
    const tracker = createTracker(createTestDatabase());
    const done = await doWorkoutWithEach(tracker, ['Bench Press', 'Dip'], { weight: 60, reps: 10 });
    const twoSets = await tracker.startWorkout({ repeatOf: done.id });
    const [first] = await entriesOf(tracker, twoSets.id);
    await tracker.confirmPlannedSet(first.plannedSets[0].id, { weight: 60, reps: 10 });
    await tracker.logSet(first.id, { weight: 60, reps: 8 }, 'kg');
    await tracker.finishWorkout(twoSets.id);
    const repeat = await tracker.startWorkout({ repeatOf: twoSets.id });
    const [bench] = await entriesOf(tracker, repeat.id);
    // One of two planned Sets logged, then on to Dip and back.
    await tracker.confirmPlannedSet(bench.plannedSets[0].id, { weight: 60, reps: 10 });
    await tracker.endExercise(bench.id);
    await tracker.goToExercise(bench.id);

    expect(
      await watchAcross(tracker, repeat.id, () =>
        tracker.confirmPlannedSet(bench.plannedSets[1].id, { weight: 60, reps: 8 }),
      ),
    ).toBe(false);
  });
});

describe('An Interval block', () => {
  // 10 s to get ready, then 20 s of work and 10 s of rest, the Exercises in
  // turn, 8 times, no rest after the last: over 240 s after Start.
  const tabata: BlockSettings = {
    format: 'tabata',
    workSeconds: 20,
    restSeconds: 10,
    intervals: 8,
    tabatas: 1,
    restBetweenSeconds: 0,
  };
  const startedAt = '2026-12-12T18:00:00-05:00';
  const after = (seconds: number) => new Date(new Date(startedAt).getTime() + seconds * 1000);

  // A Workout in progress: Squat with a Set logged, then a Tabata of Burpee
  // and Jumping Jack, reached.
  async function squatThenTabata() {
    const clock = clockAt(startedAt);
    const tracker = createTracker(createTestDatabase(), clock);
    const { workout, entry: squat } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(squat.id, set, 'kg');
    const exercises = [];
    for (const name of ['Burpee', 'Jumping Jack']) {
      const { id } = await findExerciseByName(tracker, name);
      exercises.push({ exerciseId: id, weight: null, weightUnit: 'kg' as const, targetReps: null });
    }
    const block = await tracker.addIntervalBlock(workout.id, { settings: tabata, exercises });
    return { tracker, workout, squat, block };
  }

  function blockPage(pages: ReturnType<typeof workoutPages>) {
    const page = pages.pages.find(each => each.kind === 'block');
    if (!page) throw new Error('No block page');
    return page as Extract<WorkoutPage, { kind: 'block' }>;
  }

  it('is one page, its Exercises together, and one step', async () => {
    const { tracker, workout } = await squatThenTabata();

    const pages = await pagesOf(tracker, workout.id);

    expect(pageNames(pages)).toEqual(['Squat', '[Burpee + Jumping Jack]']);
    expect(pages.shown).toBe(1);
    expect(pages.steps).toEqual(['done', 'here']);
  });

  it('offers Do another first until the block starts, then leaves moving on to Done', async () => {
    const { tracker, workout, block } = await squatThenTabata();
    expect((await pagesOf(tracker, workout.id)).doAnotherFirst).toBe(
      'Picks an exercise to do now, with this Tabata after it',
    );

    await tracker.startIntervalBlock(block.id);

    expect((await pagesOf(tracker, workout.id)).doAnotherFirst).toBeNull();
  });

  it('is put off by Do another first for an Exercise still to do, which comes first', async () => {
    const clock = clockAt(startedAt);
    const tracker = createTracker(createTestDatabase(), clock);
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Squat', 'Dip']);
    const [squat, dip] = entries;
    await tracker.logSet(squat.id, set, 'kg');
    const burpee = await findExerciseByName(tracker, 'Burpee');
    await tracker.addIntervalBlock(workout.id, {
      settings: tabata,
      exercises: [{ exerciseId: burpee.id, weight: null, weightUnit: 'kg', targetReps: null }],
    });
    const before = await pagesOf(tracker, workout.id);
    expect(pageNames(before)).toEqual(['Squat', '[Burpee]']);
    expect(before.steps).toEqual(['done', 'here', 'to do']);

    await tracker.doExerciseNow(dip.id);

    const after = await pagesOf(tracker, workout.id);
    expect(pageNames(after)).toEqual(['Squat', 'Dip']);
    expect(after.steps).toEqual(['done', 'here', 'to do']);
  });

  it('counts as done on the stepper once started', async () => {
    const { tracker, workout, squat, block } = await squatThenTabata();
    await tracker.startIntervalBlock(block.id);

    await tracker.goToExercise(squat.id);

    expect((await pagesOf(tracker, workout.id)).steps).toEqual(['here', 'done']);
  });

  it('turns swiping off while its clock runs, and back on while paused and once over', async () => {
    const { tracker, workout, block } = await squatThenTabata();
    const page = async () => blockPage(await pagesOf(tracker, workout.id));
    expect(blockPageAt(await page(), after(0)).swipes).toBe(true);

    await tracker.startIntervalBlock(block.id);
    expect(blockPageAt(await page(), after(5)).swipes).toBe(false);
    expect(blockPageAt(await page(), after(100)).swipes).toBe(false);
    expect(blockPageAt(await page(), after(240)).swipes).toBe(true);

    await tracker.pauseIntervalBlock(block.id);
    expect(blockPageAt(await page(), after(60)).swipes).toBe(true);
  });

  it('has Done pressable, and filled, once the block is over', async () => {
    const { tracker, workout, block } = await squatThenTabata();
    const page = async () => blockPage(await pagesOf(tracker, workout.id));
    expect(blockPageAt(await page(), after(0)).done).toEqual({
      label: 'Done',
      isLast: true,
      enabled: false,
      filled: false,
    });

    await tracker.startIntervalBlock(block.id);
    expect(blockPageAt(await page(), after(100)).done.enabled).toBe(false);
    expect(blockPageAt(await page(), after(240)).done).toEqual({
      label: 'Done',
      isLast: true,
      enabled: true,
      filled: true,
    });
  });

  it('reads the clock as it stands, for the page to draw', async () => {
    const { tracker, workout, block } = await squatThenTabata();
    await tracker.startIntervalBlock(block.id);

    const { reading } = blockPageAt(blockPage(await pagesOf(tracker, workout.id)), after(45));

    expect(reading).toMatchObject({ phase: 'work', exercise: 1, count: { at: 2, of: 8 } });
  });

  it('never moves on by itself, and turns forward once another page is the latest', async () => {
    const { tracker, workout, block } = await squatThenTabata();
    await tracker.startIntervalBlock(block.id);
    await tracker.endIntervalBlock(block.id);
    expect(planWatchOf((await tracker.getWorkout(workout.id))!)).toBeNull();

    const page = blockPage(await pagesOf(tracker, workout.id));
    await tracker.endExercise(page.key);
    const dip = await findExerciseByName(tracker, 'Dip');
    await tracker.addExerciseToWorkout(workout.id, dip.id);
    await tracker.goToExercise(page.key);

    const pages = await pagesOf(tracker, workout.id);
    expect(pageNames(pages)).toEqual(['Squat', '[Burpee + Jumping Jack]', 'Dip']);
    expect(blockPageAt(blockPage(pages), after(0)).done).toEqual({
      label: 'Next exercise: Dip',
      isLast: false,
      turnsTo: pages.pages[2].key,
      enabled: true,
      filled: true,
    });
  });
});
