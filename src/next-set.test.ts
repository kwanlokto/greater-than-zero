import { createTestDatabase } from '@/core/test-database';
import {
  clockAt,
  doWorkout,
  entriesOf,
  entryToLog,
  findExerciseByName,
  logDrop,
  startWorkoutWithEach,
} from '@/core/test-helpers';
import { createTracker, type Tracker, type WeightUnit } from '@/core/tracker';

import {
  dropSetOffer,
  dropWeightFrom,
  headingActionOf,
  justLogged,
  nextSetOf,
  warmUpFrom,
} from './next-set';

// A repeat, in progress, of a Workout with Bench Press, a warm-up of 20 × 10 then
// 60 × 8, 62.5 × 6 and 65 × 5 in `unit`, and one Set of Dip. It plans the
// warm-up, three Sets of 62.5 × 6, the best of them, and the Dip.
async function repeatOfBenchDay(tracker: Tracker, unit: WeightUnit = 'kg') {
  const {
    workout,
    entries: [bench, dip],
  } = await startWorkoutWithEach(tracker, ['Bench Press', 'Dip']);
  for (const set of [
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
async function nextOf(tracker: Tracker, workoutId: string, entryId: string) {
  return nextSetOf(await entryToLog(tracker, workoutId, entryId));
}

// Logs the entry's next planned Set as planned.
async function confirmNext(tracker: Tracker, workoutId: string, entryId: string) {
  const [planned] = (await entryToLog(tracker, workoutId, entryId)).plannedSets;
  await tracker.confirmPlannedSet(planned.id, planned);
}

describe('The Next set', () => {
  it('is the first planned Set, headed with where it stands among the working ones', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    expect((await nextOf(tracker, workoutId, bench.id))?.planned?.id).toBe(bench.plannedSets[0].id);

    const seen = [];
    for (let set = 0; set < 4; set++) {
      const next = await nextOf(tracker, workoutId, bench.id);
      seen.push(next?.heading);
      await confirmNext(tracker, workoutId, bench.id);
    }

    expect(seen).toEqual(['Warm-up', 'Set 1 of 3', 'Set 2 of 3', 'Set 3 of 3']);
  });

  it('is a new Set once nothing is planned, numbered on from the working Sets logged', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    for (let set = 0; set < 4; set++) await confirmNext(tracker, workoutId, bench.id);

    const next = await nextOf(tracker, workoutId, bench.id);

    expect([next?.planned, next?.heading]).toEqual([undefined, 'Set 4']);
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
    for (let set = 0; set < 4; set++) {
      matched.push((await nextOf(tracker, workoutId, bench.id))?.lastTime?.weight);
      await confirmNext(tracker, workoutId, bench.id);
    }
    // Past the Sets last time had.
    matched.push((await nextOf(tracker, workoutId, bench.id))?.lastTime?.weight);

    expect(matched).toEqual([undefined, 60, 62.5, 65, undefined]);
  });

  it('matches a new Set from last time unless it is a warm-up', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId } = await repeatOfBenchDay(tracker);
    await tracker.discardWorkout(workoutId);
    const {
      workout,
      entries: [bench],
    } = await startWorkoutWithEach(tracker, ['Bench Press']);
    const matched = async () => (await nextOf(tracker, workout.id, bench.id))?.lastTime?.weight;
    expect(await matched()).toBe(60);

    await tracker.startWarmUp(bench.id);
    expect(await matched()).toBeUndefined();
    await tracker.cancelWarmUp(bench.id);
    await tracker.logSet(bench.id, { weight: 60, reps: 8 }, 'kg');

    expect(await matched()).toBe(62.5);
  });

  it("is nothing for an Exercise that isn't current, nor in a finished Workout", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench, dip } = await repeatOfBenchDay(tracker);
    expect(await nextOf(tracker, workoutId, dip.id)).toBeUndefined();
    for (let set = 0; set < 2; set++) await confirmNext(tracker, workoutId, bench.id);

    await tracker.finishWorkout(workoutId);

    expect(await nextOf(tracker, workoutId, bench.id)).toBeUndefined();
  });
});

