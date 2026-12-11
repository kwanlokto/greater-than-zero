import { createTestDatabase } from '@/core/test-database';
import {
  entriesOf,
  entryToLog,
  findExerciseByName,
  startWorkoutWithEach,
} from '@/core/test-helpers';
import { createTracker, type Tracker, type WeightUnit } from '@/core/tracker';

import { dropSetOffer, dropUnderWay, dropWeightFrom, nextSetOf } from './next-set';

// A repeat, in progress, of a Workout with Bench Press, two warm-ups of 20 × 10
// then 60 × 8, 62.5 × 6 and 65 × 5 in `unit`, and one Set of Dip.
async function repeatOfBenchDay(tracker: Tracker, unit: WeightUnit = 'kg') {
  const {
    workout,
    entries: [bench, dip],
  } = await startWorkoutWithEach(tracker, ['Bench Press', 'Dip']);
  for (const set of [
    { weight: 20, reps: 10, isWarmUp: true },
    { weight: 20, reps: 10, isWarmUp: true },
    { weight: 60, reps: 8 },
    { weight: 62.5, reps: 6 },
    { weight: 65, reps: 5 },
  ]) {
    await tracker.logSet(bench.id, set, unit);
  }
  await tracker.endExercise(bench.id);
  await tracker.logSet(dip.id, { weight: null, reps: 12 }, unit);
  await tracker.finishWorkout(workout.id);
  const repeat = await tracker.startWorkout({ repeatOf: workout.id });
  const [benchToday, dipToday] = await entriesOf(tracker, repeat.id);
  return { workoutId: repeat.id, bench: benchToday, dip: dipToday };
}

// The Next set of an entry as the Workout's read hands it back.
async function nextOf(
  tracker: Tracker,
  workoutId: string,
  entryId: string,
  newSet?: { isWarmUp: boolean; isDrop?: boolean },
) {
  return nextSetOf(await entryToLog(tracker, workoutId, entryId), newSet);
}

// Logs the entry's next planned Set as planned.
async function confirmNext(tracker: Tracker, workoutId: string, entryId: string) {
  const [planned] = (await entryToLog(tracker, workoutId, entryId)).plannedSets;
  await tracker.confirmPlannedSet(planned.id, planned);
}

describe('The Next set', () => {
  it('is the first planned Set, headed with where it stands among those of its kind', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    expect((await nextOf(tracker, workoutId, bench.id))?.planned?.id).toBe(bench.plannedSets[0].id);

    const seen = [];
    for (let set = 0; set < 5; set++) {
      const next = await nextOf(tracker, workoutId, bench.id);
      seen.push([next?.heading, next?.badge]);
      await confirmNext(tracker, workoutId, bench.id);
    }

    expect(seen).toEqual([
      ['Warm-up 1 of 2', 'W'],
      ['Warm-up 2 of 2', 'W'],
      ['Set 1 of 3', '1'],
      ['Set 2 of 3', '2'],
      ['Set 3 of 3', '3'],
    ]);
  });

  it("stays as planned whatever the new Set's Warm-up chip says", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    await confirmNext(tracker, workoutId, bench.id);
    await confirmNext(tracker, workoutId, bench.id);

    const next = await nextOf(tracker, workoutId, bench.id, { isWarmUp: true });

    expect([next?.heading, next?.badge]).toEqual(['Set 1 of 3', '1']);
  });

  it('is a new Set once nothing is planned, numbered on from the working Sets logged', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    for (let set = 0; set < 5; set++) await confirmNext(tracker, workoutId, bench.id);

    const next = await nextOf(tracker, workoutId, bench.id);
    const warmUp = await nextOf(tracker, workoutId, bench.id, { isWarmUp: true });

    expect([next?.planned, next?.heading, next?.badge]).toEqual([undefined, 'Set 4', '+']);
    expect([warmUp?.heading, warmUp?.badge]).toEqual(['Warm-up', 'W']);
  });

  it('is a new Set throughout for an Exercise with nothing planned', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      workout,
      entries: [squat],
    } = await startWorkoutWithEach(tracker, ['Squat']);
    expect((await nextOf(tracker, workout.id, squat.id))?.heading).toBe('Set 1');

    await tracker.logSet(squat.id, { weight: 60, reps: 5, isWarmUp: true }, 'kg');
    await tracker.logSet(squat.id, { weight: 100, reps: 5 }, 'kg');

    expect((await nextOf(tracker, workout.id, squat.id))?.heading).toBe('Set 2');
  });

  it('matches the Set from last time in the same place among the working Sets', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);

    const matched = [];
    for (let set = 0; set < 5; set++) {
      matched.push((await nextOf(tracker, workoutId, bench.id))?.lastTime?.weight);
      await confirmNext(tracker, workoutId, bench.id);
    }
    // Past the Sets last time had.
    matched.push((await nextOf(tracker, workoutId, bench.id))?.lastTime?.weight);

    expect(matched).toEqual([undefined, undefined, 60, 62.5, 65, undefined]);
  });

  it('matches a new Set from last time unless it is a warm-up', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId } = await repeatOfBenchDay(tracker);
    await tracker.discardWorkout(workoutId);
    const {
      workout,
      entries: [bench],
    } = await startWorkoutWithEach(tracker, ['Bench Press']);
    await tracker.logSet(bench.id, { weight: 60, reps: 8 }, 'kg');

    const next = await nextOf(tracker, workout.id, bench.id);
    const warmUp = await nextOf(tracker, workout.id, bench.id, { isWarmUp: true });

    expect(next?.lastTime?.weight).toBe(62.5);
    expect(warmUp?.lastTime).toBeUndefined();
  });

  it("is nothing for an Exercise that isn't current, nor in a finished Workout", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench, dip } = await repeatOfBenchDay(tracker);
    expect(await nextOf(tracker, workoutId, dip.id)).toBeUndefined();
    await confirmNext(tracker, workoutId, bench.id);

    await tracker.finishWorkout(workoutId);

    expect(await nextOf(tracker, workoutId, bench.id)).toBeUndefined();
  });
});

