import { createTestDatabase } from './test-database';
import {
  builtInSplitCategoryNames,
  createCategoryCalled,
  deleteCategoryAsOlderAppsDid,
  doCategoryWorkout,
  doWorkout,
  findExerciseByName,
  names,
  withoutBuiltIn,
  startTestWorkout,
  startWorkoutWith,
} from './test-helpers';
import { canChangeCategory, createTracker, type Tracker } from './tracker';

async function categoryNameOf(tracker: Tracker, workoutId: string) {
  return (await tracker.getWorkout(workoutId))?.categoryName;
}

describe('Categories', () => {
  it("start as the built-in Splits' ones, so any of those Splits can be switched on as it is", async () => {
    const tracker = createTracker(createTestDatabase());

    expect(await tracker.getCategories()).toEqual(
      builtInSplitCategoryNames.map(name => ({
        id: expect.any(String),
        name,
        muscleGroups: expect.any(Array),
      })),
    );
    expect(await tracker.getCategoryCalled('Legs')).toMatchObject({
      muscleGroups: ['quads', 'hamstrings', 'glutes', 'calves', 'core'],
    });
  });

  it('are given to a Workout by name, which makes one when there is none called that', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout } = await startWorkoutWith(tracker, 'Bench Press');
    expect(await tracker.getWorkout(workout.id)).toMatchObject({
      categoryId: null,
      categoryName: null,
    });

    await tracker.setWorkoutCategory(workout.id, {
      name: '  Bench Day ',
      muscleGroups: ['triceps', 'chest', 'shoulders'],
    });

    expect(await categoryNameOf(tracker, workout.id)).toBe('Bench Day');
    expect(withoutBuiltIn(await tracker.getCategories())).toEqual([
      { id: expect.any(String), name: 'Bench Day', muscleGroups: ['chest', 'shoulders', 'triceps'] },
    ]);
  });

  it("aren't made again by a name in use, whatever its capitals", async () => {
    const tracker = createTracker(createTestDatabase());
    const first = await doWorkout(tracker, 'Bench Press', [{ weight: 60, reps: 10 }]);
    const second = await doWorkout(tracker, 'Bench Press', [{ weight: 60, reps: 10 }]);
    await tracker.setWorkoutCategory(first.id, { name: 'Bench Day', muscleGroups: ['chest'] });

    await expect(
      tracker.setWorkoutCategory(second.id, { name: 'bench day', muscleGroups: ['back'] }),
    ).rejects.toThrow("There's already a Category called Bench Day");

    expect(withoutBuiltIn(await tracker.getCategories())).toMatchObject([
      { name: 'Bench Day', muscleGroups: ['chest'] },
    ]);
    expect(await categoryNameOf(tracker, second.id)).toBeNull();
  });

  it('are given to a Workout in progress or a finished one, by picking one there already', async () => {
    const tracker = createTracker(createTestDatabase());
    const pull = await createCategoryCalled(tracker, 'Row Day');
    const finished = await doWorkout(tracker, 'Barbell Row', [{ weight: 60, reps: 10 }]);
    const { workout: inProgress } = await startWorkoutWith(tracker, 'Barbell Row');

    await tracker.setWorkoutCategory(finished.id, { id: pull.id });
    await tracker.setWorkoutCategory(inProgress.id, { id: pull.id });

    expect(await categoryNameOf(tracker, finished.id)).toBe('Row Day');
    expect(await categoryNameOf(tracker, inProgress.id)).toBe('Row Day');
  });

  it('can be changed on a Workout started in none, and taken off again, until it is finished', async () => {
    const tracker = createTracker(createTestDatabase());
    const bench = await createCategoryCalled(tracker, 'Bench Day');
    const row = await createCategoryCalled(tracker, 'Row Day');
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');
    const canChange = async () => canChangeCategory((await tracker.getWorkout(workout.id))!);

    await tracker.setWorkoutCategory(workout.id, { id: row.id });
    expect(await canChange()).toBe(true);
    await tracker.setWorkoutCategory(workout.id, null);
    expect(await categoryNameOf(tracker, workout.id)).toBeNull();
    expect(names(withoutBuiltIn(await tracker.getCategories()))).toEqual(['Bench Day', 'Row Day']);
    await tracker.setWorkoutCategory(workout.id, { id: bench.id });
    await tracker.logSet(entry.id, { weight: 60, reps: 10 }, 'kg');
    await tracker.finishWorkout(workout.id);

    expect(await canChange()).toBe(false);
    for (const choice of [{ id: row.id }, { name: 'Leg Day', muscleGroups: ['quads' as const] }, null]) {
      await expect(tracker.setWorkoutCategory(workout.id, choice)).rejects.toThrow(
        'A finished Workout keeps its Category',
      );
    }
    expect(await categoryNameOf(tracker, workout.id)).toBe('Bench Day');
    expect(names(withoutBuiltIn(await tracker.getCategories()))).toEqual(['Bench Day', 'Row Day']);
  });

  it('are given once to a Workout finished in none, which then keeps it', async () => {
    const tracker = createTracker(createTestDatabase());
    const bench = await createCategoryCalled(tracker, 'Bench Day');
    const finished = await doWorkout(tracker, 'Bench Press', [{ weight: 60, reps: 10 }]);
    expect(canChangeCategory((await tracker.getWorkout(finished.id))!)).toBe(true);

    await tracker.setWorkoutCategory(finished.id, { id: bench.id });

    expect(canChangeCategory((await tracker.getWorkout(finished.id))!)).toBe(false);
    await expect(tracker.setWorkoutCategory(finished.id, null)).rejects.toThrow(
      'A finished Workout keeps its Category',
    );
  });

  it('stay on a Workout started in one: by Next up, Start new workout or a repeat', async () => {
    const tracker = createTracker(createTestDatabase());
    const bench = await createCategoryCalled(tracker, 'Bench Day');
    const row = await createCategoryCalled(tracker, 'Row Day');
    const { workout: done } = await doCategoryWorkout(tracker, bench.id);
    const starts = [
      () => tracker.startCategory(bench.id),
      () => tracker.startWorkout({ categoryId: bench.id }),
      () => tracker.startWorkout({ repeatOf: done.id }),
    ];

    for (const start of starts) {
      const { id } = await start();
      expect(canChangeCategory((await tracker.getWorkout(id))!)).toBe(false);
      for (const choice of [{ id: row.id }, null]) {
        await expect(tracker.setWorkoutCategory(id, choice)).rejects.toThrow(
          'This Workout started in its Category, so it stays in it',
        );
      }
      expect(await categoryNameOf(tracker, id)).toBe('Bench Day');
      await tracker.discardWorkout(id);
    }
  });

  it('can be given to a repeat of a Workout in none', async () => {
    const tracker = createTracker(createTestDatabase());
    const bench = await createCategoryCalled(tracker, 'Bench Day');
    const row = await createCategoryCalled(tracker, 'Row Day');
    const done = await doWorkout(tracker, 'Bench Press', [{ weight: 60, reps: 10 }]);
    const repeat = await tracker.startWorkout({ repeatOf: done.id });

    await tracker.setWorkoutCategory(repeat.id, { id: row.id });
    await tracker.setWorkoutCategory(repeat.id, { id: bench.id });

    expect(await categoryNameOf(tracker, repeat.id)).toBe('Bench Day');
  });

  it("aren't given without a name or a muscle group, to a Workout that isn't there, or from one that isn't", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout } = await startWorkoutWith(tracker, 'Bench Press');

    await expect(
      tracker.setWorkoutCategory(workout.id, { name: '  ', muscleGroups: ['chest'] }),
    ).rejects.toThrow('A Category needs a name');
    await expect(
      tracker.setWorkoutCategory(workout.id, { name: 'Bench Day', muscleGroups: [] }),
    ).rejects.toThrow('A Category needs at least one muscle group');
    await expect(tracker.setWorkoutCategory(workout.id, { id: 'no-such' })).rejects.toThrow(
      'No such Category',
    );
    await expect(
      tracker.setWorkoutCategory('no-such', { name: 'Bench Day', muscleGroups: ['chest'] }),
    ).rejects.toThrow('No such Workout');
    // Nothing is left behind by the one that failed.
    expect(withoutBuiltIn(await tracker.getCategories())).toEqual([]);
  });

  it('start a Workout in one, empty when it starts with no Exercises', async () => {
    const tracker = createTracker(createTestDatabase());
    const legs = await createCategoryCalled(tracker, 'Leg Day');

    const workout = await tracker.startCategory(legs.id);

    expect(await tracker.getWorkout(workout.id)).toMatchObject({
      categoryId: legs.id,
      categoryName: 'Leg Day',
      entries: [],
    });
    await tracker.discardWorkout(workout.id);
    await expect(tracker.startCategory('no-such')).rejects.toThrow(
      'No such Category',
    );
    expect(await tracker.getWorkoutInProgress()).toBeNull();
  });

  it('are listed by name', async () => {
    const tracker = createTracker(createTestDatabase());
    for (const name of ['row day', 'Leg Day', 'Squat Day']) await createCategoryCalled(tracker, name);

    expect(names(withoutBuiltIn(await tracker.getCategories()))).toEqual([
      'Leg Day',
      'row day',
      'Squat Day',
    ]);
  });

  it('need a name no other Category has', async () => {
    const tracker = createTracker(createTestDatabase());
    await createCategoryCalled(tracker, 'Bench Day');

    await expect(tracker.createCategory(' ', ['chest'])).rejects.toThrow('A Category needs a name');
    await expect(tracker.createCategory('BENCH DAY', ['chest'])).rejects.toThrow(
      "There's already a Category called Bench Day",
    );
  });

  it("have muscle groups, each once, in the library's order", async () => {
    const tracker = createTracker(createTestDatabase());

    const pull = await tracker.createCategory('Row Day', ['biceps', 'back', 'biceps']);

    expect(pull.muscleGroups).toEqual(['back', 'biceps']);
    expect(withoutBuiltIn(await tracker.getCategories())).toMatchObject([
      { name: 'Row Day', muscleGroups: ['back', 'biceps'] },
    ]);
  });

  it('need at least one muscle group', async () => {
    const tracker = createTracker(createTestDatabase());

    await expect(tracker.createCategory('Bench Day', [])).rejects.toThrow(
      'A Category needs at least one muscle group',
    );
    expect(withoutBuiltIn(await tracker.getCategories())).toEqual([]);
  });

  it('have their muscle groups changed, a group taken out coming back when picked again', async () => {
    const tracker = createTracker(createTestDatabase());
    const pull = await tracker.createCategory('Row Day', ['back', 'biceps']);

    await tracker.setCategoryMuscleGroups(pull.id, ['back']);
    expect(withoutBuiltIn(await tracker.getCategories())).toMatchObject([
      { muscleGroups: ['back'] },
    ]);

    await tracker.setCategoryMuscleGroups(pull.id, ['shoulders', 'biceps', 'back']);
    expect(await tracker.getCategory(pull.id)).toEqual({
      id: pull.id,
      name: 'Row Day',
      muscleGroups: ['back', 'shoulders', 'biceps'],
    });
    expect(await tracker.getCategory('no-such')).toBeUndefined();
  });

  it("can't have their muscle groups taken away, or changed once they're not there", async () => {
    const tracker = createTracker(createTestDatabase());
    const pull = await tracker.createCategory('Row Day', ['back', 'biceps']);

    await expect(tracker.setCategoryMuscleGroups(pull.id, [])).rejects.toThrow(
      'A Category needs at least one muscle group',
    );
    await expect(tracker.setCategoryMuscleGroups('no-such', ['back'])).rejects.toThrow(
      'No such Category',
    );
    expect(withoutBuiltIn(await tracker.getCategories())).toMatchObject([
      { muscleGroups: ['back', 'biceps'] },
    ]);
  });

  it('are found by a typed name, whatever its capitals', async () => {
    const tracker = createTracker(createTestDatabase());
    const push = await tracker.createCategory('Bench Day', ['chest']);

    expect(await tracker.getCategoryCalled('  bENCH dAY ')).toEqual(push);
    expect(await tracker.getCategoryCalled('Row Day')).toBeUndefined();
  });

  it("deleted by an older app aren't listed, and their names are free again", async () => {
    const db = createTestDatabase();
    const tracker = createTracker(db);
    const push = await createCategoryCalled(tracker, 'Bench Day');

    deleteCategoryAsOlderAppsDid(db, push.id);

    expect(withoutBuiltIn(await tracker.getCategories())).toEqual([]);
    expect(await tracker.getCategoryCalled('Bench Day')).toBeUndefined();
    expect(await createCategoryCalled(tracker, 'Bench Day')).toMatchObject({ name: 'Bench Day' });
  });
});

