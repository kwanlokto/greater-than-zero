import { createTestDatabase } from './test-database';
import {
  createCategoryCalled,
  doCategoryWorkout,
  findBuiltInSplit,
  findExerciseByName,
  names,
  startsWithOf,
} from './test-helpers';
import { createTracker, muscleGroups } from './tracker';

describe('Built-in Splits', () => {
  // From one Category to six, fewest first, then the most used first: see
  // docs/research/training-splits.md.
  it('are these, in order, each with its Categories in order', async () => {
    const tracker = createTracker(createTestDatabase());

    const builtIn = await tracker.getBuiltInSplitsToPick();

    expect(builtIn.map(({ name, categories }) => [name, names(categories)])).toEqual([
      ['Full Body', ['Full Body']],
      ['Upper / Lower', ['Upper', 'Lower']],
      ['Full Body A / B', ['Full Body A', 'Full Body B']],
      ['Push / Pull', ['Push & Quads', 'Pull & Hamstrings']],
      ['Torso / Limbs', ['Torso', 'Limbs']],
      ['Anterior / Posterior', ['Anterior', 'Posterior']],
      ['Push / Pull / Legs', ['Push', 'Pull', 'Legs']],
      ['Arnold', ['Chest & Back', 'Shoulders & Arms', 'Legs']],
      ['Full Body A / B / C', ['Full Body A', 'Full Body B', 'Full Body C']],
      ['Upper / Lower / Full Body', ['Upper', 'Lower', 'Full Body']],
      [
        'Chest & Triceps / Back & Biceps / Legs & Shoulders',
        ['Chest & Triceps', 'Back & Biceps', 'Legs & Shoulders'],
      ],
      ['PHUL', ['Upper Power', 'Lower Power', 'Upper Hypertrophy', 'Lower Hypertrophy']],
      ['5/3/1', ['Press Day', 'Deadlift Day', 'Bench Day', 'Squat Day']],
      ['Push / Pull / Legs / Arms', ['Push', 'Pull', 'Legs', 'Arms']],
      [
        'Chest & Triceps / Back & Biceps / Shoulders / Legs',
        ['Chest & Triceps', 'Back & Biceps', 'Shoulders', 'Legs'],
      ],
      ['Full Body A / B / C / D', ['Full Body A', 'Full Body B', 'Full Body C', 'Full Body D']],
      ['Chest / Back / Legs / Shoulders & Arms', ['Chest', 'Back', 'Legs', 'Shoulders & Arms']],
      [
        'Chest & Shoulders / Back / Legs / Arms & Abs',
        ['Chest & Shoulders', 'Back', 'Legs', 'Arms & Abs'],
      ],
      ['Push / Pull / Legs / Shoulders & Arms', ['Push', 'Pull', 'Legs', 'Shoulders & Arms']],
      [
        'Full Body / Upper / Lower / Shoulders & Arms',
        ['Full Body', 'Upper', 'Lower', 'Shoulders & Arms'],
      ],
      [
        'Upper / Lower / Push & Quads / Pull & Hamstrings',
        ['Upper', 'Lower', 'Push & Quads', 'Pull & Hamstrings'],
      ],
      [
        'Upper Anterior / Lower Posterior / Upper Posterior / Quads & Abs',
        ['Upper Anterior', 'Lower Posterior', 'Upper Posterior', 'Quads & Abs'],
      ],
      ['Push / Pull / Legs + Upper / Lower', ['Push', 'Pull', 'Legs', 'Upper', 'Lower']],
      ['Body Part', ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms']],
      [
        'PHAT',
        ['Upper Power', 'Lower Power', 'Back & Shoulders', 'Lower Hypertrophy', 'Chest & Arms'],
      ],
      ['Body Part + Core', ['Legs', 'Back', 'Chest', 'Shoulders', 'Arms', 'Core']],
    ]);
  });

  it('give each Category the muscle groups it trains', async () => {
    const tracker = createTracker(createTestDatabase());

    const builtIn = [];
    for (const { id } of await tracker.getBuiltInSplitsToPick()) {
      builtIn.push((await tracker.getBuiltInSplit(id))!);
    }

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
      'Full Body': [...muscleGroups],
      'Full Body A': [...muscleGroups],
      'Full Body B': [...muscleGroups],
      'Full Body C': [...muscleGroups],
      'Full Body D': [...muscleGroups],
      'Push & Quads': ['chest', 'shoulders', 'triceps', 'quads', 'calves'],
      'Pull & Hamstrings': ['back', 'shoulders', 'biceps', 'hamstrings', 'glutes', 'core'],
      Torso: ['chest', 'back', 'shoulders', 'core'],
      Limbs: ['biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves'],
      Anterior: ['chest', 'shoulders', 'biceps', 'quads', 'core'],
      Posterior: ['back', 'shoulders', 'triceps', 'hamstrings', 'glutes', 'calves'],
      'Upper Power': ['chest', 'back', 'shoulders', 'biceps', 'triceps'],
      'Upper Hypertrophy': ['chest', 'back', 'shoulders', 'biceps', 'triceps'],
      'Lower Power': ['quads', 'hamstrings', 'glutes', 'calves', 'core'],
      'Lower Hypertrophy': ['quads', 'hamstrings', 'glutes', 'calves', 'core'],
      'Press Day': ['back', 'shoulders', 'core'],
      'Deadlift Day': ['back', 'shoulders', 'core'],
      'Bench Day': ['chest', 'back', 'core'],
      'Squat Day': ['shoulders', 'quads', 'core'],
      'Chest & Shoulders': ['chest', 'shoulders'],
      'Arms & Abs': ['biceps', 'triceps', 'core'],
      'Upper Anterior': ['chest', 'shoulders', 'biceps'],
      'Lower Posterior': ['hamstrings', 'glutes', 'calves'],
      'Upper Posterior': ['back', 'shoulders', 'triceps'],
      'Quads & Abs': ['quads', 'core'],
      'Back & Shoulders': ['back', 'shoulders'],
      'Chest & Arms': ['chest', 'biceps', 'triceps'],
      Core: ['core'],
    });
  });

  it("show the lifter's own Category of a name, whatever its capitals, as using one keeps it", async () => {
    const tracker = createTracker(createTestDatabase());
    const pull = await tracker.createCategory('PULL', ['back']);
    const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');

    const preview = await tracker.getBuiltInSplit(pushPullLegs.id);

    const shown = preview?.categories.map(({ name, muscleGroups, theirs }) => [
      name,
      muscleGroups,
      theirs,
    ]);
    expect(shown).toEqual([
      ['Push', ['chest', 'shoulders', 'triceps'], null],
      ['PULL', ['back'], pull.id],
      ['Legs', ['quads', 'hamstrings', 'glutes', 'calves', 'core'], null],
    ]);
  });

  it('show each Category as "Use this split" makes it', async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.createCategory('PULL', ['back', 'biceps']);
    const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');
    const preview = await tracker.getBuiltInSplit(pushPullLegs.id);

    const used = await tracker.createSplitFromBuiltIn(pushPullLegs.id);

    const made = (await tracker.getSplit(used.id))?.entries.map(({ category }) => category);
    expect(made?.map(({ name, muscleGroups }) => ({ name, muscleGroups }))).toEqual(
      preview?.categories.map(({ name, muscleGroups }) => ({ name, muscleGroups })),
    );
    expect(names(made ?? [])).toEqual(['Push', 'PULL', 'Legs']);
  });

  it("give a typed name a built-in Category's muscle groups, whatever its capitals, and others none", async () => {
    const tracker = createTracker(createTestDatabase());

    expect(await tracker.getBuiltInMuscleGroups(' chest & BACK ')).toEqual(['chest', 'back']);
    expect(await tracker.getBuiltInMuscleGroups('Leg Day')).toEqual([]);
  });

  it('bring no Exercises: every Category of each, once used, starts empty', async () => {
    const tracker = createTracker(createTestDatabase());

    const builtIn = await tracker.getBuiltInSplitsToPick();
    const startsWith = [];
    for (const { id } of builtIn) {
      const used = await tracker.createSplitFromBuiltIn(id);
      for (const { category } of (await tracker.getSplit(used.id))?.entries ?? []) {
        startsWith.push(await startsWithOf(tracker, category.id));
      }
    }

    // Every Category of every Split, Legs and Push among them more than once.
    const categoryCount = builtIn.reduce((count, { categories }) => count + categories.length, 0);
    expect(startsWith).toEqual(Array(categoryCount).fill({ from: 'nothing', names: [] }));
  });

  it('leave out those the lifter has a Split of the name of, whatever its capitals', async () => {
    const tracker = createTracker(createTestDatabase());
    const every = (await tracker.getBuiltInSplitsToPick()).map(({ name }) => name);
    await tracker.createSplit('push / pull / LEGS');
    await tracker.deleteSplit((await tracker.createSplit('Arnold')).id);
    await tracker.renameSplit((await tracker.createSplit('Body Part')).id, 'Body Parts');

    const builtIn = await tracker.getBuiltInSplitsToPick();

    // A deleted Split and a renamed one don't count.
    expect(builtIn.map(({ name }) => name)).toEqual(
      every.filter(name => name !== 'Push / Pull / Legs'),
    );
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
    const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');
    const arnold = await findBuiltInSplit(tracker, 'Arnold');
    await tracker.createSplitFromBuiltIn(pushPullLegs.id);

    const previews = [
      await tracker.getBuiltInSplit(pushPullLegs.id),
      await tracker.getBuiltInSplit(arnold.id),
    ];

    // As listed: the same Splits, with the same Categories in order.
    expect(
      previews.map(preview => ({
        id: preview?.id,
        name: preview?.name,
        categories: preview?.categories.map(({ id, name }) => ({ id, name })),
      })),
    ).toEqual([pushPullLegs, arnold]);
    expect(await tracker.getBuiltInSplit('no-such-split')).toBeUndefined();
  });

  it('keep to the rules: one Category or more each, none twice, and one Split a name', async () => {
    const tracker = createTracker(createTestDatabase());

    const builtIn = await tracker.getBuiltInSplitsToPick();

    const splitNames = builtIn.map(({ name }) => name.toLowerCase());
    expect(new Set(splitNames).size).toBe(splitNames.length);
    for (const { categories } of builtIn) {
      const categoryNames = names(categories);
      expect(categoryNames.length).toBeGreaterThanOrEqual(1);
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
  '828cbacb-d251-5fc8-b00d-0deedf9bab29': 'Full Body',
  '8729c0a5-af56-5580-bc39-dab374f07787': 'Upper / Lower',
  '75cd2698-3555-5143-b466-f3dfb334e73d': 'Full Body A / B',
  '05970ad6-d3c1-5b53-b7b6-721eaee36617': 'Push / Pull',
  '6fe703fa-23d7-5b46-8939-076701374517': 'Torso / Limbs',
  '9e50e13a-bf0a-58ae-8519-ada7ce72b04b': 'Anterior / Posterior',
  '560478e4-1580-55c7-97d1-50ea63cfe7d2': 'Full Body A / B / C',
  '31449e35-a442-5cc2-8f6c-5b634cb273c3': 'Upper / Lower / Full Body',
  '5059142c-8790-5fa7-aac1-93b42f4fc026': 'PHUL',
  'e4c9d368-7ba7-5821-9e83-fddddb13ffbc': '5/3/1',
  '99f9768c-cc45-56f4-98a3-3114547edbeb': 'Push / Pull / Legs / Arms',
  '8aab087b-735c-5339-8f56-8abe0452f2ce': 'Chest & Triceps / Back & Biceps / Shoulders / Legs',
  'f5786a8d-3dda-593f-bdd6-00308c26316d': 'Full Body A / B / C / D',
  '826d7e59-2ee6-5570-bc2b-ecbc432de2c3': 'Chest / Back / Legs / Shoulders & Arms',
  'b3d315da-9292-569b-bf47-09cac4abb101': 'Chest & Shoulders / Back / Legs / Arms & Abs',
  '747a0687-be5f-5315-8526-a93735b78c9a': 'Push / Pull / Legs / Shoulders & Arms',
  '8ac30e0f-66a6-5003-b272-9cf46d9413e2': 'Full Body / Upper / Lower / Shoulders & Arms',
  '2cf2e4d7-8684-5023-aaae-6e6b318a4acc': 'Upper / Lower / Push & Quads / Pull & Hamstrings',
  '31f4a250-9c00-5c19-808b-b8c81e0fecc3': 'Upper Anterior / Lower Posterior / Upper Posterior / Quads & Abs',
  'a53f8ed1-e7c1-558d-a485-350f9f24156d': 'PHAT',
  'c0b0d4e0-8169-51a6-9107-f1bf96470975': 'Body Part + Core',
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
  '1f99baba-ef07-5c2e-8794-12714264f60f': 'Full Body',
  '282f863e-ca23-56d4-8c29-6b76025bd147': 'Full Body A',
  '54f30e86-3915-5dbf-9531-8b714ddcf5a0': 'Full Body B',
  'ccdc741a-ae63-53de-986e-b05b96843f04': 'Full Body C',
  'f3d91386-6576-5cbe-9764-4d920d744cc1': 'Full Body D',
  '2800778b-6061-5b81-821c-3a40c4bd2f3b': 'Push & Quads',
  '38fcaea7-489f-55a7-97b3-9164254271bb': 'Pull & Hamstrings',
  '56a9b311-db7e-5320-aecd-62d0b797bb43': 'Torso',
  '2e98c55f-1332-5919-a8b8-4c902462a210': 'Limbs',
  '81a9e61b-edf5-5608-b8fb-d8c915461cd4': 'Anterior',
  '279b08b1-8d2d-5e79-af42-f810423e895d': 'Posterior',
  '988b661b-3ceb-5140-bb47-dc8674d51ef7': 'Upper Power',
  'bcae1d54-a57a-54fa-923a-fa3b0e5a288b': 'Upper Hypertrophy',
  'eb6b85a2-9b30-51b1-8f2f-51354ed8c41d': 'Lower Power',
  '7202434e-2773-56f6-bd37-89dd94bb0a9a': 'Lower Hypertrophy',
  '0b752dc5-1891-507c-8730-bcf1445de47a': 'Press Day',
  '54cd93f4-d65e-5bc3-98ba-5052d67c3a9a': 'Deadlift Day',
  'cbb016aa-f221-540c-af94-78ae6626a646': 'Bench Day',
  '56564299-ec6a-5612-9e2e-5ae045946c86': 'Squat Day',
  '4e6a5c6a-dd36-5351-8b03-742f4378aa8e': 'Chest & Shoulders',
  '74277699-9425-5e3a-9da8-1129a4ac1adf': 'Arms & Abs',
  '33eebd82-28fa-53e4-8efa-9c9da09e1314': 'Upper Anterior',
  'b14e0d62-8e0c-558a-b9f2-6c029502efe1': 'Lower Posterior',
  '1332bcff-bc5f-5728-a34e-246739562647': 'Upper Posterior',
  '85b2f701-666a-57dd-ad8e-3c7a7925c169': 'Quads & Abs',
  'b4a7b430-d121-5ace-9c2a-f6bcd8ef8fc9': 'Back & Shoulders',
  'aa75e15e-b865-508f-870c-2ca6169f64b4': 'Chest & Arms',
  '6ba970bc-c490-50db-8da3-f21b7e941e98': 'Core',
};

describe('Using a built-in Split', () => {
  it('of one Category has that Category next up after every Workout in it', async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.createSplitFromBuiltIn((await findBuiltInSplit(tracker, 'Full Body')).id);

    const first = await tracker.getNextUp();
    await doCategoryWorkout(tracker, first!.id);

    expect(first?.name).toBe('Full Body');
    expect((await tracker.getNextUp())?.name).toBe('Full Body');
  });

  it("makes a Split of the lifter's own, with its name and Categories in order, and switches it on", async () => {
    const tracker = createTracker(createTestDatabase());
    const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');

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
    const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');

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
    const pushPullLegsUpperLower = await findBuiltInSplit(
      tracker,
      'Push / Pull / Legs + Upper / Lower',
    );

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
    const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');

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
    const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');

    const made = await tracker.createSplitFromBuiltIn(pushPullLegs.id);

    const split = await tracker.getSplit(made.id);
    expect(split?.entries[2].category.id).toBe(legs.id);
    expect(await startsWithOf(tracker, legs.id)).toEqual({ from: 'edit', names: ['Squat'] });
  });

  it("switches on the lifter's Split of its name instead, as they left it, keeping the other", async () => {
    const tracker = createTracker(createTestDatabase());
    const arnold = await findBuiltInSplit(tracker, 'Arnold');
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
    const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');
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
    const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');
    const theirs = await tracker.createSplitFromBuiltIn(pushPullLegs.id);

    await tracker.createSplitFromBuiltIn(pushPullLegs.id);

    expect((await tracker.getSplits()).map(({ id, isActive }) => [id, isActive])).toEqual([
      [theirs.id, true],
    ]);
  });

  it('makes a fresh Split once the lifter deleted theirs, or renamed it', async () => {
    const tracker = createTracker(createTestDatabase());
    const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');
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
