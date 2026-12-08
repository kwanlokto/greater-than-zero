import { createTestDatabase } from './test-database';
import {
  createCategoryCalled,
  deleteCategoryAsOlderAppsDid,
  doCategoryWorkout,
  doWorkout,
  findExerciseByName,
  names,
  startWorkoutWith,
} from './test-helpers';
import { createTracker, type Tracker } from './tracker';

async function categoryNameOf(tracker: Tracker, workoutId: string) {
  return (await tracker.getWorkout(workoutId))?.categoryName;
}

describe('Categories', () => {
  it('are given to a Workout by name, which makes one when there is none called that', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout } = await startWorkoutWith(tracker, 'Bench Press');
    expect(await tracker.getWorkout(workout.id)).toMatchObject({
      categoryId: null,
      categoryName: null,
    });

    await tracker.setWorkoutCategory(workout.id, {
      name: '  Push ',
      muscleGroups: ['triceps', 'chest', 'shoulders'],
    });

    expect(await categoryNameOf(tracker, workout.id)).toBe('Push');
    expect(await tracker.getCategories()).toEqual([
      { id: expect.any(String), name: 'Push', muscleGroups: ['chest', 'shoulders', 'triceps'] },
    ]);
  });

  it("aren't made again by a name in use, whatever its capitals: that one is picked instead", async () => {
    const tracker = createTracker(createTestDatabase());
    const first = await doWorkout(tracker, 'Bench Press', [{ weight: 60, reps: 10 }]);
    const second = await doWorkout(tracker, 'Bench Press', [{ weight: 60, reps: 10 }]);
    await tracker.setWorkoutCategory(first.id, { name: 'Push', muscleGroups: ['chest'] });

    await expect(
      tracker.setWorkoutCategory(second.id, { name: 'push', muscleGroups: ['back'] }),
    ).rejects.toThrow("There's already a Category called Push");

    expect(await tracker.getCategories()).toMatchObject([
      { name: 'Push', muscleGroups: ['chest'] },
    ]);
    expect(await categoryNameOf(tracker, second.id)).toBeNull();
  });

  it('are given to a Workout in progress or a finished one, by picking one there already', async () => {
    const tracker = createTracker(createTestDatabase());
    const pull = await createCategoryCalled(tracker, 'Pull');
    const finished = await doWorkout(tracker, 'Barbell Row', [{ weight: 60, reps: 10 }]);
    const { workout: inProgress } = await startWorkoutWith(tracker, 'Barbell Row');

    await tracker.setWorkoutCategory(finished.id, { id: pull.id });
    await tracker.setWorkoutCategory(inProgress.id, { id: pull.id });

    expect(await categoryNameOf(tracker, finished.id)).toBe('Pull');
    expect(await categoryNameOf(tracker, inProgress.id)).toBe('Pull');
  });

  it('can be taken off a Workout again', async () => {
    const tracker = createTracker(createTestDatabase());
    const push = await createCategoryCalled(tracker, 'Push');
    const { workout } = await doCategoryWorkout(tracker, push.id);

    await tracker.setWorkoutCategory(workout.id, null);

    expect(await categoryNameOf(tracker, workout.id)).toBeNull();
    expect(names(await tracker.getCategories())).toEqual(['Push']);
  });

  it("aren't given without a name or a muscle group, to a Workout that isn't there, or from one that isn't", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout } = await startWorkoutWith(tracker, 'Bench Press');

    await expect(
      tracker.setWorkoutCategory(workout.id, { name: '  ', muscleGroups: ['chest'] }),
    ).rejects.toThrow('A Category needs a name');
    await expect(
      tracker.setWorkoutCategory(workout.id, { name: 'Push', muscleGroups: [] }),
    ).rejects.toThrow('A Category needs at least one muscle group');
    await expect(tracker.setWorkoutCategory(workout.id, { id: 'no-such' })).rejects.toThrow(
      'No such Category',
    );
    await expect(
      tracker.setWorkoutCategory('no-such', { name: 'Push', muscleGroups: ['chest'] }),
    ).rejects.toThrow('No such Workout');
    // Nothing is left behind by the one that failed.
    expect(await tracker.getCategories()).toEqual([]);
  });

  it('start an empty Workout already in one', async () => {
    const tracker = createTracker(createTestDatabase());
    const legs = await createCategoryCalled(tracker, 'Legs');

    const workout = await tracker.startWorkout({ categoryId: legs.id });

    expect(await tracker.getWorkout(workout.id)).toMatchObject({
      categoryId: legs.id,
      categoryName: 'Legs',
      entries: [],
    });
    await tracker.discardWorkout(workout.id);
    await expect(tracker.startWorkout({ categoryId: 'no-such' })).rejects.toThrow(
      'No such Category',
    );
    expect(await tracker.getWorkoutInProgress()).toBeNull();
  });

  it('are listed by name', async () => {
    const tracker = createTracker(createTestDatabase());
    for (const name of ['pull', 'Legs', 'Push']) await createCategoryCalled(tracker, name);

    expect(names(await tracker.getCategories())).toEqual(['Legs', 'pull', 'Push']);
  });

  it('need a name no other Category has', async () => {
    const tracker = createTracker(createTestDatabase());
    await createCategoryCalled(tracker, 'Push');

    await expect(tracker.createCategory(' ', ['chest'])).rejects.toThrow('A Category needs a name');
    await expect(tracker.createCategory('PUSH', ['chest'])).rejects.toThrow(
      "There's already a Category called Push",
    );
  });

  it("have muscle groups, each once, in the library's order", async () => {
    const tracker = createTracker(createTestDatabase());

    const pull = await tracker.createCategory('Pull', ['biceps', 'back', 'biceps']);

    expect(pull.muscleGroups).toEqual(['back', 'biceps']);
    expect(await tracker.getCategories()).toMatchObject([
      { name: 'Pull', muscleGroups: ['back', 'biceps'] },
    ]);
  });

  it('need at least one muscle group', async () => {
    const tracker = createTracker(createTestDatabase());

    await expect(tracker.createCategory('Push', [])).rejects.toThrow(
      'A Category needs at least one muscle group',
    );
    expect(await tracker.getCategories()).toEqual([]);
  });

  it('have their muscle groups changed, a group taken out coming back when picked again', async () => {
    const tracker = createTracker(createTestDatabase());
    const pull = await tracker.createCategory('Pull', ['back', 'biceps']);

    await tracker.setCategoryMuscleGroups(pull.id, ['back']);
    expect(await tracker.getCategories()).toMatchObject([{ muscleGroups: ['back'] }]);

    await tracker.setCategoryMuscleGroups(pull.id, ['shoulders', 'biceps', 'back']);
    expect(await tracker.getCategory(pull.id)).toEqual({
      id: pull.id,
      name: 'Pull',
      muscleGroups: ['back', 'shoulders', 'biceps'],
    });
    expect(await tracker.getCategory('no-such')).toBeUndefined();
  });

  it("can't have their muscle groups taken away, or changed once they're not there", async () => {
    const tracker = createTracker(createTestDatabase());
    const pull = await tracker.createCategory('Pull', ['back', 'biceps']);

    await expect(tracker.setCategoryMuscleGroups(pull.id, [])).rejects.toThrow(
      'A Category needs at least one muscle group',
    );
    await expect(tracker.setCategoryMuscleGroups('no-such', ['back'])).rejects.toThrow(
      'No such Category',
    );
    expect(await tracker.getCategories()).toMatchObject([{ muscleGroups: ['back', 'biceps'] }]);
  });

  it('are found by a typed name, whatever its capitals', async () => {
    const tracker = createTracker(createTestDatabase());
    const push = await tracker.createCategory('Push', ['chest']);

    expect(await tracker.getCategoryCalled('  pUSH ')).toEqual(push);
    expect(await tracker.getCategoryCalled('Pull')).toBeUndefined();
  });

  it("deleted by an older app aren't listed, and their names are free again", async () => {
    const db = createTestDatabase();
    const tracker = createTracker(db);
    const push = await createCategoryCalled(tracker, 'Push');

    deleteCategoryAsOlderAppsDid(db, push.id);

    expect(await tracker.getCategories()).toEqual([]);
    expect(await tracker.getCategoryCalled('Push')).toBeUndefined();
    expect(await createCategoryCalled(tracker, 'Push')).toMatchObject({ name: 'Push' });
  });
});