describe('Tapping Last time', () => {
  it('starts the boxes at the Set in the same place, as it was entered, in its own unit', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker, 'kg');
    await tracker.setDisplayUnit('lb');

    const filled = [];
    for (let set = 0; set < 4; set++) {
      filled.push((await nextOf(tracker, workoutId, bench.id))?.fromLastTime);
      await confirmNext(tracker, workoutId, bench.id);
    }

    expect(filled).toEqual([
      // Last time keeps working Sets only, so there's none for the warm-up.
      undefined,
      { weight: 60, weightUnit: 'kg', reps: 8 },
      { weight: 62.5, weightUnit: 'kg', reps: 6 },
      { weight: 65, weightUnit: 'kg', reps: 5 },
    ]);
    // Nor past the Sets it had.
    expect((await nextOf(tracker, workoutId, bench.id))?.fromLastTime).toBeUndefined();
  });

  it('starts them at the same drop of the same Set', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfDropDay(tracker);
    await confirmNext(tracker, workoutId, bench.id);

    const drop = await nextOf(tracker, workoutId, bench.id);

    expect([drop?.heading, drop?.fromLastTime]).toEqual([
      'Set 1 · drop 1',
      { weight: 80, weightUnit: 'kg', reps: 6 },
    ]);
  });

  it('starts a new Set there too, and plain bodyweight blank, in no unit of its own', async () => {
    const tracker = createTracker(createTestDatabase());
    await doWorkout(tracker, 'Pull-up', [
      { weight: null, reps: 12 },
      { weight: -20, reps: 9 },
    ]);
    const {
      workout,
      entries: [pullUp],
    } = await startWorkoutWithEach(tracker, ['Pull-up']);

    const first = await nextOf(tracker, workout.id, pullUp.id);
    await tracker.logSet(pullUp.id, { weight: null, reps: 12 }, 'kg');
    const second = await nextOf(tracker, workout.id, pullUp.id);

    expect([first?.planned, first?.fromLastTime]).toEqual([undefined, { weight: null, reps: 12 }]);
    expect(second?.fromLastTime).toEqual({ weight: -20, weightUnit: 'kg', reps: 9 });
  });
});

