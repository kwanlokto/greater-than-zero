import {
  problemWithBlock,
  problemWithSettings,
  takesTargets,
  type BlockExercise,
  type BlockSettings,
  type BlockSetup,
  type Exercise,
  type IntervalFormat,
  type WeightUnit,
} from '@/core/tracker';
import { createDraftStore } from '@/draft-store';
import { typedBoxOf, typedNumberIn, type Reading } from '@/form-values';

// An Interval block as the lifter sets it up on New interval block (S46),
// added or changed only by Add block or Save. Choose exercise (S10) adds its
// Exercises, so it's kept here, by a key, while S46 is open.

// The numbers a format's boxes hold.
export type NumberKey =
  | 'work'
  | 'rest'
  | 'rounds'
  | 'intervals'
  | 'tabatas'
  | 'restBetween'
  | 'length'
  | 'every';

// A box for one of a format's numbers: what it's labelled, and the unit it's
// typed in. A label short enough for half a line, which leans on the boxes
// beside it, has a name in full for where it's said on its own.
export type NumberField = {
  key: NumberKey;
  label: string;
  name?: string;
  unit: 's' | 'min' | '';
};

// What a box is called on its own, as in "Fill in Rest between rounds".
export function fieldName(field: NumberField): string {
  return field.name ?? field.label;
}

const fields: Record<IntervalFormat, NumberField[]> = {
  hiit: [
    { key: 'work', label: 'Work', unit: 's' },
    { key: 'rest', label: 'Rest', unit: 's' },
    { key: 'rounds', label: 'Rounds', unit: '' },
    { key: 'restBetween', label: 'Between rounds', name: 'Rest between rounds', unit: 's' },
  ],
  tabata: [
    { key: 'work', label: 'Work', unit: 's' },
    { key: 'rest', label: 'Rest', unit: 's' },
    { key: 'intervals', label: 'Intervals', unit: '' },
    { key: 'tabatas', label: 'Tabatas', unit: '' },
    { key: 'restBetween', label: 'Between Tabatas', name: 'Rest between Tabatas', unit: 's' },
  ],
  emom: [
    { key: 'length', label: 'Length', unit: 'min' },
    { key: 'every', label: 'Every', unit: 's' },
  ],
  amrap: [{ key: 'length', label: 'Length', unit: 'min' }],
};

// The boxes for a format's numbers, in order.
export function fieldsOf(format: IntervalFormat): NumberField[] {
  return fields[format];
}

type Numbers = Partial<Record<NumberKey, string>>;

// Each format's starting numbers, as box text: a common one of each, a tap
// away.
const startingNumbers: Record<IntervalFormat, Numbers> = {
  hiit: { work: '40', rest: '20', rounds: '3', restBetween: '60' },
  tabata: { work: '20', rest: '10', intervals: '8', tabatas: '1', restBetween: '60' },
  emom: { length: '10', every: '60' },
  amrap: { length: '10' },
};

// An Exercise of the draft: which, its weight box in `weightUnit`, and its
// target reps box, for EMOM and AMRAP.
export type DraftExercise = Pick<Exercise, 'id' | 'name' | 'trackingType'> & {
  weight: string;
  weightUnit: WeightUnit;
  targetReps: string;
};

// The format picked, the boxes of every format, so picking another and back
// keeps what was typed, and the Exercises in order.
export type IntervalBlockDraft = {
  format: IntervalFormat;
  numbers: Record<IntervalFormat, Numbers>;
  exercises: DraftExercise[];
};

export function newDraft(): IntervalBlockDraft {
  return { format: 'hiit', numbers: { ...startingNumbers }, exercises: [] };
}


// The boxes of a block's own format, from its numbers.
function numbersOf(settings: BlockSettings): Numbers {
  switch (settings.format) {
    case 'hiit':
      return {
        work: typedBoxOf(settings.workSeconds),
        rest: typedBoxOf(settings.restSeconds),
        rounds: typedBoxOf(settings.rounds),
        restBetween: typedBoxOf(settings.restBetweenSeconds),
      };
    case 'tabata':
      return {
        work: typedBoxOf(settings.workSeconds),
        rest: typedBoxOf(settings.restSeconds),
        intervals: typedBoxOf(settings.intervals),
        tabatas: typedBoxOf(settings.tabatas),
        restBetween: typedBoxOf(settings.restBetweenSeconds),
      };
    case 'emom':
      return {
        length: typedBoxOf(settings.lengthSeconds / 60),
        every: typedBoxOf(settings.periodSeconds),
      };
    case 'amrap':
      return { length: typedBoxOf(settings.lengthSeconds / 60) };
  }
}

// A block as it's set up, to change it on S46. `exercises` are its
// Exercises from the library, in its order.
export function draftOf(
  setup: BlockSetup,
  exercises: Pick<Exercise, 'id' | 'name' | 'trackingType'>[],
): IntervalBlockDraft {
  const { format } = setup.settings;
  return {
    format,
    numbers: { ...startingNumbers, [format]: numbersOf(setup.settings) },
    exercises: setup.exercises.map((each, index) => ({
      ...exercises[index],
      weight: typedBoxOf(each.weight),
      weightUnit: each.weightUnit,
      targetReps: typedBoxOf(each.targetReps),
    })),
  };
}

export function withFormat(draft: IntervalBlockDraft, format: IntervalFormat): IntervalBlockDraft {
  return { ...draft, format };
}