describe('The plan running out', () => {
  it('is done once every planned Set is logged or skipped, one at least logged', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    const planDone = async () => (await nextOf(tracker, workoutId, bench.id))?.planDone;
    await tracker.skipPlannedSet(bench.plannedSets[0].id);
    await tracker.skipPlannedSet(bench.plannedSets[1].id);
    for (let set = 0; set < 2; set++) await confirmNext(tracker, workoutId, bench.id);
    expect(await planDone()).toBe(false);

    await tracker.skipPlannedSet(bench.plannedSets[4].id);

    expect(await planDone()).toBe(true);
  });

  it("isn't done when every planned Set was skipped, with or without a Set more", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    const planDone = async () => (await nextOf(tracker, workoutId, bench.id))?.planDone;
    for (const planned of bench.plannedSets) await tracker.skipPlannedSet(planned.id);
    expect(await planDone()).toBe(false);

    await tracker.logSet(bench.id, { weight: 50, reps: 10 }, 'kg');

    expect(await planDone()).toBe(false);
  });

  it('stops being done once the Sets logged from the plan are deleted', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    for (let set = 0; set < 5; set++) await confirmNext(tracker, workoutId, bench.id);
    expect((await nextOf(tracker, workoutId, bench.id))?.planDone).toBe(true);

    for (const set of (await entryToLog(tracker, workoutId, bench.id)).sets) {
      await tracker.deleteSet(set.id);
    }

    expect((await nextOf(tracker, workoutId, bench.id))?.planDone).toBe(false);
  });

  it('is never done for an Exercise that had nothing planned', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      workout,
      entries: [squat],
    } = await startWorkoutWithEach(tracker, ['Squat']);

    await tracker.logSet(squat.id, { weight: 100, reps: 5 }, 'kg');

    expect((await nextOf(tracker, workout.id, squat.id))?.planDone).toBe(false);
  });

  it("starts the Set more at the last Set's weight, in its unit", async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.setDisplayUnit('kg');
    const { workoutId, bench } = await repeatOfBenchDay(tracker, 'lb');
    for (let set = 0; set < 4; set++) await confirmNext(tracker, workoutId, bench.id);
    expect((await nextOf(tracker, workoutId, bench.id))?.startsFrom).toBeUndefined();
    const [last] = (await entryToLog(tracker, workoutId, bench.id)).plannedSets;

    await tracker.confirmPlannedSet(last.id, { weight: 67.5, reps: 5 });

    expect((await nextOf(tracker, workoutId, bench.id))?.startsFrom).toEqual({
      weight: 67.5,
      weightUnit: 'lb',
    });
  });

  it("starts the Set more blank when only the plan's warm-ups were logged", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    await confirmNext(tracker, workoutId, bench.id);
    await confirmNext(tracker, workoutId, bench.id);

    for (const planned of bench.plannedSets.slice(2)) await tracker.skipPlannedSet(planned.id);

    const next = await nextOf(tracker, workoutId, bench.id);
    expect([next?.planDone, next?.startsFrom]).toEqual([true, undefined]);
  });

  it('makes another Set a Set more once there are Sets and nothing planned is left', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    const isSetMore = async (entryId: string, workout = workoutId) =>
      (await nextOf(tracker, workout, entryId))?.isSetMore;
    for (let set = 0; set < 4; set++) await confirmNext(tracker, workoutId, bench.id);
    expect(await isSetMore(bench.id)).toBe(false);
    await confirmNext(tracker, workoutId, bench.id);
    expect(await isSetMore(bench.id)).toBe(true);
    await tracker.discardWorkout(workoutId);

    // With nothing ever planned, from the first Set on.
    const {
      workout,
      entries: [squat],
    } = await startWorkoutWithEach(tracker, ['Squat']);
    expect(await isSetMore(squat.id, workout.id)).toBe(false);
    await tracker.logSet(squat.id, { weight: 100, reps: 5 }, 'kg');
    expect(await isSetMore(squat.id, workout.id)).toBe(true);
    expect((await nextOf(tracker, workout.id, squat.id))?.startsFrom).toBeUndefined();
  });
});