describe('The plan running out', () => {
  it('is done once every planned Set is logged, one at least from the plan', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    const planDone = async () => (await nextOf(tracker, workoutId, bench.id))?.planDone;
    for (let set = 0; set < 3; set++) await confirmNext(tracker, workoutId, bench.id);
    expect(await planDone()).toBe(false);

    await confirmNext(tracker, workoutId, bench.id);

    expect(await planDone()).toBe(true);
  });

  it('stops being done once the Sets logged from the plan are deleted', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    for (let set = 0; set < 4; set++) await confirmNext(tracker, workoutId, bench.id);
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
    for (let set = 0; set < 3; set++) await confirmNext(tracker, workoutId, bench.id);
    expect((await nextOf(tracker, workoutId, bench.id))?.setMoreFrom).toBeUndefined();
    const [last] = (await entryToLog(tracker, workoutId, bench.id)).plannedSets;

    await tracker.confirmPlannedSet(last.id, { weight: 67.5, reps: 5 });

    const setMore = { weight: 67.5, weightUnit: 'lb', reps: null };
    expect((await nextOf(tracker, workoutId, bench.id))?.setMoreFrom).toEqual(setMore);
    // And still, for after a drop, while one is the Next set.
    await tracker.startDropSet(bench.id);
    const drop = await nextOf(tracker, workoutId, bench.id);
    expect([drop?.kind, drop?.setMoreFrom]).toEqual(['drop', setMore]);
  });

  it("isn't done with only the plan's warm-up logged: the next Set is the first", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    for (let set = 0; set < 4; set++) await confirmNext(tracker, workoutId, bench.id);

    const [logged] = await entriesOf(tracker, workoutId);
    for (const set of logged.sets.filter(each => !each.isWarmUp)) await tracker.deleteSet(set.id);

    expect(await nextOf(tracker, workoutId, bench.id)).toMatchObject({
      heading: 'Set 1',
      planDone: false,
      isSetMore: false,
      setMoreFrom: undefined,
    });
  });

  it('makes another Set a Set more once there is a working Set and nothing planned is left', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    const isSetMore = async (entryId: string, workout = workoutId) =>
      (await nextOf(tracker, workout, entryId))?.isSetMore;
    for (let set = 0; set < 3; set++) await confirmNext(tracker, workoutId, bench.id);
    expect(await isSetMore(bench.id)).toBe(false);
    await confirmNext(tracker, workoutId, bench.id);
    expect(await isSetMore(bench.id)).toBe(true);
    await tracker.discardWorkout(workoutId);

    // With nothing ever planned, from the first working Set on.
    const {
      workout,
      entries: [squat],
    } = await startWorkoutWithEach(tracker, ['Squat']);
    await tracker.logSet(squat.id, { weight: 60, reps: 5, isWarmUp: true }, 'kg');
    expect(await isSetMore(squat.id, workout.id)).toBe(false);
    await tracker.logSet(squat.id, { weight: 100, reps: 5 }, 'kg');
    expect(await isSetMore(squat.id, workout.id)).toBe(true);
    expect((await nextOf(tracker, workout.id, squat.id))?.setMoreFrom).toBeUndefined();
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
    await logDrop(tracker, bench.id, { weight, reps: 6 });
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
      seen.push(next?.heading);
      await confirmNext(tracker, workoutId, bench.id);
    }

    expect(seen).toEqual([
      'Set 1 of 2',
      'Set 1 · drop 1',
      'Set 1 · drop 2',
      'Set 2 of 2',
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

  it('starts a new one 20% lighter than the Set before it, in its unit, its reps to type', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      workout,
      entries: [bench],
    } = await startWorkoutWithEach(tracker, ['Bench Press']);
    await tracker.logSet(bench.id, { weight: 100, reps: 8 }, 'kg');

    await tracker.startDropSet(bench.id);
    const first = await nextOf(tracker, workout.id, bench.id);
    expect(first?.heading).toBe('Set 1 · drop 1');
    expect(first?.startsFrom).toEqual({ weight: 80, weightUnit: 'kg', reps: null });

    await tracker.logSet(bench.id, { weight: 80, reps: 6 }, 'kg');
    await tracker.startDropSet(bench.id);
    const second = await nextOf(tracker, workout.id, bench.id);
    expect(second?.heading).toBe('Set 1 · drop 2');
    expect(second?.startsFrom).toEqual({ weight: 65, weightUnit: 'kg', reps: null });
  });

  it('goes ahead of the Set planned next once the lifter starts one', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    for (let set = 0; set < 2; set++) await confirmNext(tracker, workoutId, bench.id);

    await tracker.startDropSet(bench.id);
    const drop = await nextOf(tracker, workoutId, bench.id);

    expect(drop).toMatchObject({
      planned: undefined,
      kind: 'drop',
      heading: 'Set 1 · drop 1',
      startsFrom: { weight: 50, weightUnit: 'kg' },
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

describe('A warm-up', () => {
  // A repeat, in progress, of a Workout with three Sets of an Exercise at this
  // weight.
  async function repeatOfThree(
    tracker: Tracker,
    name: string,
    weight: number,
    unit: WeightUnit = 'kg',
  ) {
    const {
      workout,
      entries: [entry],
    } = await startWorkoutWithEach(tracker, [name]);
    for (const reps of [8, 8, 7]) await tracker.logSet(entry.id, { weight, reps }, unit);
    await tracker.finishWorkout(workout.id);
    const { id } = await tracker.startWorkout({ repeatOf: workout.id });
    const [repeated] = await entriesOf(tracker, id);
    return { workoutId: id, entryId: repeated.id };
  }

  it('goes ahead of the Set planned next once the lifter starts one, then gives way to it', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, entryId } = await repeatOfThree(tracker, 'Bench Press', 80);

    await tracker.startWarmUp(entryId);

    expect(await nextOf(tracker, workoutId, entryId)).toMatchObject({
      planned: undefined,
      kind: 'warm-up',
      heading: 'Warm-up',
      lastTime: undefined,
      startsFrom: { weight: 40, weightUnit: 'kg', reps: 10 },
      planDone: false,
      isSetMore: false,
    });
    await tracker.logSet(entryId, { weight: 40, reps: 10, isWarmUp: true }, 'kg');
    expect((await nextOf(tracker, workoutId, entryId))?.heading).toBe('Set 1 of 3');
  });

  it('starts at half the first working Set for 10 reps, in its unit, when never done before', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, entryId } = await repeatOfThree(tracker, 'Squat', 185, 'lb');

    await tracker.startWarmUp(entryId);

    expect((await nextOf(tracker, workoutId, entryId))?.startsFrom).toEqual({
      weight: 95,
      weightUnit: 'lb',
      reps: 10,
    });
  });

  it('starts at the max one ever done, not half the working weight', async () => {
    const tracker = createTracker(createTestDatabase());
    // Its plan's warm-up, 20 × 10, is the only one ever done.
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    await tracker.cancelWarmUp(bench.id);

    await tracker.startWarmUp(bench.id);

    expect(await nextOf(tracker, workoutId, bench.id)).toMatchObject({
      planned: undefined,
      heading: 'Warm-up',
      startsFrom: { weight: 20, weightUnit: 'kg', reps: 10 },
    });
  });

  it('works up to the best Set with nothing planned, and starts blank with none', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId } = await repeatOfThree(tracker, 'Bench Press', 100);
    await tracker.discardWorkout(workoutId);
    const {
      workout,
      entries: [bench, squat],
    } = await startWorkoutWithEach(tracker, ['Bench Press', 'Squat']);
    await tracker.startWarmUp(bench.id);
    const known = await nextOf(tracker, workout.id, bench.id);
    expect(known?.startsFrom).toEqual({ weight: 50, weightUnit: 'kg', reps: 10 });
    await tracker.logSet(bench.id, { weight: 50, reps: 10, isWarmUp: true }, 'kg');
    await tracker.logSet(bench.id, { weight: 100, reps: 8 }, 'kg');
    await tracker.endExercise(bench.id);

    await tracker.startWarmUp(squat.id);

    const never = await nextOf(tracker, workout.id, squat.id);
    expect([never?.kind, never?.startsFrom]).toEqual(['warm-up', undefined]);
  });

  it('starts blank for a bodyweight Exercise never warmed up for, and then at its max', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, entryId } = await repeatOfThree(tracker, 'Pull-up', 10);
    await tracker.startWarmUp(entryId);
    const next = await nextOf(tracker, workoutId, entryId);
    expect([next?.kind, next?.startsFrom]).toEqual(['warm-up', undefined]);
    // Plain bodyweight: its weight stays blank, in no unit but the display
    // unit, and its reps are known.
    await tracker.logSet(entryId, { weight: null, reps: 6, isWarmUp: true }, 'lb');
    await confirmNext(tracker, workoutId, entryId);
    await tracker.finishWorkout(workoutId);
    const {
      workout,
      entries: [pullUp],
    } = await startWorkoutWithEach(tracker, ['Pull-up']);

    await tracker.startWarmUp(pullUp.id);

    expect((await nextOf(tracker, workout.id, pullUp.id))?.startsFrom).toEqual({
      weight: null,
      reps: 6,
    });
  });

  it('starts at half to the nearest 2.5 kg or 5 lb, and always lighter', () => {
    const start = (weight: number, weightUnit: WeightUnit) => warmUpFrom({ weight, weightUnit });

    expect(start(82.5, 'kg')).toEqual({ weight: 42.5, weightUnit: 'kg', reps: 10 });
    expect(start(135, 'lb')).toEqual({ weight: 70, weightUnit: 'lb', reps: 10 });
    expect(start(2.5, 'kg')).toEqual({ weight: 0, weightUnit: 'kg', reps: 10 });
  });
});

