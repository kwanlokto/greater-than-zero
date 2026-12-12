import {
  problemWithBlock,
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
// typed in.
export type NumberField = { key: NumberKey; label: string; unit: 's' | 'min' | '' };

const fields: Record<IntervalFormat, NumberField[]> = {
  hiit: [
    { key: 'work', label: 'Work', unit: 's' },
    { key: 'rest', label: 'Rest', unit: 's' },
    { key: 'rounds', label: 'Rounds', unit: '' },
    { key: 'restBetween', label: 'Rest between rounds', unit: 's' },
  ],
  tabata: [
    { key: 'work', label: 'Work', unit: 's' },
    { key: 'rest', label: 'Rest', unit: 's' },
    { key: 'intervals', label: 'Intervals', unit: '' },
    { key: 'tabatas', label: 'Tabatas', unit: '' },
    { key: 'restBetween', label: 'Rest between Tabatas', unit: 's' },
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

// What the draft comes to (see Reading): the block to add once every box it
// needs is filled, a weighted Exercise's weight and EMOM's and AMRAP's
// targets among them, or the problem the core would refuse it for.
export function readDraft(draft: IntervalBlockDraft): Reading<BlockSetup> {
  const { format } = draft;
  const typed = draft.numbers[format];
  const numbers = fieldsOf(format).map(field => numberIn(typed[field.key]));
  const targeted = takesTargets(format);
  const blank =
    numbers.includes(null) ||
    draft.exercises.some(
      each =>
        (each.trackingType === 'weighted' && numberIn(each.weight) === null) ||
        (targeted && numberIn(each.targetReps) === null),
    );
  if (blank) return {};
  const value = (key: NumberKey) => numberIn(typed[key]) ?? Number.NaN;
  const settings = settingsFrom(format, value);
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
