import { createTestDatabase } from '@/core/test-database';
import {
  createCategoryCalled,
  entriesOf,
  findExerciseByName,
  names,
  startWorkoutWith,
  startWorkoutWithEach,
} from '@/core/test-helpers';
import { createTracker, type NewExercise, type Tracker } from '@/core/tracker';
import { addNewExercise, choiceFor, chooseExercise, chooseFromWorkout } from '@/exercise-choice';
import { blockDrafts, newDraft } from '@/interval-block-draft';
import { scriptedPrompter } from '@/scripted-prompter';

const landminePress: NewExercise = {
  name: 'Landmine Press',
  trackingType: 'weighted',
  muscleGroup: 'shoulders',
};

// The names of a Workout's Exercises, in order.
async function exercisesIn(tracker: Tracker, workoutId: string) {
  return names((await entriesOf(tracker, workoutId)).map(entry => entry.exercise));
}

// A chooser opened to add to a finished Workout of Squat, which is deleted
// before anything is chosen: adding to it is refused.
async function addingItRefuses(tracker: Tracker) {
  const { workout, entry } = await startWorkoutWith(tracker, 'Squat');
  await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
  await tracker.finishWorkout(workout.id);
  const choice = choiceFor({ workoutId: workout.id })!;
  await tracker.deleteWorkout(workout.id);
  return { workout, choice };
}

const addingRefused = { title: "Couldn't add the exercise", message: 'No such Workout' };

describe("A Workout's chooser", () => {
  it('is for nothing when opened for neither a Workout nor an Exercise in one', () => {
    expect(choiceFor({})).toBeUndefined();
  });

  it('adds the Exercise chosen to the Workout it was opened for', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
    const { prompter, told } = scriptedPrompter();
    const choice = choiceFor({ workoutId: workout.id })!;

    const bench = await findExerciseByName(tracker, 'Bench Press');
    expect(await chooseExercise(tracker, prompter, choice, bench)).toBe('placed');

    expect(choice.title).toBe('Add exercise');
    expect(await exercisesIn(tracker, workout.id)).toEqual(['Squat', 'Bench Press']);
    expect(told).toEqual([]);
  });

  it('says why when the Workout refuses the Exercise, and leaves it as it was', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, choice } = await addingItRefuses(tracker);
    const { prompter, told } = scriptedPrompter();

    const bench = await findExerciseByName(tracker, 'Bench Press');
    expect(await chooseExercise(tracker, prompter, choice, bench)).toBe('refused');

    expect(told).toEqual([addingRefused]);
    expect(await tracker.getWorkout(workout.id)).toBeUndefined();
  });
});

describe('Adding a new Exercise', () => {
  it('from the library, makes it and nothing more', async () => {
    const tracker = createTracker(createTestDatabase());
    const { prompter, told } = scriptedPrompter();

    expect(await addNewExercise(tracker, prompter, undefined, landminePress)).toBe(
      'in the library',
    );

    expect(await findExerciseByName(tracker, 'Landmine Press')).toMatchObject({ isCustom: true });
    expect(told).toEqual([]);
  });

  it("from a Workout's chooser, puts it in the Workout too", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Squat');
    await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
    const { prompter } = scriptedPrompter();
    const choice = choiceFor({ workoutId: workout.id });

    expect(await addNewExercise(tracker, prompter, choice, landminePress)).toBe('placed');

    expect(await exercisesIn(tracker, workout.id)).toEqual(['Squat', 'Landmine Press']);
  });

  it("makes nothing when it's refused, and says why", async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout } = await startWorkoutWith(tracker, 'Squat');
    const { prompter, told } = scriptedPrompter();
    const choice = choiceFor({ workoutId: workout.id });

    expect(await addNewExercise(tracker, prompter, choice, { ...landminePress, name: ' ' })).toBe(
      'refused',
    );

    expect(told).toEqual([
      { title: "Couldn't add the exercise", message: 'An Exercise needs a name' },
    ]);
    expect(await exercisesIn(tracker, workout.id)).toEqual(['Squat']);
  });

  it('keeps it in the library when the Workout refuses it, and says why', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, choice } = await addingItRefuses(tracker);
    const { prompter, told } = scriptedPrompter();

    expect(await addNewExercise(tracker, prompter, choice, landminePress)).toBe('not placed');

    expect(told).toEqual([addingRefused]);
    expect(await tracker.getWorkout(workout.id)).toBeUndefined();
    expect(await findExerciseByName(tracker, 'Landmine Press')).toMatchObject({ isCustom: true });
  });
});

