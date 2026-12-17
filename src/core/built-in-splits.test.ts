import { sql } from 'drizzle-orm';

import { createTestDatabase } from './test-database';
import {
  createSplitAsOlderAppsDid,
  doCategoryWorkout,
  findBuiltInSplit,
  names,
  startsWithOf,
} from './test-helpers';
import { createTracker, muscleGroups, type Tracker } from './tracker';

// The active Split's name, and the built-in Splits listed as switched on.
async function activeNames(tracker: Tracker) {
  const listed = await tracker.getBuiltInSplitsToPick();
  return {
    active: (await tracker.getActiveSplit())?.name,
    on: listed.filter(split => split.isActive).map(split => split.name),
  };
}

describe('Built-in Splits', () => {
  // The five most common, fewest Categories first: see
  // docs/research/training-splits.md.
  it('are these, in order, each with its Categories in order', async () => {
    const tracker = createTracker(createTestDatabase());

    const builtIn = await tracker.getBuiltInSplitsToPick();

    expect(builtIn.map(({ name, categories }) => [name, names(categories)])).toEqual([
      ['Full Body', ['Full Body']],
      ['Upper / Lower', ['Upper', 'Lower']],
      ['Push / Pull / Legs', ['Push', 'Pull', 'Legs']],
      ['Arnold', ['Chest & Back', 'Shoulders & Arms', 'Legs']],
      ['Body Part', ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms']],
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
      // Every muscle group a lift trains: Full body is for conditioning.
      'Full Body': muscleGroups.filter(group => group !== 'full body'),
      Upper: ['chest', 'back', 'shoulders', 'biceps', 'triceps'],
      Lower: ['quads', 'hamstrings', 'glutes', 'calves', 'core'],
      Push: ['chest', 'shoulders', 'triceps'],
      Pull: ['back', 'biceps'],
      Legs: ['quads', 'hamstrings', 'glutes', 'calves', 'core'],
      'Chest & Back': ['chest', 'back'],
      'Shoulders & Arms': ['shoulders', 'biceps', 'triceps'],
      Chest: ['chest'],
      Back: ['back'],
      Shoulders: ['shoulders'],
      Arms: ['biceps', 'triceps'],
    });
  });

  it("give a typed name a built-in Category's muscle groups, whatever its capitals, and others none", async () => {
    const tracker = createTracker(createTestDatabase());

    expect(await tracker.getBuiltInMuscleGroups(' chest & BACK ')).toEqual(['chest', 'back']);
    expect(await tracker.getBuiltInMuscleGroups('Leg Day')).toEqual([]);
    // As do the Categories of the Splits no longer offered.
    expect(await tracker.getBuiltInMuscleGroups('torso')).toEqual([
      'chest',
      'back',
      'shoulders',
      'core',
    ]);
  });

  it('bring no Exercises: every Category of each, switched on, starts empty', async () => {
    const tracker = createTracker(createTestDatabase());

    const builtIn = await tracker.getBuiltInSplitsToPick();
    const startsWith = [];
    for (const { id } of builtIn) {
      await tracker.switchOnBuiltInSplit(id);
      for (const { category } of (await tracker.getActiveSplit())?.entries ?? []) {
        startsWith.push(await startsWithOf(tracker, category.id));
      }
    }

    // Every Category of every Split, Legs and Push among them more than once.
    const categoryCount = builtIn.reduce((count, { categories }) => count + categories.length, 0);
    expect(startsWith).toEqual(Array(categoryCount).fill({ from: 'nothing', names: [] }));
  });

  it('leave out those the lifter has a Split of the name of, whatever its capitals', async () => {
    const db = createTestDatabase();
    const tracker = createTracker(db);
    const every = (await tracker.getBuiltInSplitsToPick()).map(({ name }) => name);
    createSplitAsOlderAppsDid(db, 'push / pull / LEGS');
    await tracker.deleteSplit(createSplitAsOlderAppsDid(db, 'Arnold').id);
    await tracker.renameSplit(createSplitAsOlderAppsDid(db, 'Body Part').id, 'Body Parts');

    const builtIn = await tracker.getBuiltInSplitsToPick();

    // A deleted Split and a renamed one don't count.
    expect(builtIn.map(({ name }) => name)).toEqual(
      every.filter(name => name !== 'Push / Pull / Legs'),
    );
  });

  it('are none once the lifter has a Split of every one', async () => {
    const db = createTestDatabase();
    const tracker = createTracker(db);
    for (const { name } of await tracker.getBuiltInSplitsToPick()) {
      createSplitAsOlderAppsDid(db, name);
    }

    expect(await tracker.getBuiltInSplitsToPick()).toEqual([]);
  });

  it('read one by ID, as listed, whether the lifter has a Split of its name or not', async () => {
    const db = createTestDatabase();
    const tracker = createTracker(db);
    const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');
    const arnold = await findBuiltInSplit(tracker, 'Arnold');
    await tracker.switchOnBuiltInSplit(arnold.id);
    createSplitAsOlderAppsDid(db, 'Push / Pull / Legs');

    const read = [
      await tracker.getBuiltInSplit(pushPullLegs.id),
      await tracker.getBuiltInSplit(arnold.id),
    ];

    // As listed: the same Splits, with the same Categories in order, and
    // whether each is active.
    expect(
      read.map(split => ({
        id: split?.id,
        name: split?.name,
        isActive: split?.isActive,
        categories: split?.categories.map(({ id, name }) => ({ id, name })),
      })),
    ).toEqual([pushPullLegs, { ...arnold, isActive: true }]);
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

    // A published ID must never change or move to another one.
    expect(Object.fromEntries(builtIn.map(({ id, name }) => [id, name]))).toEqual(
      publishedSplitIds,
    );
    expect(publishedCategoryIds).toMatchObject(
      Object.fromEntries(
        builtIn.flatMap(({ categories }) => categories.map(({ id, name }) => [id, name])),
      ),
    );
  });

  it('no longer offer those retired, nor show them by ID', async () => {
    const tracker = createTracker(createTestDatabase());

    for (const id of Object.keys(retiredSplitIds)) {
      expect(await tracker.getBuiltInSplit(id)).toBeUndefined();
    }
  });
});

// Backup files and other installs refer to these IDs, and the lifter's
// Categories refer to the built-in Categories'.
const publishedSplitIds = {
  '828cbacb-d251-5fc8-b00d-0deedf9bab29': 'Full Body',
  '8729c0a5-af56-5580-bc39-dab374f07787': 'Upper / Lower',
  '51db9097-befc-4a40-915b-26bb0844f995': 'Push / Pull / Legs',
  'a662328e-825e-4631-9d98-a86b519f7376': 'Arnold',
  'd050d1a2-e825-44f3-8656-371c0e6ec2aa': 'Body Part',
};

// Offered from 0035 until 0038 cut the list to five: their rows stay, deleted,
// so these IDs are never used again. Their Categories stay, for the muscle
// groups a Category named like one starts with.
const retiredSplitIds = {
  'c0bd739d-d770-4792-8c79-308ca52da2c3': 'Push / Pull / Legs + Upper / Lower',
  'f93c53f1-a6dc-4e1f-8abd-9468a64aced3': 'Chest & Triceps / Back & Biceps / Legs & Shoulders',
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

describe('Switching a built-in Split on', () => {
  it('makes it the active Split as it is, its Categories the lifter\'s of those names, in order', async () => {
    const tracker = createTracker(createTestDatabase());
    const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');

    await tracker.switchOnBuiltInSplit(pushPullLegs.id);

    const active = await tracker.getActiveSplit();
    expect(active).toMatchObject({ id: pushPullLegs.id, name: 'Push / Pull / Legs', builtIn: true });
    const push = await tracker.getCategoryCalled('Push');
    expect(active?.entries.map(({ category }) => category)).toEqual([
      push,
      await tracker.getCategoryCalled('Pull'),
      await tracker.getCategoryCalled('Legs'),
    ]);
    // Never copied.
    expect(await tracker.getSplits()).toEqual([]);
    expect((await tracker.getNextUp())?.id).toBe(push?.id);
  });

  it('runs it as one of the lifter\'s own: next up moves on after a Workout in its next Category', async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.switchOnBuiltInSplit((await findBuiltInSplit(tracker, 'Upper / Lower')).id);

    const first = await tracker.getNextUp();
    await doCategoryWorkout(tracker, first!.id);

    expect(first?.name).toBe('Upper');
    expect((await tracker.getNextUp())?.name).toBe('Lower');
  });

  it('of one Category has that Category next up after every Workout in it', async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.switchOnBuiltInSplit((await findBuiltInSplit(tracker, 'Full Body')).id);

    const first = await tracker.getNextUp();
    await doCategoryWorkout(tracker, first!.id);

    expect(first?.name).toBe('Full Body');
    expect((await tracker.getNextUp())?.name).toBe('Full Body');
  });

  it("runs the lifter's Category of each name, with their capitals, muscle groups and Workouts", async () => {
    const db = createTestDatabase();
    const tracker = createTracker(db);
    // As a lifter had it before every phone was given the built-in ones.
    const push = (await tracker.getCategoryCalled('Push'))!;
    db.run(sql`UPDATE categories SET name = 'push' WHERE id = ${push.id}`);
    await tracker.setCategoryMuscleGroups(push.id, ['chest']);
    await doCategoryWorkout(tracker, push.id);
    const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');

    await tracker.switchOnBuiltInSplit(pushPullLegs.id);

    const active = await tracker.getActiveSplit();
    expect(active?.entries[0].category).toEqual({
      id: push.id,
      name: 'push',
      muscleGroups: ['chest'],
    });
    expect((await tracker.getBuiltInSplit(pushPullLegs.id))?.categories[0]).toMatchObject({
      name: 'push',
      muscleGroups: ['chest'],
      theirs: push.id,
    });
    // Push is done, so next up is the one after it.
    expect((await tracker.getNextUp())?.name).toBe('Pull');
  });

  it("switches off the Split that was active, the lifter's or built-in, which is kept", async () => {
    const tracker = createTracker(createTestDatabase());
    const mine = await tracker.createSplit('Mine');
    const upperLower = await findBuiltInSplit(tracker, 'Upper / Lower');
    const arnold = await findBuiltInSplit(tracker, 'Arnold');

    await tracker.switchOnBuiltInSplit(upperLower.id);
    expect(await activeNames(tracker)).toEqual({ active: 'Upper / Lower', on: ['Upper / Lower'] });
    expect(await tracker.getSplit(mine.id)).toMatchObject({ isActive: false });

    await tracker.switchOnBuiltInSplit(arnold.id);
    expect(await activeNames(tracker)).toEqual({ active: 'Arnold', on: ['Arnold'] });
  });

  it("is switched off by switching on one of the lifter's own, by either command", async () => {
    const tracker = createTracker(createTestDatabase());
    const mine = await tracker.createSplit('Mine');
    const other = await tracker.createSplit('Other');
    const arnold = await findBuiltInSplit(tracker, 'Arnold');

    await tracker.switchOnBuiltInSplit(arnold.id);
    await tracker.setActiveSplit(mine.id);
    expect(await activeNames(tracker)).toEqual({ active: 'Mine', on: [] });

    await tracker.switchOnBuiltInSplit(arnold.id);
    await tracker.saveSplit(other.id, { name: 'Other', isActive: true, categories: [] });
    expect(await activeNames(tracker)).toEqual({ active: 'Other', on: [] });
  });

  it('is switched off by itself, leaving none active, and by nothing else', async () => {
    const tracker = createTracker(createTestDatabase());
    const mine = await tracker.createSplit('Mine');
    const arnold = await findBuiltInSplit(tracker, 'Arnold');
    const fullBody = await findBuiltInSplit(tracker, 'Full Body');

    // Switching off one that isn't active changes nothing.
    await tracker.switchOffBuiltInSplit(arnold.id);
    expect(await activeNames(tracker)).toEqual({ active: 'Mine', on: [] });

    await tracker.switchOnBuiltInSplit(arnold.id);
    await tracker.switchOffBuiltInSplit(fullBody.id);
    expect(await activeNames(tracker)).toEqual({ active: 'Arnold', on: ['Arnold'] });

    await tracker.switchOffBuiltInSplit(arnold.id);
    expect(await activeNames(tracker)).toEqual({ active: undefined, on: [] });
    expect(await tracker.getNextUp()).toBeNull();
    expect(await tracker.getSplit(mine.id)).toMatchObject({ isActive: false });
  });

  it('is switched off with every other by setting none active', async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.switchOnBuiltInSplit((await findBuiltInSplit(tracker, 'Arnold')).id);

    await tracker.setActiveSplit(null);

    expect(await tracker.getActiveSplit()).toBeNull();
  });

  it('keeps a Split the lifter makes from being the active one, as one of theirs does', async () => {
    const tracker = createTracker(createTestDatabase());
    await tracker.switchOnBuiltInSplit((await findBuiltInSplit(tracker, 'Arnold')).id);

    const mine = await tracker.createSplit('Mine');

    expect(await tracker.getSplit(mine.id)).toMatchObject({ isActive: false });
    expect((await tracker.getActiveSplit())?.name).toBe('Arnold');
  });

  it("switches on the lifter's Split of its name instead, as they left it", async () => {
    const db = createTestDatabase();
    const tracker = createTracker(db);
    // Read before it's hidden by the lifter's, as a link to it still could be.
    const pushPullLegs = await findBuiltInSplit(tracker, 'Push / Pull / Legs');
    const theirs = createSplitAsOlderAppsDid(db, 'push / pull / LEGS');
    await tracker.addCategoryToSplit(theirs.id, { name: 'Core', muscleGroups: ['core'] });

    await tracker.switchOnBuiltInSplit(pushPullLegs.id);

    expect(await tracker.getActiveSplit()).toMatchObject({
      id: theirs.id,
      name: 'push / pull / LEGS',
      builtIn: false,
      entries: [{ category: { name: 'Core' } }],
    });
    expect(await tracker.getBuiltInSplit(pushPullLegs.id)).toMatchObject({ isActive: true });

    await tracker.switchOffBuiltInSplit(pushPullLegs.id);
    expect(await tracker.getActiveSplit()).toBeNull();
  });

  it("is refused for a built-in Split that doesn't exist, or is no longer offered, changing nothing", async () => {
    const tracker = createTracker(createTestDatabase());
    const arnold = await findBuiltInSplit(tracker, 'Arnold');
    await tracker.switchOnBuiltInSplit(arnold.id);

    for (const id of ['no-such-split', Object.keys(retiredSplitIds)[0]]) {
      await expect(tracker.switchOnBuiltInSplit(id)).rejects.toThrow('No such built-in Split');
      await expect(tracker.switchOffBuiltInSplit(id)).rejects.toThrow('No such built-in Split');
    }

    expect((await tracker.getActiveSplit())?.id).toBe(arnold.id);
  });
});

