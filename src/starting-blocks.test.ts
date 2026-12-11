import { startingBlocks, startingRuns } from '@/starting-blocks';

const single = (id: string) => ({ id, supersetId: null });
const inSuperset = (id: string, supersetId: string) => ({ id, supersetId });

// Where each block's up and down move it to, by the IDs of its Exercises.
function movesOf(list: { id: string; supersetId: string | null }[]) {
  return startingBlocks(list).map(block => [
    block.exercises.map(exercise => exercise.id).join('+'),
    block.up,
    block.down,
  ]);
}

describe("A Category's list in blocks", () => {
  it('keeps a Superset together, moved a whole block at a time, counted among the others', () => {
    // Moving B+C up puts it at 0 among A and D; down, at 2, after D.
    expect(movesOf([single('A'), inSuperset('B', 's'), inSuperset('C', 's'), single('D')])).toEqual([
      ['A', undefined, 2],
      ['B+C', 0, 2],
      ['D', 1, undefined],
    ]);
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
  it('runs the Exercises on their own together, each Superset apart, counting blocks', () => {
    const list = [
      single('A'),
      single('B'),
      inSuperset('C', 's'),
      inSuperset('D', 's'),
      inSuperset('E', 't'),
      inSuperset('F', 't'),
      single('G'),
    ];

    expect(
      startingRuns(startingBlocks(list)).map(run => [
        run.superset,
        run.index,
        run.blocks.map(block => block.exercises.map(exercise => exercise.id).join('+')),
      ]),
    ).toEqual([
      [false, 0, ['A', 'B']],
      [true, 2, ['C+D']],
      [true, 3, ['E+F']],
      [false, 4, ['G']],
    ]);
  });
});