// A repeat, in progress, of a Workout with Bench Press, 100 × 8 dropped to
// 80 × 6 and 60 × 6, then 100 × 7.
async function repeatOfDropDay(tracker: Tracker) {
  const {
    workout,
    entries: [bench],
  } = await startWorkoutWithEach(tracker, ['Bench Press']);
  await tracker.logSet(bench.id, { weight: 100, reps: 8 }, 'kg');
  for (const weight of [80, 60]) {
    await tracker.startDropSet(bench.id);
    await tracker.logSet(bench.id, { weight, reps: 6, isDrop: true }, 'kg');
  }
  await tracker.logSet(bench.id, { weight: 100, reps: 7 }, 'kg');
  await tracker.finishWorkout(workout.id);
  const repeat = await tracker.startWorkout({ repeatOf: workout.id });
  const [benchToday] = await entriesOf(tracker, repeat.id);
  return { workoutId: repeat.id, bench: benchToday };
}

describe('A drop', () => {
  it('is headed by the Set it drops from, the working Sets numbered without drops', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfDropDay(tracker);
    const seen = [];

    for (let set = 0; set < 4; set++) {
      const next = await nextOf(tracker, workoutId, bench.id);
      seen.push([next?.heading, next?.badge]);
      await confirmNext(tracker, workoutId, bench.id);
    }

    expect(seen).toEqual([
      ['Set 1 of 2', '1'],
      ['Set 1 · drop 1', 'D1'],
      ['Set 1 · drop 2', 'D2'],
      ['Set 2 of 2', '2'],
    ]);
  });

  it("matches last time's same drop of the same Set", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfDropDay(tracker);
    const seen = [];

    for (let set = 0; set < 4; set++) {
      const next = await nextOf(tracker, workoutId, bench.id);
      seen.push(next?.lastTime && `${next.lastTime.weight}×${next.lastTime.reps}`);
      await confirmNext(tracker, workoutId, bench.id);
    }

    expect(seen).toEqual(['100×8', '80×6', '60×6', '100×7']);
  });

  it('starts a new one 20% lighter than the Set before it, in its unit', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      workout,
      entries: [bench],
    } = await startWorkoutWithEach(tracker, ['Bench Press']);
    const newDrop = { isWarmUp: false, isDrop: true };
    await tracker.logSet(bench.id, { weight: 100, reps: 8 }, 'kg');

    const first = await nextOf(tracker, workout.id, bench.id, newDrop);
    expect([first?.heading, first?.badge]).toEqual(['Set 1 · drop 1', 'D1']);
    expect(first?.startsFrom).toEqual({ weight: 80, weightUnit: 'kg' });

    await tracker.startDropSet(bench.id);
    await tracker.logSet(bench.id, { weight: 80, reps: 6, isDrop: true }, 'kg');
    const second = await nextOf(tracker, workout.id, bench.id, newDrop);
    expect(second?.heading).toBe('Set 1 · drop 2');
    expect(second?.startsFrom).toEqual({ weight: 65, weightUnit: 'kg' });
  });

  it('goes ahead of the Set planned next once the lifter starts one', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    for (let set = 0; set < 3; set++) await confirmNext(tracker, workoutId, bench.id);

    const drop = await nextOf(tracker, workoutId, bench.id, { isWarmUp: false, isDrop: true });

    expect(drop).toMatchObject({
      planned: undefined,
      heading: 'Set 1 · drop 1',
      startsFrom: { weight: 47.5, weightUnit: 'kg' },
      planDone: false,
      isSetMore: false,
    });
  });

  it('starts rounded to 2.5 kg or 5 lb, and always lighter', () => {
    expect(dropWeightFrom({ weight: 67.5, weightUnit: 'kg' })).toEqual({
      weight: 55,
      weightUnit: 'kg',
    });
    expect(dropWeightFrom({ weight: 135, weightUnit: 'lb' })).toEqual({
      weight: 110,
      weightUnit: 'lb',
    });
    expect(dropWeightFrom({ weight: 5, weightUnit: 'kg' })).toEqual({
      weight: 2.5,
      weightUnit: 'kg',
    });
    expect(dropWeightFrom({ weight: 2.5, weightUnit: 'kg' })).toEqual({
      weight: 0,
      weightUnit: 'kg',
    });
  });
});

