import { exerciseSections, splitsSections, type SplitsSections } from '@/library-lists';

const split = (name: string, isActive = false) => ({ name, isActive });
const names = (listed: { name: string }[]) => listed.map(({ name }) => name);

describe("The Library's Splits", () => {
  const builtIn = (name: string, isActive = false) => ({ name, isActive, builtIn: true });
  type Named = { name: string; isActive: boolean };
  const listed = (sections: SplitsSections<Named, Named>) => ({
    active: sections.active && {
      kind: sections.active.kind,
      name: sections.active.split.name,
    },
    yours: names(sections.yours),
    builtIn: names(sections.builtIn),
  });

  it("takes the lifter's active Split out of Your splits, into its own section", () => {
    const yours = [split('Arnold Mine'), split('Home gym', true), split('PPL')];
    const offered = [builtIn('Full Body'), builtIn('Upper / Lower')];

    expect(listed(splitsSections(yours, offered))).toEqual({
      active: { kind: 'yours', name: 'Home gym' },
      yours: ['Arnold Mine', 'PPL'],
      builtIn: ['Full Body', 'Upper / Lower'],
    });
  });

  it('takes an active built-in Split out of Built-in splits, into the same section', () => {
    const yours = [split('Home gym'), split('PPL')];
    const offered = [builtIn('Full Body'), builtIn('Upper / Lower', true), builtIn('Arnold')];

    expect(listed(splitsSections(yours, offered))).toEqual({
      active: { kind: 'builtIn', name: 'Upper / Lower' },
      yours: ['Home gym', 'PPL'],
      builtIn: ['Full Body', 'Arnold'],
    });
  });

  it('has no active Split with none switched on, and lists the rest as given', () => {
    expect(listed(splitsSections([split('PPL'), split('Home gym')], [builtIn('Arnold')]))).toEqual({
      active: null,
      yours: ['PPL', 'Home gym'],
      builtIn: ['Arnold'],
    });
    expect(listed(splitsSections([], []))).toEqual({ active: null, yours: [], builtIn: [] });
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
