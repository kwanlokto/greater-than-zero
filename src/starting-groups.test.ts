import { startingGroups, startingSections } from '@/starting-groups';

type Listed = { id: string; supersetId: string | null; intervalBlockId: string | null };

const single = (id: string): Listed => ({ id, supersetId: null, intervalBlockId: null });
const inSuperset = (id: string, supersetId: string): Listed => ({
  id,
  supersetId,
  intervalBlockId: null,
});
const inBlock = (id: string, intervalBlockId: string): Listed => ({
  id,
  supersetId: null,
  intervalBlockId,
});

// Where each group's up and down move it to, by the IDs of its Exercises.
function movesOf(list: Listed[]) {
  return startingGroups(list).map(group => [
    group.exercises.map(exercise => exercise.id).join('+'),
    group.up,
    group.down,
  ]);
}

describe("A Category's list in groups", () => {
  it('keeps a Superset together, moved a whole group at a time, counted among the others', () => {
    // Moving B+C up puts it at 0 among A and D; down, at 2, after D.
    expect(movesOf([single('A'), inSuperset('B', 's'), inSuperset('C', 's'), single('D')])).toEqual([
      ['A', undefined, 2],
      ['B+C', 0, 2],
      ['D', 1, undefined],
    ]);
  });

  it('keeps an Interval block together, even of one Exercise, moved as a Superset is', () => {
    // Moving C down puts it at 3, after A, B and D.
    expect(movesOf([inBlock('A', 'b'), inBlock('B', 'b'), single('C'), inBlock('D', 'c')])).toEqual(
      [
        ['A+B', undefined, 1],
        ['C', 0, 3],
        ['D', 2, undefined],
      ],
    );
  });

  it('moves Exercises on their own a place at a time', () => {
    expect(movesOf([single('A'), single('B'), single('C')])).toEqual([
      ['A', undefined, 1],
      ['B', 0, 2],
      ['C', 1, undefined],
    ]);
  });
});

describe("A Category's list as it's drawn", () => {
  it('puts the Exercises on their own together, each Superset and block apart, counting groups', () => {
    const list = [
      single('A'),
      single('B'),
      inSuperset('C', 's'),
      inSuperset('D', 's'),
      inSuperset('E', 't'),
      inSuperset('F', 't'),
      single('G'),
      inBlock('H', 'b'),
      single('I'),
    ];

    expect(
      startingSections(startingGroups(list)).map(section => [
        section.kind,
        section.index,
        section.groups.map(group => group.exercises.map(exercise => exercise.id).join('+')),
      ]),
    ).toEqual([
      ['exercises', 0, ['A', 'B']],
      ['superset', 2, ['C+D']],
      ['superset', 3, ['E+F']],
      ['exercises', 4, ['G']],
      ['block', 5, ['H']],
      ['exercises', 6, ['I']],
    ]);
  });
});
