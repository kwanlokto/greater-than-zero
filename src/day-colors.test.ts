import { dayColors, type DayFacts } from '@/day-colors';
import { contrast, dark, light, type Palette } from '@/palette';

// One of the month's own days, in the past and not trained.
const plain: DayFacts = { inMonth: true, trained: false, isToday: false, isAhead: false };

// The one solid colour a see-through colour makes over what's behind it, so
// its contrast can be measured.
function solid(color: string, behind: string): string {
  const seeThrough = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(color);
  if (!seeThrough) return color;

  const [red, green, blue, opacity] = seeThrough.slice(1).map(Number);
  const under = [1, 3, 5].map(start => parseInt(behind.slice(start, start + 2), 16));
  const channels = [red, green, blue].map((channel, place) =>
    Math.round(channel * opacity + under[place] * (1 - opacity)),
  );
  return `#${channels.map(channel => channel.toString(16).padStart(2, '0')).join('')}`;
}

// How clearly each part of a day stands out: its number from what's behind
// it, and its fill and its ring from the screen.
function standsOut(colors: Palette, day: DayFacts) {
  const look = dayColors(colors, day);
  const onScreen = (color: string) =>
    contrast(solid(color, colors.surface), colors.surface);
  const behindNumber = look.fill ? solid(look.fill, colors.surface) : colors.surface;

  return {
    number: contrast(solid(look.number, behindNumber), behindNumber),
    fill: look.fill ? onScreen(look.fill) : undefined,
    ring: look.ring ? onScreen(look.ring) : undefined,
  };
}

describe.each([
  ['light', light],
  ['dark', dark],
])('A day on the calendar, in the %s palette', (_name, colors) => {
  it("fills a trained day in the colour of what's done", () => {
    expect(dayColors(colors, { ...plain, trained: true })).toEqual({
      number: colors.onTertiary,
      fill: colors.tertiary,
    });
  });

  it('rings and numbers today in the accent, around its fill once it was trained', () => {
    expect(dayColors(colors, { ...plain, isToday: true })).toEqual({
      number: colors.primary,
      ring: colors.primary,
    });
    expect(dayColors(colors, { ...plain, isToday: true, trained: true })).toEqual({
      number: colors.onTertiary,
      fill: colors.tertiary,
      ring: colors.primary,
    });
  });

  it('mutes a day still to come', () => {
    expect(dayColors(colors, plain)).toEqual({ number: colors.onSurface });
    expect(dayColors(colors, { ...plain, isAhead: true })).toEqual({
      number: colors.onSurfaceVariant,
    });
  });

  describe('of the month before or after', () => {
    const other: DayFacts = { ...plain, inMonth: false };
    // Every way one of the month's own days is drawn.
    const thisMonths = [
      plain,
      { ...plain, isAhead: true },
      { ...plain, isToday: true },
      { ...plain, trained: true },
      { ...plain, isToday: true, trained: true },
    ].map(day => standsOut(colors, day));
    const faintest = (part: 'number' | 'fill' | 'ring') =>
      Math.min(...thisMonths.flatMap(look => look[part] ?? []));

    it.each([
      ['not trained', other],
      ['still to come', { ...other, isAhead: true }],
      ['trained', { ...other, trained: true }],
      ['today', { ...other, isToday: true }],
      ['today and trained', { ...other, isToday: true, trained: true }],
    ])("is fainter than any of the month's own days: %s", (_which, day) => {
      const look = standsOut(colors, day);

      expect(look.number).toBeLessThan(faintest('number'));
      if (look.fill) expect(look.fill).toBeLessThan(faintest('fill'));
      if (look.ring) expect(look.ring).toBeLessThan(faintest('ring'));
    });

    it('is drawn the same whichever side of today it falls', () => {
      expect(dayColors(colors, { ...other, isAhead: true })).toEqual(dayColors(colors, other));
    });

    // It opens its Day like any other, so its number is text to read.
    it('still reads, at 4.5 to 1, and shows whether it was trained', () => {
      const trained = standsOut(colors, { ...other, trained: true });

      expect(trained.fill).toBeGreaterThan(1.2);
      expect(trained.number).toBeGreaterThanOrEqual(4.5);
      expect(standsOut(colors, other).number).toBeGreaterThanOrEqual(4.5);
    });

    it("still shows today's ring, at 3 to 1", () => {
      expect(standsOut(colors, { ...other, isToday: true }).ring).toBeGreaterThanOrEqual(3);
    });
  });
});