describe('Drop set', () => {
  // Who a drop is offered for on the page of these entries, by name.
  async function offeredOn(tracker: Tracker, workoutId: string) {
    const workout = await tracker.getWorkout(workoutId);
    if (!workout) throw new Error('No such Workout');
    const page = workout.entries.filter(
      entry =>
        entry.id === workout.currentEntryId ||
        (entry.supersetId !== null &&
          entry.supersetId ===
            workout.entries.find(each => each.id === workout.currentEntryId)?.supersetId),
    );
    const offer = dropSetOffer(page.map(entry => ({ ...entry, state: 'current' as const })));
    return workout.entries.find(entry => entry.id === offer)?.exercise.name;
  }

  it('is offered once a working Set or drop of a weighted Exercise is logged', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      workout,
      entries: [bench, dip],
    } = await startWorkoutWithEach(tracker, ['Bench Press', 'Dip']);
    expect(await offeredOn(tracker, workout.id)).toBeUndefined();

    await tracker.logSet(bench.id, { weight: 40, reps: 10, isWarmUp: true }, 'kg');
    expect(await offeredOn(tracker, workout.id)).toBeUndefined();
    await tracker.logSet(bench.id, { weight: 100, reps: 8 }, 'kg');
    expect(await offeredOn(tracker, workout.id)).toBe('Bench Press');
    await tracker.startDropSet(bench.id);
    await tracker.logSet(bench.id, { weight: 80, reps: 6, isDrop: true }, 'kg');
    expect(await offeredOn(tracker, workout.id)).toBe('Bench Press');

    await tracker.endExercise(bench.id);
    await tracker.logSet(dip.id, { weight: null, reps: 12 }, 'kg');
    expect(await offeredOn(tracker, workout.id)).toBeUndefined();
  });

  it("isn't offered when a drop is planned next, as that's the Next set", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfDropDay(tracker);

    await confirmNext(tracker, workoutId, bench.id);

    expect(await offeredOn(tracker, workoutId)).toBeUndefined();
  });

  it('once pressed, is under way until another Set is logged on the page', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      workout,
      entries: [bench],
    } = await startWorkoutWithEach(tracker, ['Bench Press']);
    await tracker.logSet(bench.id, { weight: 100, reps: 8 }, 'kg');
    const page = async () =>
      (await tracker.getWorkout(workout.id))!.entries.map(entry => ({
        ...entry,
        state: 'current' as const,
      }));
    const [benchNow] = await page();
    const started = { entryId: bench.id, afterSetId: benchNow.sets[0].id };

    await tracker.startDropSet(bench.id);
    expect(dropUnderWay(await page(), started)).toBe(bench.id);
    expect(dropUnderWay(await page(), undefined)).toBeUndefined();

    await tracker.logSet(bench.id, { weight: 80, reps: 6, isDrop: true }, 'kg');
    expect(dropUnderWay(await page(), started)).toBeUndefined();
  });

  it('is offered in a Superset for the Set just logged, until another is', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      workout,
      entries: [bench],
    } = await startWorkoutWithEach(tracker, ['Bench Press']);
    const row = await findExerciseByName(tracker, 'Barbell Row');
    const { id: rowId } = await tracker.supersetWith(bench.id, { exerciseId: row.id });

    await tracker.logSet(bench.id, { weight: 100, reps: 8 }, 'kg');
    expect(await offeredOn(tracker, workout.id)).toBe('Bench Press');
    await tracker.logSet(rowId, { weight: 60, reps: 8 }, 'kg');
    expect(await offeredOn(tracker, workout.id)).toBe('Barbell Row');
  });
});
