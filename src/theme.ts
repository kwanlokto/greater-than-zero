import { DarkTheme, DefaultTheme, type Theme } from 'expo-router';
import { StyleSheet, useColorScheme } from 'react-native';

import { alpha, dark, light, type Palette } from '@/palette';

// The app's look in one place, after Material 3: colour roles for light and
// dark (palette.ts), the type scale, spacing and corner radii. Components read
// these rather than choosing their own.

export { alpha, unseen, type Palette } from '@/palette';

// The ripple a pressed control draws: its own text colour at 12%, inside its
// rounded corners. It's drawn as the control's foreground, as React Native
// clips that to the corners of a view with overflow 'hidden' and fills the
// square around them with a ripple drawn as its background. A control without
// a shape of its own is given one, so its ripple has rounded corners too.
export function ripple(color: string) {
  return { color: alpha(color, 0.12), foreground: true };
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

// How far text set straight on the screen, rather than in a card or a box,
// stands in from the cards' edge: a tab's title, a section's title, a line of
// help or a note, an empty list's line. Every such text starts at the same
// place.
export const textInset = space.xs;

// How far a box's help or error line stands in from the box's edge: level
// with the text inside the box.
export const supportingInset = space.lg;

// Material's shape scale. xs: text boxes. sm: chips and a Set's pill. lg: the
// Workout bar. xl: cards and lists. xxl: the cards that lead a screen, sheets
// and dialogs. full: buttons, the floating one too.
export const radius = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, full: 999 } as const;

// A tappable line with no shape of its own gets one for its ripple, reaching
// a little past its text on either side, so the ripple doesn't run right up to
// it, while the text stays where it was.
export const rippleRoom = {
  borderRadius: radius.sm,
  overflow: 'hidden',
  paddingHorizontal: space.sm,
  marginHorizontal: -space.sm,
} as const;

// The smallest a control's touch area may be, in each direction.
export const minTouch = 48;

// Material's standard motion, for a change on screen such as a page sliding
// in: how long it takes, and its easing curve as a cubic Bézier's two
// control points, quick to start and gentle to settle.
export const motion = { duration: 300, easing: [0.2, 0, 0, 1] } as const;

// The same curve, quicker, for a small part of the screen coming in or going,
// such as the number keypad: Material's short duration.
export const quickMotion = { duration: 200, easing: motion.easing } as const;

// How thick a progress bar is drawn, as Material's linear progress indicator
// is: the Workout's stepper.
export const progressThickness = 4;

// A control while its work runs: faded, rather than greyed as a disabled one
// is, since it's about to answer.
export const busyOpacity = 0.6;

// How tall a button is drawn, by size (see Button). A row that keeps a
// button's place whether or not it's there is as tall as the button.
export const buttonHeight = { small: 40, medium: minTouch, large: 56 } as const;

// Text may grow with the phone's font size setting, up to a point where rows
// of numbers still fit.
export const maxFontScale = 1.4;

// Google Sans Flex, loaded at launch by the root layout. Each weight is a font
// of its own, so text names one of these and never sets fontWeight, which
// Android would answer by faking a bold.
export const fonts = {
  regular: 'GoogleSansFlex_400Regular',
  medium: 'GoogleSansFlex_500Medium',
  bold: 'GoogleSansFlex_700Bold',
} as const;

// Material's type scale: regular for what's read, medium for what's pressed
// or labels something, and bold, Material 3 Expressive's emphasized style,
// for a word that has to stand out in what's read.
export const type = StyleSheet.create({
  // The one number a screen is about, read from across the room: an
  // Interval block's countdown.
  displayLarge: { fontFamily: fonts.regular, fontSize: 57, lineHeight: 64 },
  // One big number, such as the rest countdown.
  displayMedium: { fontFamily: fonts.regular, fontSize: 45, lineHeight: 52 },
  // A tab's title.
  headlineMedium: { fontFamily: fonts.regular, fontSize: 28, lineHeight: 36 },
  // What leads a card: a name, or the number it's about.
  headlineSmall: { fontFamily: fonts.regular, fontSize: 24, lineHeight: 32 },
  // A screen's title, and a card's.
  titleLarge: { fontFamily: fonts.regular, fontSize: 22, lineHeight: 28 },
  titleMedium: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 24 },
  // A section's title.
  titleSmall: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  bodyLarge: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  // What supports the line above it.
  bodyMedium: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  // A word in a bodyMedium line that has to stand out: the Category next up,
  // in its Split's order.
  bodyMediumEmphasized: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  bodySmall: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  // A button's or a chip's label.
  labelLarge: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  labelMedium: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  // A number being logged, in its box: a weight, reps, a weigh-in.
  numeral: { fontFamily: fonts.medium, fontSize: 20, lineHeight: 28 },
});

export type TextVariant = keyof typeof type;

// Follows the phone's light/dark setting.
export function useAppTheme(): { colors: Palette; dark: boolean } {
  const isDark = useColorScheme() === 'dark';
  return { colors: isDark ? dark : light, dark: isDark };
}

// The same colours for the navigator's own parts, such as the screen behind a
// transition.
export function navigationThemeFor(isDark: boolean): Theme {
  const base = isDark ? DarkTheme : DefaultTheme;
  const colors = isDark ? dark : light;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.surface,
      card: colors.surface,
      text: colors.onSurface,
      border: colors.outlineVariant,
      notification: colors.error,
    },
  };
}
