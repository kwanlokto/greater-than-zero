import { pagesOf } from '@/core/tracker';

// The Exercises a Category's next Workout starts with, as its screen (S43)
// lists them: in blocks, each an Exercise on its own or a Superset's
// Exercises together, which move as one. Each block says where up and down
// put it, as moveExerciseInCategory counts: from 0 among the Exercises of the
// other blocks. Undefined where it can't go further.
export type StartingBlock<E> = { exercises: E[]; up: number | undefined; down: number | undefined };

export function startingBlocks<E extends { supersetId: string | null }>(
  exercises: E[],
): StartingBlock<E>[] {
  const blocks = pagesOf(exercises);
  const starts: number[] = [];
  blocks.reduce((start, block) => {
    starts.push(start);
    return start + block.length;
  }, 0);
  return blocks.map((block, index) => ({
    exercises: block,
    // Before the block above it, which starts where it did.
    up: index > 0 ? starts[index - 1] : undefined,
    // After the block below it, which moves up into its place.
    down: index < blocks.length - 1 ? starts[index] + blocks[index + 1].length : undefined,
  }));
}

// The blocks in runs, as the screen draws them: each Superset on its own, and
// the Exercises on their own between them together. `index` is the run's
// first block's place among all the blocks.
export type StartingRun<E> = { superset: boolean; index: number; blocks: StartingBlock<E>[] };

export function startingRuns<E>(blocks: StartingBlock<E>[]): StartingRun<E>[] {
  const runs: StartingRun<E>[] = [];
  blocks.forEach((block, index) => {
    const superset = block.exercises.length > 1;
    const last = runs[runs.length - 1];
    if (last && !superset && !last.superset) last.blocks.push(block);
    else runs.push({ superset, index, blocks: [block] });
  });
  return runs;
}
