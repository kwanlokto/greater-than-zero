import { exerciseSections, yourSplits } from '@/library-lists';

const split = (name: string, isActive = false) => ({ name, isActive });
const names = (listed: { name: string }[]) => listed.map(({ name }) => name);

describe("The Library's Your splits", () => {
  it('puts the active Split first, the others in the order given', () => {
    const splits = [split('Arnold'), split('Push / Pull / Legs', true), split('Upper / Lower')];

    expect(names(yourSplits(splits))).toEqual(['Push / Pull / Legs', 'Arnold', 'Upper / Lower']);
  });

  it('keeps the order given with none active', () => {
    const splits = [split('Arnold'), split('Home gym'), split('Upper / Lower')];

    expect(names(yourSplits(splits))).toEqual(['Arnold', 'Home gym', 'Upper / Lower']);
  });

  it('is empty with no Splits', () => {
    expect(yourSplits([])).toEqual([]);
  });
});

describe("The Library's Exercises", () => {
  const exercise = (name: string, isCustom = false) => ({ name, isCustom });
  const sections = (found: { name: string; isCustom: boolean }[]) =>
    exerciseSections(found).map(({ title, exercises }) => ({ title, names: names(exercises) }));

  it("lists the lifter's custom Exercises first, then the built-in ones, each in the order found", () => {
    const found = [
      exercise('Bench Press'),
      exercise('Cable Y-Raise', true),
      exercise('Squat'),
      exercise('Zercher Squat', true),
    ];

    expect(sections(found)).toEqual([
      { title: 'Custom exercises', names: ['Cable Y-Raise', 'Zercher Squat'] },
      { title: 'Built-in exercises', names: ['Bench Press', 'Squat'] },
    ]);
  });

  it('leaves out Custom exercises until the lifter has made one', () => {
    expect(sections([exercise('Bench Press'), exercise('Squat')])).toEqual([
      { title: 'Built-in exercises', names: ['Bench Press', 'Squat'] },
    ]);
  });

  it('leaves out Built-in exercises when a search finds only custom ones', () => {
    expect(sections([exercise('Cable Y-Raise', true)])).toEqual([
      { title: 'Custom exercises', names: ['Cable Y-Raise'] },
    ]);
  });

  it('has no sections when nothing is found', () => {
    expect(sections([])).toEqual([]);
  });
});
