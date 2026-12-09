import { createTestDatabase } from './test-database';
import { doWorkout, findExerciseByName, startWorkoutWithEach } from './test-helpers';
import { createTracker, exerciseNoteLimit } from './tracker';

describe("An Exercise's note", () => {
  it('is none until the lifter writes one, for built-in and custom Exercises alike', async () => {
    const tracker = createTracker(createTestDatabase());
    const custom = await tracker.createExercise({
      name: 'Landmine Press',
      trackingType: 'weighted',
      muscleGroup: 'shoulders',
    });

    expect(await findExerciseByName(tracker, 'Squat')).toMatchObject({ note: null });
    expect(custom).toMatchObject({ note: null });
  });

  it('can be written on any Exercise in the library, built-in ones included', async () => {
    const tracker = createTracker(createTestDatabase());
    const squat = await findExerciseByName(tracker, 'Squat');
    const custom = await tracker.createExercise({
      name: 'Landmine Press',
      trackingType: 'weighted',
      muscleGroup: 'shoulders',
    });

    await tracker.setExerciseNote(squat.id, 'Pins on 4, brace before unracking');
    await tracker.setExerciseNote(custom.id, 'Elbow in front of the bar');

    expect(await tracker.getExercise(squat.id)).toMatchObject({
      note: 'Pins on 4, brace before unracking',
    });
    expect(await tracker.getExercise(custom.id)).toMatchObject({
      note: 'Elbow in front of the bar',
    });
    expect(await findExerciseByName(tracker, 'Bench Press')).toMatchObject({ note: null });
  });

  it('keeps its line breaks', async () => {
    const tracker = createTracker(createTestDatabase());
    const squat = await findExerciseByName(tracker, 'Squat');

    await tracker.setExerciseNote(squat.id, 'Pins on 4\nBrace, then unrack');

    expect(await tracker.getExercise(squat.id)).toMatchObject({
      note: 'Pins on 4\nBrace, then unrack',
    });
  });

  it('drops spaces at either end, and a note of only spaces is none', async () => {
    const tracker = createTracker(createTestDatabase());
    const squat = await findExerciseByName(tracker, 'Squat');

    await tracker.setExerciseNote(squat.id, '  Pins on 4 \n');
    expect(await tracker.getExercise(squat.id)).toMatchObject({ note: 'Pins on 4' });

    await tracker.setExerciseNote(squat.id, ' \n ');
    expect(await tracker.getExercise(squat.id)).toMatchObject({ note: null });
  });

  it('is removed by emptying it', async () => {
    const tracker = createTracker(createTestDatabase());
    const squat = await findExerciseByName(tracker, 'Squat');
    await tracker.setExerciseNote(squat.id, 'Pins on 4');

    await tracker.setExerciseNote(squat.id, '');

    expect(await tracker.getExercise(squat.id)).toMatchObject({ note: null });
  });

  it(`can be ${exerciseNoteLimit} characters, and no more`, async () => {
    const tracker = createTracker(createTestDatabase());
    const squat = await findExerciseByName(tracker, 'Squat');
    const longest = 'a'.repeat(exerciseNoteLimit);

    await tracker.setExerciseNote(squat.id, longest);
    await expect(tracker.setExerciseNote(squat.id, `${longest}b`)).rejects.toThrow(
      `A note can be at most ${exerciseNoteLimit} characters`,
    );
    expect(await tracker.getExercise(squat.id)).toMatchObject({ note: longest });
  });

  it("can't be written on an Exercise hidden from the library, or one that isn't there", async () => {
    const tracker = createTracker(createTestDatabase());
    const custom = await tracker.createExercise({
      name: 'Landmine Press',
      trackingType: 'weighted',
      muscleGroup: 'shoulders',
    });
    await tracker.setExerciseNote(custom.id, 'Elbow in front of the bar');
    await tracker.hideExercise(custom.id);

    await expect(tracker.setExerciseNote(custom.id, 'Kneeling')).rejects.toThrow(
      'No such Exercise in the library',
    );
    await expect(tracker.setExerciseNote('no-such-exercise', 'Kneeling')).rejects.toThrow(
      'No such Exercise in the library',
    );
    // Hidden, it keeps the note it had.
    expect(await tracker.getExercise(custom.id)).toMatchObject({
      note: 'Elbow in front of the bar',
    });
  });

  it('comes with the Exercise in a Workout in progress, changed there as soon as it changes', async () => {
    const tracker = createTracker(createTestDatabase());
    const squat = await findExerciseByName(tracker, 'Squat');
    await tracker.setExerciseNote(squat.id, 'Pins on 4');
    await startWorkoutWithEach(tracker, ['Squat', 'Bench Press']);

    const before = await tracker.getWorkoutInProgress();
    expect(before?.entries.map(entry => entry.exercise.note)).toEqual(['Pins on 4', null]);

    await tracker.setExerciseNote(squat.id, 'Pins on 5');

    const after = await tracker.getWorkoutInProgress();
    expect(after?.entries[0].exercise.note).toBe('Pins on 5');
  });

  it('is the same in every Workout, the past ones included', async () => {
    const tracker = createTracker(createTestDatabase());
    const squat = await findExerciseByName(tracker, 'Squat');
    const past = await doWorkout(tracker, 'Squat', [{ weight: 100, reps: 5 }]);

    await tracker.setExerciseNote(squat.id, 'Pins on 4');

    const [entry] = (await tracker.getWorkout(past.id))?.entries ?? [];
    expect(entry.exercise.note).toBe('Pins on 4');
  });
});