describe('The Category that narrows Choose exercise', () => {
  it("is the Workout's, in progress or finished, the swapped Exercise's Workout's, or the Category itself", async () => {
    const tracker = createTracker(createTestDatabase());
    const pull = await tracker.createCategory('Row Day', ['back', 'biceps']);
    const { workout: finished } = await doCategoryWorkout(tracker, pull.id);
    const inProgress = await startTestWorkout(tracker, { categoryId: pull.id });
    const row = await findExerciseByName(tracker, 'Barbell Row');
    const entry = await tracker.addExerciseToWorkout(inProgress.id, row.id);

    const narrowing = [
      await tracker.getNarrowingCategory({ workoutId: inProgress.id }),
      await tracker.getNarrowingCategory({ workoutId: finished.id }),
      await tracker.getNarrowingCategory({ exerciseEntryId: entry.id }),
    ];

    expect(narrowing).toEqual([pull, pull, pull]);
  });

  it("is none for a Workout in no Category, or what isn't there", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');

    const narrowing = [
      await tracker.getNarrowingCategory({ workoutId: workout.id }),
      await tracker.getNarrowingCategory({ exerciseEntryId: entry.id }),
      await tracker.getNarrowingCategory({ workoutId: 'no-such' }),
      await tracker.getNarrowingCategory({ exerciseEntryId: 'no-such' }),
    ];

    expect(narrowing).toEqual([null, null, null, null]);
  });
});
