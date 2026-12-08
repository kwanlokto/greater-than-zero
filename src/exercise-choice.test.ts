import { createTestDatabase } from '@/core/test-database';
import {
  createCategoryCalled,
  entriesOf,
  findExerciseByName,
  names,
  startWorkoutWith,
  startWorkoutWithEach,
} from '@/core/test-helpers';
import { createTracker, type ExerciseState, type NewExercise, type Tracker } from '@/core/tracker';
import {
  addNewExercise,
  choiceFor,
  chooseExercise,
  chooseFromWorkout,
  chooserGroups,
  categoryChoices,
} from '@/exercise-choice';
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

// A Workout with Squat in it, a Set already logged, and its chooser opened to
// swap Squat out: a swap the core refuses.
async function swapItRefuses(tracker: Tracker) {
  const { workout, entry } = await startWorkoutWith(tracker, 'Squat');
  await tracker.logSet(entry.id, { weight: 100, reps: 5 }, 'kg');
  return { workout, choice: choiceFor({ swapEntryId: entry.id })! };
}

const swapRefused = {
  title: "Couldn't swap the exercise",
  message: "An Exercise with logged Sets can't be swapped",
};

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

  it('swaps the Exercise chosen into the place it was opened for', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entry } = await startWorkoutWith(tracker, 'Squat');
    const { prompter } = scriptedPrompter();
    const choice = choiceFor({ swapEntryId: entry.id })!;

    const bench = await findExerciseByName(tracker, 'Bench Press');
    expect(await chooseExercise(tracker, prompter, choice, bench)).toBe('placed');

    expect(choice.title).toBe('Swap exercise');
    expect(await exercisesIn(tracker, workout.id)).toEqual(['Bench Press']);
  });

  it('says why when the Workout refuses the Exercise, and leaves it as it was', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, choice } = await swapItRefuses(tracker);
    const { prompter, told } = scriptedPrompter();

    const bench = await findExerciseByName(tracker, 'Bench Press');
    expect(await chooseExercise(tracker, prompter, choice, bench)).toBe('refused');

    expect(told).toEqual([swapRefused]);
    expect(await exercisesIn(tracker, workout.id)).toEqual(['Squat']);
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
    const { workout, choice } = await swapItRefuses(tracker);
    const { prompter, told } = scriptedPrompter();

    expect(await addNewExercise(tracker, prompter, choice, landminePress)).toBe('not placed');

    expect(told).toEqual([swapRefused]);
    expect(await exercisesIn(tracker, workout.id)).toEqual(['Squat']);
    expect(await findExerciseByName(tracker, 'Landmine Press')).toMatchObject({ isCustom: true });
  });
});

// Each Exercise's name and state, in the Workout's order.
async function statesIn(tracker: Tracker, workoutId: string) {
  return (await entriesOf(tracker, workoutId)).map(entry => [entry.exercise.name, entry.state]);
}