describe('Built-in Splits by name', () => {
  it('stop a new Split or a renamed one taking their names, whatever its capitals', async () => {
    const tracker = createTracker(createTestDatabase());
    const mine = await tracker.createSplit('Mine');

    await expect(tracker.createSplit(' arnold ')).rejects.toThrow(
      "There's already a Split called Arnold",
    );
    await expect(tracker.renameSplit(mine.id, 'FULL BODY')).rejects.toThrow(
      "There's already a Split called Full Body",
    );
    await expect(
      tracker.saveSplit(mine.id, { name: 'Upper / Lower', isActive: true, categories: [] }),
    ).rejects.toThrow("There's already a Split called Upper / Lower");
    // The names of those no longer offered are free.
    await tracker.createSplit('Push / Pull');
    expect(names(await tracker.getSplits())).toEqual(['Mine', 'Push / Pull']);
  });

  it("are left to a lifter's Split that took one before, which keeps it", async () => {
    const db = createTestDatabase();
    const tracker = createTracker(db);
    const theirs = createSplitAsOlderAppsDid(db, 'Arnold');

    await tracker.saveSplit(theirs.id, { name: 'ARNOLD', isActive: false, categories: [] });
    expect((await tracker.getSplit(theirs.id))?.name).toBe('ARNOLD');
    await tracker.renameSplit(theirs.id, 'Arnold');

    expect((await tracker.getSplit(theirs.id))?.name).toBe('Arnold');
    await expect(tracker.createSplit('arnold')).rejects.toThrow(
      "There's already a Split called Arnold",
    );
  });
});
