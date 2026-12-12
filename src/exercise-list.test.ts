import type { ExerciseState } from '@/core/tracker';
import { exerciseList, type ListFor } from '@/exercise-list';

const exercise = (id: string) => ({ id, name: id });
const entry = (id: string, state: ExerciseState, intervalBlockId: string | null = null) => ({
  id: `${id}-entry`,
  exercise: exercise(id),
  state,
  intervalBlockId,
});
const ids = (listed: { id: string }[]) => listed.map(({ id }) => id);

// The list for what the search found under the chip picked, typed or not.
// Given what it finds `searched` everywhere, a Category's chip narrows it.
function listOf(
  listFor: ListFor<{ id: string; name: string }>,
  found: string[],
  { searched, typed = true }: { searched?: string[]; typed?: boolean } = {},
) {
  return exerciseList({
    found: found.map(exercise),
    searched: (searched ?? found).map(exercise),
    typed,
    narrowedByCategory: searched !== undefined,
    listFor,
  });
}

describe('Choosing what to do next in a Workout in progress', () => {
  const inWorkout = {
    kind: 'next' as const,
    entries: [
      entry('bench', 'done'),
      entry('dip', 'current'),
      entry('fly', 'to do'),
      entry('curl', 'to do'),
    ],
  };

  it("lists the Workout's own Exercises to do above the rest of the library", () => {
    const found = ['bench', 'curl', 'dip', 'fly', 'row', 'squat'];
    const list = listOf(inWorkout, found, { typed: false });

    expect(ids(list.toDo)).toEqual(['fly-entry', 'curl-entry']);
    // A done one stays, to do again as another; the current one is being done.
    expect(ids(list.library)).toEqual(['bench', 'row', 'squat']);
    expect(list.libraryTitled).toBe(true);
    // Not said with nothing typed: it would always be at the top.
    expect(list.doingNow).toBeNull();
  });

  it('lists only what the search found', () => {
    const list = listOf(inWorkout, ['squat']);

    expect(list).toMatchObject({ toDo: [], doingNow: null, libraryTitled: false });
    expect(ids(list.library)).toEqual(['squat']);
  });

  it("lists the Workout's own whatever its Category narrows the library to", () => {
    // Pull narrows the library to Back and Biceps; the search alone finds all three.
    const own = {
      kind: 'next' as const,
      entries: [entry('fly', 'to do'), entry('face-pull', 'to do')],
    };
    const list = listOf(own, ['row'], { searched: ['face-pull', 'fly', 'row'] });

    expect(ids(list.toDo)).toEqual(['fly-entry', 'face-pull-entry']);
    expect(ids(list.library)).toEqual(['row']);
    expect(list.otherGroups).toEqual([]);
  });

  it('says the Exercise being done is what the search found, offering no new one of its name', () => {
    // Searching "dip" on Push while doing Dip: it's all the search finds.
    const doingDip = { kind: 'next' as const, entries: [entry('dip', 'current')] };
    const list = listOf(doingDip, ['dip'], { searched: ['dip'] });

    expect(list.doingNow).toEqual(exercise('dip'));
    expect(list.library).toEqual([]);
    expect(list.otherGroups).toEqual([]);
    expect(list.nothingFound).toBe(false);
  });

  it("names what only the groups the chip leaves out have, with the Workout's own listed too", () => {
    // Searching "row" on Pull: Barbell Row trains Back, Dumbbell Row and
    // Seated Cable Row are in other groups, and Upright Row is still to do.
    const own = { kind: 'next' as const, entries: [entry('upright-row', 'to do')] };
    const list = listOf(own, ['barbell-row'], {
      searched: ['barbell-row', 'dumbbell-row', 'seated-cable-row', 'upright-row'],
    });

    expect(ids(list.toDo)).toEqual(['upright-row-entry']);
    expect(ids(list.library)).toEqual(['barbell-row']);
    expect(ids(list.otherGroups)).toEqual(['dumbbell-row', 'seated-cable-row']);
  });
});

