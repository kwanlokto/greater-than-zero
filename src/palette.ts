// The app's colours, as Material 3 colour roles for light and dark. A role
// says what a colour is for, and every "on" role is the text and icons that go
// on the role it's named after. palette.test.ts holds them to WCAG AA.
//
// Status colours: what has a status (a Workout, an Exercise in a Workout, a
// Set, a day) is slate while it hasn't started, blue while it's under way and
// green once it's done, always with an icon or a word as well. Controls keep
// the accent whatever they're on: it's blue too, but a button never stands
// for a status.

export type Palette = {
  // The screen itself, then the tonal containers that sit on it: cards and
  // list rows on the low one, the bars on the middle one, dialogs and filled
  // fields on the high ones, and a screen's add button on the highest.
  surface: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;
  // Text and icons, and the quieter text and icons beside them.
  onSurface: string;
  onSurfaceVariant: string;
  // The line around a control, and the fainter line that only divides.
  outline: string;
  outlineVariant: string;
  // The accent: main buttons, links, what's selected.
  primary: string;
  onPrimary: string;
  // The accent's container: a switch's handle while it's pressed.
  primaryContainer: string;
  onPrimaryContainer: string;
  // Quieter filled controls: tonal buttons, the open tab, a chosen chip.
  secondaryContainer: string;
  onSecondaryContainer: string;
  // What hasn't started: Next up, the card to start a Workout, an Exercise
  // still to do.
  notStarted: string;
  onNotStarted: string;
  // What's under way: the Workout in progress, on Today and in the Workout
  // bar, and the active Split. In light, a blue deeper than the controls' pale
  // ones, so it isn't taken for something to press; in dark a quieter blue, as
  // strong as the slate and the green beside it.
  inProgress: string;
  onInProgress: string;
  // The same, solid, where the pale one is too faint to tell apart: an
  // Interval block's clock at work, and the stepper's Exercise on screen. The
  // accent's blue, but a role of its own, as a control never stands for a
  // status.
  inProgressSolid: string;
  onInProgressSolid: string;
  // What's done: a trained day, a logged Set, a finished Workout.
  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
  // Deleting, and going over a target.
  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;
  // Behind a sheet or a dialog.
  scrim: string;
  // The shadow under the one thing that floats, the floating button.
  shadow: string;
};

// Tones of four palettes: a vivid blue (hue 270), a cool blue-grey for
// surfaces and text (hue 250), with a deeper slate of it for what hasn't
// started, a green for what's done (hue 150) and Material's error red.
export const light: Palette = {
  surface: '#FFFFFF',
  surfaceContainerLow: '#F0F4FC',
  surfaceContainer: '#EAEEF6',
  surfaceContainerHigh: '#E4E8F1',
  surfaceContainerHighest: '#DEE3EB',
  onSurface: '#171C22',
  onSurfaceVariant: '#42474E',
  outline: '#72777F',
  outlineVariant: '#C2C7CF',
  primary: '#0056D0',
  onPrimary: '#FFFFFF',
  primaryContainer: '#D6E3FF',
  onPrimaryContainer: '#001847',
  secondaryContainer: '#CFE5FF',
  onSecondaryContainer: '#001D34',
  notStarted: '#C4CFDD',
  onNotStarted: '#121C28',
  inProgress: '#B0CBFC',
  onInProgress: '#001847',
  inProgressSolid: '#0056D0',
  onInProgressSolid: '#FFFFFF',
  tertiary: '#2F6A39',
  onTertiary: '#FFFFFF',
  tertiaryContainer: '#C0EEC8',
  onTertiaryContainer: '#00210D',
  error: '#BA1A1A',
  onError: '#FFFFFF',
  errorContainer: '#FFDAD6',
  onErrorContainer: '#410002',
  scrim: 'rgba(0, 0, 0, 0.32)',
  shadow: '#000000',
};

export const dark: Palette = {
  surface: '#0F141A',
  surfaceContainerLow: '#171C22',
  surfaceContainer: '#1B2026',
  surfaceContainerHigh: '#252A31',
  surfaceContainerHighest: '#30353C',
  onSurface: '#DEE3EB',
  onSurfaceVariant: '#C2C7CF',
  outline: '#8C9199',
  outlineVariant: '#42474E',
  primary: '#B1C5FF',
  onPrimary: '#002C72',
  primaryContainer: '#0040A0',
  onPrimaryContainer: '#D6E3FF',
  secondaryContainer: '#20496D',
  onSecondaryContainer: '#CFE5FF',
  notStarted: '#434F61',
  onNotStarted: '#D9E1EC',
  inProgress: '#2C4777',
  onInProgress: '#D6E3FF',
  inProgressSolid: '#B1C5FF',
  onInProgressSolid: '#002C72',
  tertiary: '#A5D1AD',
  onTertiary: '#0E381E',
  tertiaryContainer: '#274F33',
  onTertiaryContainer: '#C0EEC8',
  error: '#FFB4AB',
  onError: '#690005',
  errorContainer: '#93000A',
  onErrorContainer: '#FFDAD6',
  scrim: 'rgba(0, 0, 0, 0.5)',
  shadow: '#000000',
};

// A colour seen through, e.g. the wash a pressed control gets: its own text
// colour at 12%. `color` is one of the palette's, as #RRGGBB.
export function alpha(color: string, opacity: number): string {
  const channel = (start: number) => parseInt(color.slice(start, start + 2), 16);
  return `rgba(${channel(1)}, ${channel(3)}, ${channel(5)}, ${opacity})`;
}

// The colour of text that's there for its size or for TalkBack and isn't to be
// seen, from the colour it stands on. Not "transparent": Android draws that
// text in black, as if it had no colour.
export function unseen(color: string): string {
  return alpha(color, 1 / 255);
}

// How far apart two colours are in lightness, by WCAG 2: 1 for the same
// colour, 21 for black on white.
export function contrast(one: string, other: string): number {
  const luminance = (color: string) => {
    const [red, green, blue] = [1, 3, 5]
      .map(start => parseInt(color.slice(start, start + 2), 16) / 255)
      .map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [lighter, darker] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}
