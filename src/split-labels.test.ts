import type { StartsWith } from '@/core/tracker';

import {
  describeBuiltInOrder,
  nextUpIn,
  nextUpLine,
  nothingNextUp,
  startsWithSource,
} from './split-labels';

// Exercises for the labels that go only by their names.
function exercises(...names: string[]): StartsWith['exercises'] {
  return names.map(name => ({
    id: name,
    name,
    trackingType: 'weighted',
    muscleGroup: 'chest',
    isCustom: false,
    defaultRestSeconds: null,
    note: null,
    minReps: 8,
    maxReps: 12,
    supersetId: null,
    intervalBlockId: null,
    inBlock: null,
  }));
}

describe("Next up's line on Today", () => {
  const today = '2026-12-07';

  it("says when its latest Workout was done, then that Workout's Exercises", () => {
    expect(
      nextUpLine(
        {
          from: 'latest workout',
          workout: { id: 'w', localDate: '2026-12-06' },
          exercises: exercises('Bench Press', 'Dip'),
        },
        today,
      ),
    ).toBe('yesterday · Bench Press, Dip');
  });

  it('says the lifter edited what it starts with', () => {
    expect(nextUpLine({ from: 'edit', exercises: exercises('Bench Press', 'Dip') }, today)).toBe(
      'Edited · Bench Press, Dip',
    );
    expect(nextUpLine({ from: 'edit', exercises: [] }, today)).toBe('Edited: starts empty');
  });

  it("says it's not done yet and starts empty, with nothing set for it", () => {
    expect(nextUpLine({ from: 'nothing', exercises: [] }, today)).toBe(
      'Not done yet: starts empty',
    );
  });
});

describe("Where a Category's Exercises come from, under them as the lifter edits them", () => {
  const today = '2026-12-07';

  it('names its latest Workout by when it was done', () => {
    expect(
      startsWithSource(
        {
          from: 'latest workout',
          workout: { id: 'w', localDate: '2026-12-04' },
          exercises: exercises('Squat'),
        },
        today,
      ),
    ).toBe('From your latest workout, 3 days ago');
  });

  it('says the lifter set them', () => {
    expect(startsWithSource({ from: 'edit', exercises: exercises('Squat') }, today)).toBe(
      'As you set them',
    );
  });

  it('says it starts empty with none of those', () => {
    expect(startsWithSource({ from: 'nothing', exercises: [] }, today)).toBe('Starts empty');
  });

  it('says the lifter took them all out, when that left none', () => {
    expect(startsWithSource({ from: 'edit', exercises: [] }, today)).toBe('You took them all out');
  });
});

describe('A built-in Split in the list to pick from', () => {
  it('shows its Categories in order', () => {
    expect(
      describeBuiltInOrder({
        id: 'ppl',
        name: 'Push / Pull / Legs',
        categories: [
          { id: 'push', name: 'Push' },
          { id: 'pull', name: 'Pull' },
          { id: 'legs', name: 'Legs' },
        ],
      }),
    ).toBe('Push\u00a0→ Pull\u00a0→ Legs');
  });

  // A no-break space keeps each arrow and "&" on the line of the word before.
  it('never starts a wrapped line with an arrow or an ampersand', () => {
    expect(
      describeBuiltInOrder({
        id: 'push-pull',
        name: 'Push / Pull',
        categories: [
          { id: 'push', name: 'Push & Quads' },
          { id: 'pull', name: 'Pull & Hamstrings' },
        ],
      }),
    ).toBe('Push\u00a0& Quads\u00a0→ Pull\u00a0& Hamstrings');
  });

  it("shows none when it would only say the Split's name again", () => {
    expect(
      describeBuiltInOrder({
        id: 'full-body',
        name: 'Full Body',
        categories: [{ id: 'full-body', name: 'Full Body' }],
      }),
    ).toBeUndefined();
  });
});

describe("Today's notes about the Split", () => {
  it("says what's next up, and from which Split, under the Workout done today", () => {
    expect(nextUpIn('Push / Pull / Legs', 'Pull')).toBe('Next up in Push / Pull / Legs: Pull');
  });

  it('says why nothing is next up, and what to do: no Split switched on, or an empty one', () => {
    expect(nothingNextUp(null)).toEqual({
      title: 'No split active',
      detail: "A split decides what's next up",
    });
    expect(nothingNextUp({ name: 'Arnold' })).toEqual({
      title: 'Split is empty',
      detail: 'Add categories to Arnold',
    });
  });
});