// Each Exercise's name and state, in the Workout's order.
async function statesIn(tracker: Tracker, workoutId: string) {
  return (await entriesOf(tracker, workoutId)).map(entry => [entry.exercise.name, entry.state]);
}

describe('Choosing what to do next in a Workout in progress', () => {
  it('does an Exercise of the Workout still to do now', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Squat', 'Lunge']);
    const { prompter, told } = scriptedPrompter();

    const choice = choiceFor({ nextIn: workout.id })!;

    expect(await chooseFromWorkout(tracker, prompter, choice, entries[1])).toBe('placed');

    // Brought to the place reached, Squat coming next.
    expect(await statesIn(tracker, workout.id)).toEqual([
      ['Lunge', 'current'],
      ['Squat', 'to do'],
    ]);
    expect(told).toEqual([]);
  });

  it('adds one from the library, current, at the place reached', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout } = await startWorkoutWithEach(tracker, ['Squat', 'Lunge']);
    const { prompter } = scriptedPrompter();
    const choice = choiceFor({ nextIn: workout.id })!;

    const legPress = await findExerciseByName(tracker, 'Leg Press');
    expect(await chooseExercise(tracker, prompter, choice, legPress)).toBe('placed');

    expect(choice.title).toBe('Choose exercise');
    expect(await statesIn(tracker, workout.id)).toEqual([
      ['Leg Press', 'current'],
      ['Squat', 'to do'],
      ['Lunge', 'to do'],
    ]);
  });

  it('says why when the one picked is done by then, and changes nothing', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Squat', 'Lunge']);
    await tracker.logSet(entries[0].id, { weight: 100, reps: 5 }, 'kg');
    await tracker.endExercise(entries[0].id);
    const { prompter, told } = scriptedPrompter();

    const choice = choiceFor({ nextIn: workout.id })!;

    expect(await chooseFromWorkout(tracker, prompter, choice, entries[0])).toBe('refused');

    expect(told).toEqual([
      {
        title: "Couldn't choose the exercise",
        message: 'That Exercise is done: add it again to do more',
      },
    ]);
    expect(await statesIn(tracker, workout.id)).toEqual([
      ['Squat', 'done'],
      ['Lunge', 'current'],
    ]);
  });
});

// Each Exercise's name in the Workout's order, those of a Superset together.
async function shapeOf(tracker: Tracker, workoutId: string) {
  const shape: (string | string[])[] = [];
  let last: string | null = null;
  for (const entry of await entriesOf(tracker, workoutId)) {
    const group = shape[shape.length - 1];
    if (entry.supersetId !== null && entry.supersetId === last && Array.isArray(group)) {
      group.push(entry.exercise.name);
    } else {
      shape.push(entry.supersetId === null ? entry.exercise.name : [entry.exercise.name]);
    }
    last = entry.supersetId;
  }
  return shape;
}

