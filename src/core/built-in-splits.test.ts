import { createTestDatabase } from './test-database';
import { doCategoryWorkout, names } from './test-helpers';
import { createTracker } from './tracker';

describe('Built-in Splits', () => {
  it('are these five, in order, each with its Categories in order', async () => {
    const tracker = createTracker(createTestDatabase());

    const builtIn = await tracker.getBuiltInSplits();

    expect(builtIn.map(({ name, categories }) => [name, names(categories)])).toEqual([
      ['Push / Pull / Legs', ['Push', 'Pull', 'Legs']],
      ['Push / Pull / Legs + Upper / Lower', ['Push', 'Pull', 'Legs', 'Upper', 'Lower']],
      ['Arnold', ['Chest & Back', 'Shoulders & Arms', 'Legs']],
      ['Body Part', ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms']],
      [
        'Chest & Triceps / Back & Biceps / Legs & Shoulders',
        ['Chest & Triceps', 'Back & Biceps', 'Legs & Shoulders'],
      ],
    ]);
  });

  it('start each of their Categories with these Exercises from the library, in order', async () => {
    const tracker = createTracker(createTestDatabase());

    const startingExercises: Record<string, string[]> = {};
    for (const { id } of await tracker.getBuiltInSplits()) {
      for (const category of (await tracker.getBuiltInSplit(id))?.categories ?? []) {
        startingExercises[category.name] = names(category.startingExercises);
      }
    }

    expect(startingExercises).toEqual({
      Push: [
        'Bench Press',
        'Overhead Press',
        'Incline Dumbbell Press',
        'Lateral Raise',
        'Triceps Pushdown',
        'Overhead Triceps Extension',
      ],
      Pull: ['Deadlift', 'Pull-up', 'Seated Cable Row', 'Face Pull', 'Barbell Curl', 'Hammer Curl'],
      Legs: [
        'Squat',
        'Romanian Deadlift',
        'Leg Press',
        'Leg Curl',
        'Leg Extension',
        'Standing Calf Raise',
      ],
      Upper: [
        'Bench Press',
        'Barbell Row',
        'Overhead Press',
        'Lat Pulldown',
        'Dumbbell Curl',
        'Triceps Pushdown',
      ],
      Lower: [
        'Squat',
        'Romanian Deadlift',
        'Bulgarian Split Squat',
        'Leg Curl',
        'Standing Calf Raise',
        'Hanging Leg Raise',
      ],
      'Chest & Back': [
        'Bench Press',
        'Pull-up',
        'Incline Dumbbell Press',
        'Barbell Row',
        'Cable Fly',
        'Lat Pulldown',
      ],
      'Shoulders & Arms': [
        'Overhead Press',
        'Lateral Raise',
        'Barbell Curl',
        'Skull Crusher',
        'Hammer Curl',
        'Triceps Pushdown',
      ],
      Chest: ['Bench Press', 'Incline Dumbbell Press', 'Dip', 'Cable Fly', 'Push-up'],
      Back: ['Deadlift', 'Pull-up', 'Barbell Row', 'Lat Pulldown', 'Seated Cable Row'],
      Shoulders: [
        'Overhead Press',
        'Dumbbell Shoulder Press',
        'Lateral Raise',
        'Reverse Fly',
        'Face Pull',
      ],
      Arms: [
        'Barbell Curl',
        'Close-Grip Bench Press',
        'Hammer Curl',
        'Skull Crusher',
        'Preacher Curl',
        'Triceps Pushdown',
      ],
      'Chest & Triceps': [
        'Bench Press',
        'Incline Dumbbell Press',
        'Cable Fly',
        'Dip',
        'Triceps Pushdown',
        'Skull Crusher',
      ],
      'Back & Biceps': [
        'Deadlift',
        'Pull-up',
        'Barbell Row',
        'Lat Pulldown',
        'Barbell Curl',
        'Hammer Curl',
      ],
      'Legs & Shoulders': [
        'Squat',
        'Romanian Deadlift',
        'Leg Press',
        'Overhead Press',
        'Lateral Raise',
        'Standing Calf Raise',
      ],
    });
  });

  it('say which of their Categories the lifter has done already, by name whatever its capitals', async () => {
    const tracker = createTracker(createTestDatabase());
    const push = await tracker.createCategory('push');
    await doCategoryWorkout(tracker, push.id);
    // A Workout discarded in Pull was never done.
    const pull = await tracker.createCategory('Pull');
    const discarded = await tracker.startWorkout({ categoryId: pull.id });
    await tracker.discardWorkout(discarded.id);
    const [pushPullLegs] = await tracker.getBuiltInSplits();

    const preview = await tracker.getBuiltInSplit(pushPullLegs.id);

    expect(preview?.categories.map(({ name, alreadyDone }) => [name, alreadyDone])).toEqual([
      ['Push', true],
      ['Pull', false],
      ['Legs', false],
    ]);
  });

  it('keep to the rules: three or more Categories each, five or six starting Exercises each, nothing twice', async () => {
    const tracker = createTracker(createTestDatabase());

    for (const { id } of await tracker.getBuiltInSplits()) {
      const split = await tracker.getBuiltInSplit(id);
      const categoryNames = names(split?.categories ?? []);
      expect(categoryNames.length).toBeGreaterThanOrEqual(3);
      expect(new Set(categoryNames).size).toBe(categoryNames.length);
      for (const { startingExercises } of split?.categories ?? []) {
        expect(startingExercises.length).toBeGreaterThanOrEqual(5);
        expect(startingExercises.length).toBeLessThanOrEqual(6);
        expect(new Set(names(startingExercises)).size).toBe(startingExercises.length);
        expect(startingExercises.every(exercise => !exercise.isCustom)).toBe(true);
      }
    }
  });

  it('have the same IDs on every install', async () => {
    const firstInstall = createTracker(createTestDatabase());
    const secondInstall = createTracker(createTestDatabase());

    expect(await secondInstall.getBuiltInSplits()).toEqual(await firstInstall.getBuiltInSplits());
  });

  it('keep their IDs from one app version to the next', async () => {
    const tracker = createTracker(createTestDatabase());

    const builtIn = await tracker.getBuiltInSplits();

    // More may be added, but a published ID must never change, disappear or
    // move to another one.
    expect(Object.fromEntries(builtIn.map(({ id, name }) => [id, name]))).toMatchObject(
      publishedSplitIds,
    );
    expect(
      Object.fromEntries(
        builtIn.flatMap(({ categories }) => categories.map(({ id, name }) => [id, name])),
      ),
    ).toMatchObject(publishedCategoryIds);
  });
});

// Backup files and other installs refer to these IDs, and the lifter's
// Categories refer to the built-in Categories'.
const publishedSplitIds = {
  '51db9097-befc-4a40-915b-26bb0844f995': 'Push / Pull / Legs',
  'c0bd739d-d770-4792-8c79-308ca52da2c3': 'Push / Pull / Legs + Upper / Lower',
  'a662328e-825e-4631-9d98-a86b519f7376': 'Arnold',
  'd050d1a2-e825-44f3-8656-371c0e6ec2aa': 'Body Part',
  'f93c53f1-a6dc-4e1f-8abd-9468a64aced3': 'Chest & Triceps / Back & Biceps / Legs & Shoulders',
};

const publishedCategoryIds = {
  '38f8b3de-8fd7-46f0-9385-48f8e4e13f12': 'Push',
  '789a6abc-bb55-469b-8f28-f34af574ffce': 'Pull',
  'c73fe287-ecb4-44d9-a5b9-18c1053a19d9': 'Legs',
  '8a3a301b-e523-4838-b3eb-e2cedc4a2aa9': 'Upper',
  '2f292265-1e87-4745-87a8-30401f11bc50': 'Lower',
  '8710ad5a-ba8e-4980-85a3-f930165ff6f3': 'Chest & Back',
  'e5365548-17c4-417b-883a-c94e90366025': 'Shoulders & Arms',
  '813f000c-5390-458d-9c2f-d97b71c0c932': 'Chest',
  '937118b2-58a1-4a0b-86f6-2f5d73155262': 'Back',
  'aac263d5-600f-49e3-b787-7cc4108b73c9': 'Shoulders',
  'ca5ac964-fc97-4b99-bbf3-1746a7882314': 'Arms',
  '42942ea6-acff-4d08-8140-2eb31c7b9829': 'Chest & Triceps',
  '31f46577-0128-486a-b46e-aedca2886a61': 'Back & Biceps',
  '6438ade9-e455-4fdd-8bc1-85def285aa64': 'Legs & Shoulders',
};

describe('Using a built-in Split', () => {
  it("makes a Split of the lifter's own, with its name and Categories in order, and switches it on", async () => {
    const tracker = createTracker(createTestDatabase());
    const [pushPullLegs] = await tracker.getBuiltInSplits();

    const made = await tracker.createSplitFromBuiltIn(pushPullLegs.id);

    const split = await tracker.getSplit(made.id);
    expect(split).toMatchObject({ name: 'Push / Pull / Legs', isActive: true });
    expect(names(split?.entries.map(({ category }) => category) ?? [])).toEqual([
      'Push',
      'Pull',
      'Legs',
    ]);
    expect(names(await tracker.getCategories())).toEqual(['Legs', 'Pull', 'Push']);
  });

  it('switches off the Split that was active, which is kept', async () => {
    const tracker = createTracker(createTestDatabase());
    const own = await tracker.createSplit('Mine');
    const [, pushPullLegsUpperLower] = await tracker.getBuiltInSplits();

    await tracker.createSplitFromBuiltIn(pushPullLegsUpperLower.id);

    expect((await tracker.getSplits()).map(({ name, isActive }) => [name, isActive])).toEqual([
      ['Mine', false],
      ['Push / Pull / Legs + Upper / Lower', true],
    ]);
    expect(await tracker.getSplit(own.id)).toBeDefined();
  });

  it('takes the Category the lifter has by each name, whatever its capitals, with its Workouts', async () => {
    const tracker = createTracker(createTestDatabase());
    const push = await tracker.createCategory('push');
    await doCategoryWorkout(tracker, push.id);
    const [pushPullLegs] = await tracker.getBuiltInSplits();

    const made = await tracker.createSplitFromBuiltIn(pushPullLegs.id);

    const split = await tracker.getSplit(made.id);
    expect(split?.entries[0].category).toEqual({ id: push.id, name: 'push' });
    expect(names(await tracker.getCategories())).toEqual(['Legs', 'Pull', 'push']);
    // Push is done, so next up is the one after it.
    expect((await tracker.getNextUp())?.name).toBe('Pull');
  });

  it('can be used twice, making two Splits over the same Categories', async () => {
    const tracker = createTracker(createTestDatabase());
    const [, , arnold] = await tracker.getBuiltInSplits();

    const first = await tracker.createSplitFromBuiltIn(arnold.id);
    const second = await tracker.createSplitFromBuiltIn(arnold.id);

    const categoryIdsOf = async (id: string) =>
      (await tracker.getSplit(id))?.entries.map(({ category }) => category.id);
    expect(await categoryIdsOf(second.id)).toEqual(await categoryIdsOf(first.id));
    expect((await tracker.getSplit(first.id))?.isActive).toBe(false);
    expect((await tracker.getSplit(second.id))?.isActive).toBe(true);
  });

  it("is refused for a built-in Split that doesn't exist, making nothing", async () => {
    const tracker = createTracker(createTestDatabase());

    await expect(tracker.createSplitFromBuiltIn('no-such-split')).rejects.toThrow(
      'No such built-in Split',
    );

    expect(await tracker.getSplits()).toEqual([]);
    expect(await tracker.getCategories()).toEqual([]);
  });
});