describe('Choosing what to do next in a Workout in progress', () => {
  it("lists the Workout's own Exercises to do, then skipped, above the rest of the library", () => {
    const exercise = (id: string) => ({ id, name: id });
    const entry = (id: string, state: ExerciseState) => ({ id: `${id}-entry`, exercise: exercise(id), state });
    const inWorkout = [
      entry('bench', 'done'),
      entry('dip', 'current'),
      entry('fly', 'to do'),
      entry('row', 'skipped'),
      entry('curl', 'to do'),
    ];
    // What the library search found, every Exercise but the press.
    const found = ['bench', 'curl', 'dip', 'fly', 'row', 'squat'].map(exercise);

    const { toDo, skipped, library } = chooserGroups(inWorkout, found);

    expect(toDo.map(each => each.id)).toEqual(['fly-entry', 'curl-entry']);
    expect(skipped.map(each => each.id)).toEqual(['row-entry']);
    // A done one stays, to do again as another; the current one is being done.
    expect(library.map(each => each.id)).toEqual(['bench', 'squat']);
  });

  it('lists only what the search found', () => {
    const fly = { id: 'fly-entry', exercise: { id: 'fly' }, state: 'to do' as const };

    expect(chooserGroups([fly], [{ id: 'squat' }])).toEqual({
      toDo: [],
      skipped: [],
      library: [{ id: 'squat' }],
    });
  });

  it("lists the Workout's own whatever its Category narrows the library to", () => {
    const fly = { id: 'fly-entry', exercise: { id: 'fly' }, state: 'to do' as const };
    const facePull = { id: 'pull-entry', exercise: { id: 'face-pull' }, state: 'skipped' as const };
    // Pull narrows the library to Back and Biceps; the search alone finds all three.
    const narrowed = [{ id: 'row' }];
    const searched = [{ id: 'face-pull' }, { id: 'fly' }, { id: 'row' }];

    expect(chooserGroups([fly, facePull], narrowed, searched)).toEqual({
      toDo: [fly],
      skipped: [facePull],
      library: [{ id: 'row' }],
    });
  });

  it('does an Exercise of the Workout still to do now', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Squat', 'Lunge']);
    const { prompter, told } = scriptedPrompter();

    expect(await chooseFromWorkout(tracker, prompter, entries[1])).toBe('placed');

    expect(await statesIn(tracker, workout.id)).toEqual([
      ['Squat', 'to do'],
      ['Lunge', 'current'],
    ]);
    expect(told).toEqual([]);
  });

  it('brings back one skipped', async () => {
    const tracker = createTracker(createTestDatabase());
    const { workout, entries } = await startWorkoutWithEach(tracker, ['Squat', 'Lunge']);
    await tracker.endExercise(entries[0].id);
    const { prompter } = scriptedPrompter();

    expect(await chooseFromWorkout(tracker, prompter, entries[0])).toBe('placed');

    expect(await statesIn(tracker, workout.id)).toEqual([
      ['Squat', 'current'],
      ['Lunge', 'to do'],
    ]);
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

    expect(await chooseFromWorkout(tracker, prompter, entries[0])).toBe('refused');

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

  it('lists only what the search found that the Category starts without', () => {
    const found = [{ id: 'bench' }, { id: 'dip' }, { id: 'squat' }];

    expect(categoryChoices(found, [{ id: 'squat' }, { id: 'bench' }])).toEqual({
      library: [{ id: 'dip' }],
      alreadyThere: [],
    });
  });

  it('names those the Category starts with, when the search found only those', () => {
    const inCategory = [{ id: 'squat' }, { id: 'bench' }, { id: 'dip' }];

    expect(categoryChoices([{ id: 'bench' }, { id: 'squat' }], inCategory)).toEqual({
      library: [],
      alreadyThere: [{ id: 'bench' }, { id: 'squat' }],
    });
    // A search that found nothing at all is a miss, as anywhere else.
    expect(categoryChoices([], inCategory)).toEqual({ library: [], alreadyThere: [] });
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

describe('What the chooser is narrowed by', () => {
  it("is the Category of the Workout it's choosing for, of the Exercise it swaps, or the Category itself", async () => {
    const tracker = createTracker(createTestDatabase());
    const pull = await tracker.createCategory('Pull', ['back', 'biceps']);
    const { workout, entry } = await startWorkoutWith(tracker, 'Barbell Row', {
      categoryId: pull.id,
    });
    const row = await findExerciseByName(tracker, 'Barbell Row');
    const openedFor = [
      { nextIn: workout.id },
      { workoutId: workout.id },
      { swapEntryId: entry.id },
      { categoryId: pull.id },
      { categoryId: pull.id, swapExerciseId: row.id },
    ];

    const narrowing = [];
    for (const params of openedFor) {
      narrowing.push(await tracker.getNarrowingCategory(choiceFor(params)!.choosingFor));
    }

    expect(narrowing).toEqual(openedFor.map(() => pull));
  });
});