describe('Choosing an Exercise to superset with', () => {
  it("leaves out the Superset's own, listing the rest of the Workout's to do above the library", () => {
    // Bench and Row in a Superset, Row done a Set of, with Fly to do after them.
    const forSuperset = {
      kind: 'next' as const,
      entries: [entry('bench', 'current'), entry('row', 'done'), entry('fly', 'to do')],
      inSuperset: ['bench-entry', 'row-entry'],
    };
    const list = listOf(forSuperset, ['bench', 'fly', 'row', 'squat'], { typed: false });

    expect(ids(list.toDo)).toEqual(['fly-entry']);
    expect(ids(list.library)).toEqual(['squat']);
  });
});

describe('What a search leaves out', () => {
  const library = { kind: 'library' as const };

  it('is named only when something is typed and a Category chip narrows the list', () => {
    expect(ids(listOf(library, ['row'], { searched: ['row', 'curl'] }).otherGroups)).toEqual([
      'curl',
    ]);
    const untyped = listOf(library, ['row'], { searched: ['row', 'curl'], typed: false });
    expect(untyped.otherGroups).toEqual([]);
    // No Category: the chips narrow everything, as they always have.
    expect(listOf(library, ['row']).otherGroups).toEqual([]);
  });

  it('is all there is when the chip lists nothing, and no new Exercise is offered', () => {
    const list = listOf(library, [], { searched: ['curl'] });

    expect(list.library).toEqual([]);
    expect(ids(list.otherGroups)).toEqual(['curl']);
    expect(list.nothingFound).toBe(false);
  });

  it('is nothing when the search finds nothing anywhere, so a new Exercise is the way on', () => {
    expect(listOf(library, [], { searched: [] }).nothingFound).toBe(true);
    expect(listOf(library, []).nothingFound).toBe(true);
  });
});

describe('Choosing for a Category', () => {
  const push = (...inCategory: string[]) => ({
    kind: 'category' as const,
    name: 'Push',
    exercises: inCategory.map(id => ({ ...exercise(id), intervalBlockId: null })),
  });

  it('lists only what the search found that the Category starts without', () => {
    const list = listOf(push('squat', 'bench'), ['bench', 'dip', 'squat']);

    expect(ids(list.library)).toEqual(['dip']);
    expect(list.alreadyIn).toBeNull();
  });

  it('names those the Category starts with, when the search found only those', () => {
    const list = listOf(push('squat', 'bench', 'dip'), ['bench', 'squat']);

    expect(list.library).toEqual([]);
    expect(list.alreadyIn).toEqual({
      category: 'Push',
      exercises: [exercise('bench'), exercise('squat')],
    });
    expect(list.nothingFound).toBe(false);
    // A search that found nothing at all is a miss, as anywhere else.
    expect(listOf(push('squat'), []).nothingFound).toBe(true);
  });

  it("doesn't offer one it starts with from the other muscle groups", () => {
    const list = listOf(push('curl'), ['dip'], { searched: ['curl', 'dip', 'row'] });

    expect(ids(list.otherGroups)).toEqual(['row']);
  });

  it('offers one it starts with in an Interval block, to start with on its own too', () => {
    const inBlock = {
      ...push('bench'),
      exercises: [{ ...exercise('burpee'), intervalBlockId: 'b' }],
    };

    expect(ids(listOf(inBlock, ['bench', 'burpee']).library)).toEqual(['bench', 'burpee']);
  });
});

describe("A Workout's Interval block", () => {
  it("isn't listed to do, nor keeps its Exercises from the library, which go in on their own", () => {
    const inWorkout = {
      kind: 'next' as const,
      entries: [entry('bench', 'done'), entry('burpee', 'to do', 'b'), entry('dip', 'current')],
    };

    const list = listOf(inWorkout, ['bench', 'burpee', 'dip'], { typed: false });

    expect(list.toDo).toEqual([]);
    expect(ids(list.library)).toEqual(['bench', 'burpee']);
  });
});