describe('The Category that narrows Choose exercise', () => {
  it("is the Workout's, in progress or finished, the swapped Exercise's Workout's, or the Category itself", async () => {
    const tracker = createTracker(createTestDatabase());
    const pull = await tracker.createCategory('Pull', ['back', 'biceps']);
    const { workout: finished } = await doCategoryWorkout(tracker, pull.id);
    const inProgress = await tracker.startWorkout({ categoryId: pull.id });
    const row = await findExerciseByName(tracker, 'Barbell Row');
    const entry = await tracker.addExerciseToWorkout(inProgress.id, row.id);

    const narrowing = [
      await tracker.getNarrowingCategory({ workoutId: inProgress.id }),
      await tracker.getNarrowingCategory({ workoutId: finished.id }),
      await tracker.getNarrowingCategory({ exerciseEntryId: entry.id }),
      await tracker.getNarrowingCategory({ categoryId: pull.id }),
    ];

    expect(narrowing).toEqual([pull, pull, pull, pull]);
  });

  it("is none for a Workout in no Category, or what isn't there", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Bench Press');

    const narrowing = [
      await tracker.getNarrowingCategory({ workoutId: workout.id }),
      await tracker.getNarrowingCategory({ exerciseEntryId: entry.id }),
      await tracker.getNarrowingCategory({ workoutId: 'no-such' }),
      await tracker.getNarrowingCategory({ exerciseEntryId: 'no-such' }),
      await tracker.getNarrowingCategory({ categoryId: 'no-such' }),
    ];

    expect(narrowing).toEqual([null, null, null, null, null]);
  });
});