describe('The button beside the Next set', () => {
  // Which it is on the card of an Exercise, with a drop offered on its page or
  // not.
  async function besideIt(tracker: Tracker, workoutId: string, entryId: string) {
    const entries = await entriesOf(tracker, workoutId);
    const entry = entries.find(({ id }) => id === entryId)!;
    const page = entries.filter(
      each => each === entry || (each.supersetId && each.supersetId === entry.supersetId),
    );
    // Drawn as current, as every Exercise on a page is.
    const drawn = page.map(each => ({ ...each, state: 'current' as const }));
    const card = drawn.find(({ id }) => id === entryId)!;
    return headingActionOf(card, nextSetOf(card)!, dropSetOffer(drawn) !== undefined);
  }

  it('is Warm-up before the first Set, then Drop set, or the way back from either', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfDropDay(tracker);
    const button = () => besideIt(tracker, workoutId, bench.id);
    expect(await button()).toBe('Warm-up');

    await tracker.startWarmUp(bench.id);
    expect(await button()).toBe('Cancel warm-up');
    await tracker.logSet(bench.id, { weight: 50, reps: 10, isWarmUp: true }, 'kg');
    // The one warm-up is done, and there's no working Set to drop from.
    expect(await button()).toBeUndefined();

    // Its drops are planned after it.
    await confirmNext(tracker, workoutId, bench.id);
    expect(await button()).toBe('Cancel drop');
    await tracker.cancelDropSet(bench.id);
    expect(await button()).toBe('Drop set');
    await tracker.startDropSet(bench.id);
    expect(await button()).toBe('Cancel drop');
  });

  it('drops the warm-up the plan brought, and is back once one is deleted', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workoutId, bench } = await repeatOfBenchDay(tracker);
    expect(await besideIt(tracker, workoutId, bench.id)).toBe('Cancel warm-up');

    await tracker.cancelWarmUp(bench.id);

    expect((await nextOf(tracker, workoutId, bench.id))?.heading).toBe('Set 1 of 3');
    expect(await besideIt(tracker, workoutId, bench.id)).toBe('Warm-up');
    await tracker.logSet(bench.id, { weight: 30, reps: 10, isWarmUp: true }, 'kg');
    expect(await besideIt(tracker, workoutId, bench.id)).toBeUndefined();
    const [warmUp] = (await entryToLog(tracker, workoutId, bench.id)).sets;
    await tracker.deleteSet(warmUp.id);
    expect(await besideIt(tracker, workoutId, bench.id)).toBe('Warm-up');
  });

  it('goes after the first working Set of a bodyweight Exercise, which has no drops', async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      workout,
      entries: [dip],
    } = await startWorkoutWithEach(tracker, ['Dip']);
    expect(await besideIt(tracker, workout.id, dip.id)).toBe('Warm-up');

    await tracker.logSet(dip.id, { weight: null, reps: 12 }, 'kg');

    expect(await besideIt(tracker, workout.id, dip.id)).toBeUndefined();
  });

  it("is Warm-up for a Superset's Exercise still without a Set, whatever was logged before it", async () => {
    const tracker = createTracker(createTestDatabase());
    const {
      workout,
      entries: [bench],
    } = await startWorkoutWithEach(tracker, ['Bench Press']);
    const row = await findExerciseByName(tracker, 'Barbell Row');
    const { id: rowId } = await tracker.supersetWith(bench.id, { exerciseId: row.id });

    await tracker.logSet(bench.id, { weight: 100, reps: 8 }, 'kg');
    // The turn is the row's. Bench Press, a tap on its chip away, has the drop.
    expect(await besideIt(tracker, workout.id, rowId)).toBe('Warm-up');
    expect(await besideIt(tracker, workout.id, bench.id)).toBe('Drop set');
    await tracker.logSet(rowId, { weight: 60, reps: 8 }, 'kg');

    expect(await besideIt(tracker, workout.id, bench.id)).toBe('Drop set');
  });

  it("is another Exercise's Drop set in a Superset, for one with only its warm-up", async () => {
    const clock = clockAt('2026-12-28T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const {
      workout,
      entries: [bench],
    } = await startWorkoutWithEach(tracker, ['Bench Press']);
    const row = await findExerciseByName(tracker, 'Barbell Row');
    const { id: rowId } = await tracker.supersetWith(bench.id, { exerciseId: row.id });
    await tracker.logSet(bench.id, { weight: 50, reps: 10, isWarmUp: true }, 'kg');
    clock.setTime('2026-12-28T18:01:00-05:00');
    await tracker.goToExercise(rowId);
    await tracker.logSet(rowId, { weight: 30, reps: 10, isWarmUp: true }, 'kg');
    expect(await besideIt(tracker, workout.id, rowId)).toBeUndefined();

    clock.setTime('2026-12-28T18:02:00-05:00');
    await tracker.goToExercise(bench.id);
    await tracker.logSet(bench.id, { weight: 100, reps: 8 }, 'kg');

    // The turn is the row's, whose first working Set is next.
    expect((await nextOf(tracker, workout.id, rowId))?.heading).toBe('Set 1');
    expect(await besideIt(tracker, workout.id, rowId)).toBe('Drop set');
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
    await logDrop(tracker, bench.id, { weight: 80, reps: 6 });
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

  it("isn't pressed by the second of a double tap on Log", async () => {
    const clock = clockAt('2026-12-24T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), { now: clock.now });
    const {
      workout,
      entries: [{ id }],
    } = await startWorkoutWithEach(tracker, ['Bench Press']);
    const at = (time: string) => new Date(`2026-12-24T18:00:${time}-05:00`);
    expect(justLogged(await entryToLog(tracker, workout.id, id), at('00.150'))).toBe(false);

    await tracker.logSet(id, { weight: 100, reps: 8 }, 'kg');
    const bench = await entryToLog(tracker, workout.id, id);

    expect(justLogged(bench, at('00.150'))).toBe(true);
    expect(justLogged(bench, at('00.300'))).toBe(false);
    // The phone's clock set back since.
    expect(justLogged(bench, new Date('2026-12-24T17:00:00-05:00'))).toBe(false);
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

describe('A double tap on Log', () => {
  it('is known after a warm-up added to a finished Workout, which goes ahead of its Sets', async () => {
    const clock = clockAt('2026-12-27T18:00:00-05:00');
    const tracker = createTracker(createTestDatabase(), clock);
    const { id: workoutId } = await doWorkout(tracker, 'Bench Press', [{ weight: 80, reps: 8 }]);
    const [{ id }] = await entriesOf(tracker, workoutId);
    clock.setTime('2026-12-28T18:00:00-05:00');

    await tracker.logSet(id, { weight: 40, reps: 10, isWarmUp: true }, 'kg');

    const bench = await entryToLog(tracker, workoutId, id);
    expect(bench.sets.map(set => set.weight)).toEqual([40, 80]);
    expect(justLogged(bench, new Date('2026-12-28T18:00:00.150-05:00'))).toBe(true);
    expect(justLogged(bench, new Date('2026-12-28T18:00:00.300-05:00'))).toBe(false);
  });
});
