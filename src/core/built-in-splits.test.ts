import { createTestDatabase } from './test-database';
import {
  createCategoryCalled,
  doCategoryWorkout,
  findExerciseByName,
  names,
  startsWithOf,
} from './test-helpers';
import { createTracker } from './tracker';

describe('Built-in Splits', () => {
  it('are these five, in order, each with its Categories in order', async () => {
    const tracker = createTracker(createTestDatabase());

    const builtIn = await tracker.getBuiltInSplitsToPick();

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

  it('give each Category the muscle groups it trains', async () => {
    const tracker = createTracker(createTestDatabase());

    const builtIn = await tracker.getBuiltInSplitsToPick();

    const groups = Object.fromEntries(
      builtIn.flatMap(({ categories }) => categories.map(c => [c.name, c.muscleGroups])),
    );
    expect(groups).toEqual({
      Push: ['chest', 'shoulders', 'triceps'],
      Pull: ['back', 'biceps'],
      Legs: ['quads', 'hamstrings', 'glutes', 'calves', 'core'],
      Upper: ['chest', 'back', 'shoulders', 'biceps', 'triceps'],
      Lower: ['quads', 'hamstrings', 'glutes', 'calves', 'core'],
      'Chest & Back': ['chest', 'back'],
      'Shoulders & Arms': ['shoulders', 'biceps', 'triceps'],
      Chest: ['chest'],
      Back: ['back'],
      Shoulders: ['shoulders'],
      Arms: ['biceps', 'triceps'],
      'Chest & Triceps': ['chest', 'triceps'],
      'Back & Biceps': ['back', 'biceps'],
      'Legs & Shoulders': ['shoulders', 'quads', 'hamstrings', 'glutes', 'calves', 'core'],
    });
  });

  it("show the muscle groups of the lifter's own Category of a name, as using one keeps it", async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.createCategory('pull', ['back']);
    const [pushPullLegs] = await tracker.getBuiltInSplitsToPick();

    const preview = await tracker.getBuiltInSplit(pushPullLegs.id);

    expect(preview?.categories.map(({ name, muscleGroups }) => [name, muscleGroups])).toEqual([
      ['Push', ['chest', 'shoulders', 'triceps']],
      ['Pull', ['back']],
      ['Legs', ['quads', 'hamstrings', 'glutes', 'calves', 'core']],
    ]);
  });

  it("give a typed name a built-in Category's muscle groups, whatever its capitals, and others none", async () => {
    const tracker = createTracker(createTestDatabase());

    expect(await tracker.getBuiltInMuscleGroups(' chest & BACK ')).toEqual(['chest', 'back']);
    expect(await tracker.getBuiltInMuscleGroups('Bench Day')).toEqual([]);
  });

  it('bring no Exercises: every Category of each, once used, starts empty', async () => {
    const tracker = createTracker(createTestDatabase());

    const startsWith = [];
    for (const { id } of await tracker.getBuiltInSplitsToPick()) {
      const used = await tracker.createSplitFromBuiltIn(id);
      for (const { category } of (await tracker.getSplit(used.id))?.entries ?? []) {
        startsWith.push(await startsWithOf(tracker, category.id));
      }
    }

    // 3 + 5 + 3 + 5 + 3 Categories, Legs and Push among them more than once.
    expect(startsWith).toEqual(Array(19).fill({ from: 'nothing', names: [] }));
  });

  it('leave out those the lifter has a Split of the name of, whatever its capitals', async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.createSplit('push / pull / LEGS');
    await tracker.deleteSplit((await tracker.createSplit('Arnold')).id);
    await tracker.renameSplit((await tracker.createSplit('Body Part')).id, 'Body Parts');

    const builtIn = await tracker.getBuiltInSplitsToPick();

    // A deleted Split and a renamed one don't count.
    expect(builtIn.map(({ name }) => name)).toEqual([
      'Push / Pull / Legs + Upper / Lower',
      'Arnold',
      'Body Part',
      'Chest & Triceps / Back & Biceps / Legs & Shoulders',
    ]);
  });

  it('are none once the lifter has every one', async () => {
    const tracker = createTracker(createTestDatabase());
    for (const { id } of await tracker.getBuiltInSplitsToPick()) {
      await tracker.createSplitFromBuiltIn(id);
    }

    expect(await tracker.getBuiltInSplitsToPick()).toEqual([]);
  });

  it('read one by ID, as listed, whether the lifter has a Split of its name or not', async () => {
    const tracker = createTracker(createTestDatabase());
    const [pushPullLegs, , arnold] = await tracker.getBuiltInSplitsToPick();
    await tracker.createSplitFromBuiltIn(pushPullLegs.id);

    const previews = [
      await tracker.getBuiltInSplit(pushPullLegs.id),
      await tracker.getBuiltInSplit(arnold.id),
    ];

    expect(previews).toEqual([pushPullLegs, arnold]);
    expect(await tracker.getBuiltInSplit('no-such-split')).toBeUndefined();
  });

  it('keep to the rules: three or more Categories each, none twice', async () => {
    const tracker = createTracker(createTestDatabase());

    for (const { categories } of await tracker.getBuiltInSplitsToPick()) {
      const categoryNames = names(categories);
      expect(categoryNames.length).toBeGreaterThanOrEqual(3);
      expect(new Set(categoryNames).size).toBe(categoryNames.length);
    }
  });

  it('have the same IDs on every install', async () => {
    const firstInstall = createTracker(createTestDatabase());
    const secondInstall = createTracker(createTestDatabase());

    expect(await secondInstall.getBuiltInSplitsToPick()).toEqual(
      await firstInstall.getBuiltInSplitsToPick(),
    );
  });

  it('keep their IDs from one app version to the next', async () => {
    const tracker = createTracker(createTestDatabase());

    const builtIn = await tracker.getBuiltInSplitsToPick();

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
    const [pushPullLegs] = await tracker.getBuiltInSplitsToPick();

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

  it('makes each new Category with the muscle groups of its built-in Category', async () => {
    const tracker = createTracker(createTestDatabase());
    const [pushPullLegs] = await tracker.getBuiltInSplitsToPick();

    await tracker.createSplitFromBuiltIn(pushPullLegs.id);

    expect((await tracker.getCategories()).map(({ name, muscleGroups }) => [name, muscleGroups])).toEqual([
      ['Legs', ['quads', 'hamstrings', 'glutes', 'calves', 'core']],
      ['Pull', ['back', 'biceps']],
      ['Push', ['chest', 'shoulders', 'triceps']],
    ]);
  });

  it('switches off the Split that was active, which is kept', async () => {
    const tracker = createTracker(createTestDatabase());
    const own = await tracker.createSplit('Mine');
    const [, pushPullLegsUpperLower] = await tracker.getBuiltInSplitsToPick();

    await tracker.createSplitFromBuiltIn(pushPullLegsUpperLower.id);

    expect((await tracker.getSplits()).map(({ name, isActive }) => [name, isActive])).toEqual([
      ['Mine', false],
      ['Push / Pull / Legs + Upper / Lower', true],
    ]);
    expect(await tracker.getSplit(own.id)).toBeDefined();
  });

  it('takes the Category the lifter has by each name, whatever its capitals, with its Workouts', async () => {
    const tracker = createTracker(createTestDatabase());
    const push = await tracker.createCategory('push', ['chest']);
    await doCategoryWorkout(tracker, push.id);
    const [pushPullLegs] = await tracker.getBuiltInSplitsToPick();

    const made = await tracker.createSplitFromBuiltIn(pushPullLegs.id);

    const split = await tracker.getSplit(made.id);
    // Kept as it is, its muscle groups too.
    expect(split?.entries[0].category).toEqual({
      id: push.id,
      name: 'push',
      muscleGroups: ['chest'],
    });
    expect(names(await tracker.getCategories())).toEqual(['Legs', 'Pull', 'push']);
    // Push is done, so next up is the one after it.
    expect((await tracker.getNextUp())?.name).toBe('Pull');
  });

  it('keeps the Exercises the lifter set for a Category they have by its name', async () => {
    const tracker = createTracker(createTestDatabase());
    const legs = await createCategoryCalled(tracker, 'Legs');
    await tracker.addExerciseToCategory(legs.id, (await findExerciseByName(tracker, 'Squat')).id);
    const [pushPullLegs] = await tracker.getBuiltInSplitsToPick();

    const made = await tracker.createSplitFromBuiltIn(pushPullLegs.id);

    const split = await tracker.getSplit(made.id);
    expect(split?.entries[2].category.id).toBe(legs.id);
    expect(await startsWithOf(tracker, legs.id)).toEqual({ from: 'edit', names: ['Squat'] });
  });

  it("switches on the lifter's Split of its name instead, as they left it, keeping the other", async () => {
    const tracker = createTracker(createTestDatabase());
    const [, , arnold] = await tracker.getBuiltInSplitsToPick();
    const theirs = await tracker.createSplitFromBuiltIn(arnold.id);
    // Chest & Back, Shoulders & Arms, Legs: moved, one cut and one added.
    const entries = (await tracker.getSplit(theirs.id))?.entries ?? [];
    await tracker.moveCategoryInSplit(entries[2].id, 0);
    await tracker.removeCategoryFromSplit(entries[1].id);
    await tracker.addCategoryToSplit(theirs.id, { name: 'Core', muscleGroups: ['chest'] });
    const other = await tracker.createSplit('Mine');
    await tracker.setActiveSplit(other.id);

    const used = await tracker.createSplitFromBuiltIn(arnold.id);

    expect(used).toEqual({ id: theirs.id });
    expect((await tracker.getSplits()).map(({ name, isActive }) => [name, isActive])).toEqual([
      ['Arnold', true],
      ['Mine', false],
    ]);
    expect(names((await tracker.getSplit(theirs.id))?.entries.map(e => e.category) ?? [])).toEqual(
      ['Legs', 'Chest & Back', 'Core'],
    );
  });

  it('takes a Split the lifter named so, whatever its capitals, making nothing for it', async () => {
    const tracker = createTracker(createTestDatabase());
    const [pushPullLegs] = await tracker.getBuiltInSplitsToPick();
    const theirs = await tracker.createSplit('push / pull / LEGS');

    const used = await tracker.createSplitFromBuiltIn(pushPullLegs.id);

    expect(used).toEqual({ id: theirs.id });
    expect(await tracker.getSplits()).toEqual([
      { id: theirs.id, name: 'push / pull / LEGS', isActive: true, entries: [] },
    ]);
    expect(await tracker.getCategories()).toEqual([]);
  });

  it("leaves the lifter's Split of its name on when it's on already", async () => {
    const tracker = createTracker(createTestDatabase());
    const [pushPullLegs] = await tracker.getBuiltInSplitsToPick();
    const theirs = await tracker.createSplitFromBuiltIn(pushPullLegs.id);

    await tracker.createSplitFromBuiltIn(pushPullLegs.id);

    expect((await tracker.getSplits()).map(({ id, isActive }) => [id, isActive])).toEqual([
      [theirs.id, true],
    ]);
  });

  it('makes a fresh Split once the lifter deleted theirs, or renamed it', async () => {
    const tracker = createTracker(createTestDatabase());
    const [pushPullLegs] = await tracker.getBuiltInSplitsToPick();
    const deleted = await tracker.createSplitFromBuiltIn(pushPullLegs.id);
    await tracker.deleteSplit(deleted.id);
    const renamed = await tracker.createSplitFromBuiltIn(pushPullLegs.id);
    await tracker.renameSplit(renamed.id, 'My PPL');

    const fresh = await tracker.createSplitFromBuiltIn(pushPullLegs.id);

    expect([deleted.id, renamed.id]).not.toContain(fresh.id);
    expect((await tracker.getSplits()).map(({ name, isActive }) => [name, isActive])).toEqual([
      ['My PPL', false],
      ['Push / Pull / Legs', true],
    ]);
    expect(names((await tracker.getSplit(fresh.id))?.entries.map(e => e.category) ?? [])).toEqual(
      ['Push', 'Pull', 'Legs'],
    );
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
