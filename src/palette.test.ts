import { alpha, contrast, dark, light, unseen, type Palette } from '@/palette';

type Role = keyof Palette;

// The surfaces text is set on: the screen, and the containers on it.
const surfaces: Role[] = [
  'surface',
  'surfaceContainerLow',
  'surfaceContainer',
  'surfaceContainerHigh',
  'surfaceContainerHighest',
];

// What's set as text straight on a surface: text, links, and the colours of
// done and of a warning.
const textRoles: Role[] = ['onSurface', 'onSurfaceVariant', 'primary', 'tertiary', 'error'];

// Each "on" role with the role it's drawn on, then the accent as a label on
// the containers.
const pairs: [Role, Role][] = [
  ['onPrimary', 'primary'],
  ['onPrimaryContainer', 'primaryContainer'],
  ['onSecondaryContainer', 'secondaryContainer'],
  ['onNotStarted', 'notStarted'],
  ['onInProgress', 'inProgress'],
  ['onInProgressSolid', 'inProgressSolid'],
  ['onTertiary', 'tertiary'],
  ['onTertiaryContainer', 'tertiaryContainer'],
  ['onError', 'error'],
  ['onErrorContainer', 'errorContainer'],
  ['primary', 'primaryContainer'],
  ['primary', 'secondaryContainer'],
];

// The pairs that fall short of a ratio, named, so a failure says which.
function tooFaint(palette: Palette, among: [Role, Role][], ratio: number): string[] {
  return among
    .filter(([text, background]) => contrast(palette[text], palette[background]) < ratio)
    .map(([text, background]) => `${text} on ${background}`);
}

describe.each([
  ['light', light],
  ['dark', dark],
])('The %s palette', (_name, palette) => {
  it('reads as text on every surface, at 4.5 to 1', () => {
    const onSurfaces = surfaces.flatMap(surface =>
      textRoles.map((text): [Role, Role] => [text, surface]),
    );

    expect(tooFaint(palette, onSurfaces, 4.5)).toEqual([]);
  });

  it("reads on each role's own colour, at 4.5 to 1", () => {
    expect(tooFaint(palette, pairs, 4.5)).toEqual([]);
  });

  // Start, filled in the accent, on the Next up card.
  it('sets a filled button apart from what has not started, at 3 to 1', () => {
    expect(contrast(palette.primary, palette.notStarted)).toBeGreaterThanOrEqual(3);
  });

  // The trash icon, red with no circle, on the In progress card.
  it('draws a red icon on what is in progress, at 3 to 1', () => {
    expect(contrast(palette.error, palette.inProgress)).toBeGreaterThanOrEqual(3);
  });

  // New split floats just above the Workout bar, on a screen with the active
  // Split.
  it("sets a screen's add button apart from what is in progress", () => {
    const apart = contrast(palette.surfaceContainerHighest, palette.inProgress);

    expect(apart).toBeGreaterThanOrEqual(1.25);
  });

  it("draws a control's outline at 3 to 1 on the screen and on the containers", () => {
    const outlines = surfaces.map((surface): [Role, Role] => ['outline', surface]);

    expect(tooFaint(palette, outlines, 3)).toEqual([]);
  });
});

// The Workout bar sits over the open tab. Dark tells them apart by hue alone,
// which a contrast doesn't measure.
describe('What is in progress, in the light palette', () => {
  it("is deeper than the controls' pale blues", () => {
    expect(contrast(light.inProgress, light.primaryContainer)).toBeGreaterThanOrEqual(1.2);
    expect(contrast(light.inProgress, light.secondaryContainer)).toBeGreaterThanOrEqual(1.2);
  });
});

// Android has a colour as one number, 0 being none at all, and draws text with
// none in black: text in "transparent" showed under a scrolling line.
describe('unseen', () => {
  it('is the colour it stands on, as faint as a colour can be and still be one', () => {
    const [, channels, opacity] = /^rgba\((.+), ([\d.]+)\)$/.exec(unseen('#0F1418')) ?? [];

    expect(channels).toBe('15, 20, 24');
    // As React Native rounds it, from 0 to 255.
    expect(Math.round(Number(opacity) * 255)).toBe(1);
  });
});

describe('alpha', () => {
  it('sees a colour through', () => {
    expect(alpha('#0056D0', 0.12)).toBe('rgba(0, 86, 208, 0.12)');
  });
});

describe('contrast', () => {
  it('runs from 1 for the same colour to 21 for black on white', () => {
    expect(contrast('#FFFFFF', '#FFFFFF')).toBe(1);
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21);
  });
});