// The draft with a box of its format's numbers typed in.
export function withNumber(
  draft: IntervalBlockDraft,
  key: NumberKey,
  typed: string,
): IntervalBlockDraft {
  const numbers = {
    ...draft.numbers,
    [draft.format]: { ...draft.numbers[draft.format], [key]: typed },
  };
  return { ...draft, numbers };
}

// The draft with the Exercise added after the others, its weight to be typed
// in `displayUnit`.
export function withExerciseAdded(
  draft: IntervalBlockDraft,
  exercise: Pick<Exercise, 'id' | 'name' | 'trackingType'>,
  displayUnit: WeightUnit,
): IntervalBlockDraft {
  const { id, name, trackingType } = exercise;
  const added = { id, name, trackingType, weight: '', weightUnit: displayUnit, targetReps: '' };
  return { ...draft, exercises: [...draft.exercises, added] };
}

export function withExerciseRemoved(draft: IntervalBlockDraft, index: number): IntervalBlockDraft {
  return { ...draft, exercises: draft.exercises.filter((_, at) => at !== index) };
}

// The draft with the Exercise at `from` put at `to`, those between shifted
// along by one.
export function withExerciseMoved(
  draft: IntervalBlockDraft,
  from: number,
  to: number,
): IntervalBlockDraft {
  const exercises = draft.exercises.filter((_, at) => at !== from);
  exercises.splice(to, 0, draft.exercises[from]);
  return { ...draft, exercises };
}

// The draft with an Exercise's weight or target reps box typed in.
export function withExerciseBox(
  draft: IntervalBlockDraft,
  index: number,
  box: 'weight' | 'targetReps',
  typed: string,
): IntervalBlockDraft {
  const exercises = draft.exercises.map((each, at) =>
    at === index ? { ...each, [box]: typed } : each,
  );
  return { ...draft, exercises };
}

// A box's number (see typedNumberIn); a box the format has none of is blank.
function numberIn(typed: string | undefined): number | null {
  return typedNumberIn(typed ?? '');
}

// The first of the format's number boxes left blank.
function blankBox(draft: IntervalBlockDraft): NumberField | undefined {
  const typed = draft.numbers[draft.format];
  return fieldsOf(draft.format).find(field => numberIn(typed[field.key]) === null);
}

// What's still to fill in before the draft can be added, the first from the
// top: a box of its format's numbers, an Exercise, a weighted Exercise's
// weight, or EMOM's and AMRAP's targets. Nothing once it's all filled in.
// Said under Add block in place of a problem, as nothing is wrong yet.
export function stillToFill(draft: IntervalBlockDraft): string | undefined {
  const { format, exercises } = draft;
  const blank = blankBox(draft);
  if (blank) return `Fill in ${fieldName(blank)}`;
  if (exercises.length === 0) return 'Add at least one exercise';
  if (exercises.some(each => each.trackingType === 'weighted' && numberIn(each.weight) === null)) {
    return "Fill in each weighted exercise's weight";
  }
  if (takesTargets(format) && exercises.some(each => numberIn(each.targetReps) === null)) {
    return "Fill in each exercise's target reps";
  }
  return undefined;
}

// What the draft comes to (see Reading), top down: nothing while a box of
// its numbers is blank, then what's wrong with them, whether or not its
// Exercises are filled in; nothing while they're still to fill in; then the
// block to add, or the problem the core would refuse it for.
export function readDraft(draft: IntervalBlockDraft): Reading<BlockSetup> {
  const { format } = draft;
  const typed = draft.numbers[format];
  if (blankBox(draft)) return {};
  const value = (key: NumberKey) => numberIn(typed[key]) ?? Number.NaN;
  const settings = settingsFrom(format, value);
  const wrong = problemWithSettings(settings);
  if (wrong) return { problem: wrong };
  if (stillToFill(draft) !== undefined) return {};
  const targeted = takesTargets(format);
  const exercises: BlockExercise[] = draft.exercises.map(each => ({
    exerciseId: each.id,
    weight: numberIn(each.weight),
    weightUnit: each.weightUnit,
    targetReps: targeted ? numberIn(each.targetReps) : null,
  }));
  const setup = { settings, exercises };
  const problem = problemWithBlock(
    setup,
    draft.exercises.map(each => each.trackingType),
  );
  return problem === undefined ? { values: setup } : { problem };
}

// A format's numbers from its boxes, lengths typed in minutes.
function settingsFrom(format: IntervalFormat, value: (key: NumberKey) => number): BlockSettings {
  switch (format) {
    case 'hiit':
      return {
        format,
        workSeconds: value('work'),
        restSeconds: value('rest'),
        rounds: value('rounds'),
        restBetweenSeconds: value('restBetween'),
      };
    case 'tabata':
      return {
        format,
        workSeconds: value('work'),
        restSeconds: value('rest'),
        intervals: value('intervals'),
        tabatas: value('tabatas'),
        restBetweenSeconds: value('restBetween'),
      };
    case 'emom':
      return { format, lengthSeconds: value('length') * 60, periodSeconds: value('every') };
    case 'amrap':
      return { format, lengthSeconds: value('length') * 60 };
  }
}

// The drafts open now, by key: `new <Workout ID>` for a block being added,
// `block <block ID>` for one being changed.
export const blockDrafts = createDraftStore<IntervalBlockDraft>(
  'That interval block is no longer being set up',
);

// The key S46 keeps its draft by.
export function blockDraftKey(opened: { workoutId?: string; blockId?: string }): string {
  return opened.blockId !== undefined ? `block ${opened.blockId}` : `new ${opened.workoutId}`;
}