describe('Choosing an Exercise to superset with', () => {
  it('puts one of the Workout still to do in the Superset, bringing it beside the Exercise', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, [
      'Squat',
      'Lunge',
      'Leg Press',
    ]);
    const { prompter, told } = scriptedPrompter();
    const choice = choiceFor({ supersetWith: entries[0].id, workoutId: workout.id })!;

    expect(choice.title).toBe('Superset with');
    expect(await chooseFromWorkout(tracker, prompter, choice, entries[2])).toBe('placed');

    expect(await shapeOf(tracker, workout.id)).toEqual([['Squat', 'Leg Press'], 'Lunge']);
    expect(told).toEqual([]);
  });

  it('adds one from the library into the Superset', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Squat', 'Lunge']);
    const { prompter } = scriptedPrompter();
    const choice = choiceFor({ supersetWith: entries[0].id, workoutId: workout.id })!;

    const legCurl = await findExerciseByName(tracker, 'Leg Curl');
    expect(await chooseExercise(tracker, prompter, choice, legCurl)).toBe('placed');

    expect(await shapeOf(tracker, workout.id)).toEqual([['Squat', 'Leg Curl'], 'Lunge']);
  });

  it('puts a new Exercise made from it in the Superset', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Squat']);
    const { prompter } = scriptedPrompter();
    const choice = choiceFor({ supersetWith: entries[0].id, workoutId: workout.id })!;

    expect(await addNewExercise(tracker, prompter, choice, landminePress)).toBe('placed');

    expect(await shapeOf(tracker, workout.id)).toEqual([['Squat', 'Landmine Press']]);
  });

  it('says why when the one picked has Sets, and changes nothing', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Squat', 'Lunge']);
    await tracker.logSet(entries[0].id, { weight: 100, reps: 5 }, 'kg');
    await tracker.endExercise(entries[0].id);
    const { prompter, told } = scriptedPrompter();
    const choice = choiceFor({ supersetWith: entries[1].id, workoutId: workout.id })!;

    expect(await chooseFromWorkout(tracker, prompter, choice, entries[0])).toBe('refused');

    expect(told).toEqual([
      {
        title: "Couldn't make the superset",
        message: "An exercise with sets can't join a superset",
      },
    ]);
    expect(await shapeOf(tracker, workout.id)).toEqual(['Squat', 'Lunge']);
  });
});

describe("A Category's chooser", () => {
  // A Category the lifter set to start with Bench Press.
  async function pushWithBench() {
    const tracker = createTracker(createTestDatabase());
    const push = await createCategoryCalled(tracker, 'Push');
    const bench = await findExerciseByName(tracker, 'Bench Press');
    await tracker.addExerciseToCategory(push.id, bench.id);
    return { tracker, push, bench };
  }

  // The names of the Exercises the Category's next Workout starts with.
  async function exercisesFor(tracker: Tracker, categoryId: string) {
    return names((await tracker.getCategoryExercises(categoryId))?.startsWith.exercises ?? []);
  }

  it('adds the Exercise chosen after those the next Workout in it starts with', async () => {
    const { tracker, push } = await pushWithBench();
    const { prompter, told } = scriptedPrompter();
    const choice = choiceFor({ categoryId: push.id })!;

    const dip = await findExerciseByName(tracker, 'Dip');
    expect(await chooseExercise(tracker, prompter, choice, dip)).toBe('placed');

    expect(choice.title).toBe('Add exercise');
    expect(await exercisesFor(tracker, push.id)).toEqual(['Bench Press', 'Dip']);
    expect(told).toEqual([]);
  });

  it('swaps the Exercise chosen into the place it was opened for', async () => {
    const { tracker, push, bench } = await pushWithBench();
    const { prompter } = scriptedPrompter();
    const choice = choiceFor({ categoryId: push.id, swapExerciseId: bench.id })!;

    const dip = await findExerciseByName(tracker, 'Dip');
    expect(await chooseExercise(tracker, prompter, choice, dip)).toBe('placed');

    expect(choice.title).toBe('Swap exercise');
    expect(await exercisesFor(tracker, push.id)).toEqual(['Dip']);
  });

  it('says why when the Category refuses the Exercise, and leaves it as it was', async () => {
    const { tracker, push, bench } = await pushWithBench();
    const { prompter, told } = scriptedPrompter();

    expect(await chooseExercise(tracker, prompter, choiceFor({ categoryId: push.id })!, bench)).toBe(
      'refused',
    );

    expect(told).toEqual([
      { title: "Couldn't add the exercise", message: 'Bench Press is already in Push' },
    ]);
    expect(await exercisesFor(tracker, push.id)).toEqual(['Bench Press']);
  });

  it('puts a new Exercise made from it in the Category too', async () => {
    const { tracker, push } = await pushWithBench();
    const { prompter } = scriptedPrompter();

    const outcome = await addNewExercise(
      tracker,
      prompter,
      choiceFor({ categoryId: push.id }),
      landminePress,
    );

    expect(outcome).toBe('placed');
    expect(await exercisesFor(tracker, push.id)).toEqual(['Bench Press', 'Landmine Press']);
  });
});

describe("Choosing an Exercise for an Interval block's setup", () => {
  // S46 open on a new block for a Workout in progress, the display unit lb.
  async function settingUpABlock() {
    const tracker = createTracker(createTestDatabase());
    await tracker.setDisplayUnit('lb');
    const { workout } = await startWorkoutWith(tracker, 'Squat');
    const key = `new ${workout.id}`;
    blockDrafts.open(key, newDraft());
    return { tracker, key, choice: choiceFor({ blockDraft: key, workoutId: workout.id })! };
  }

  it('adds it after the others, its weight to be typed in the display unit', async () => {
    const { tracker, key, choice } = await settingUpABlock();
    const { prompter, told } = scriptedPrompter();

    for (const name of ['Burpee', 'Kettlebell Swing']) {
      const exercise = await findExerciseByName(tracker, name);
      expect(await chooseExercise(tracker, prompter, choice, exercise)).toBe('placed');
    }

    expect(choice.title).toBe('Add to block');
    expect(blockDrafts.get(key)?.exercises).toEqual([
      expect.objectContaining({ name: 'Burpee', trackingType: 'bodyweight', weightUnit: 'lb' }),
      expect.objectContaining({ name: 'Kettlebell Swing', trackingType: 'weighted', weight: '' }),
    ]);
    expect(told).toEqual([]);
    blockDrafts.close(key);
  });

  it('puts a new Exercise made from it in the block too', async () => {
    const { tracker, key, choice } = await settingUpABlock();
    const { prompter } = scriptedPrompter();

    expect(await addNewExercise(tracker, prompter, choice, landminePress)).toBe('placed');

    expect(blockDrafts.get(key)?.exercises.map(exercise => exercise.name)).toEqual([
      'Landmine Press',
    ]);
    blockDrafts.close(key);
  });

  it("says why once the block's setup has closed", async () => {
    const { tracker, key, choice } = await settingUpABlock();
    blockDrafts.close(key);
    const { prompter, told } = scriptedPrompter();

    const burpee = await findExerciseByName(tracker, 'Burpee');
    expect(await chooseExercise(tracker, prompter, choice, burpee)).toBe('refused');

    expect(told).toEqual([
      {
        title: "Couldn't add the exercise",
        message: 'That interval block is no longer being set up',
      },
    ]);
  });
});

describe('What the chooser is narrowed by', () => {
  it("is the Category of the Workout it's choosing for, or the Category itself", async () => {
    const tracker = createTracker(createTestDatabase());
    const pull = await tracker.createCategory('Row Day', ['back', 'biceps']);
    const { workout } = await startWorkoutWith(tracker, 'Barbell Row', { categoryId: pull.id });
    const row = await findExerciseByName(tracker, 'Barbell Row');
    const openedFor = [
      { nextIn: workout.id },
      { workoutId: workout.id },
      { categoryId: pull.id },
      { categoryId: pull.id, swapExerciseId: row.id },
      { blockDraft: `new ${workout.id}`, workoutId: workout.id },
    ];

    const narrowing = [];
    for (const params of openedFor) {
      narrowing.push(await tracker.getNarrowingCategory(choiceFor(params)!.choosingFor));
    }

    expect(narrowing).toEqual(openedFor.map(() => pull));
  });
});
