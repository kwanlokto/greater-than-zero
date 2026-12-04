# The app follows Material 3, drawn by its own components

The app looks the way Google's own apps do: Material 3's colour roles, type scale and shapes, and its components as the spec draws them, from the navigation bar and top app bar to outlined text boxes, chips, the switch, the bottom sheet and the dialog. Text is set in Google Sans Flex and the icons are Material Symbols. All of it is drawn by the app's own components in `src/components/`, from the tokens in `src/palette.ts` and `src/theme.ts`. No component library is used, though the redesign was asked for with one in mind ("a design library like MUI if that is helpful").

## Considered Options

- **MUI.** Rejected: it's for React on the web, and the app is React Native.
- **React Native Paper**, the Material 3 library for React Native. Rejected: every control in the app was already wrapped in a component of its own, and those carry behaviour Paper's don't: a second tap ignored while work is running, 48 touch areas, the cap on font scaling, a unit inside a text box. Paper would have sat underneath them for the same look, bringing its own theme and its lag behind the spec.
- **Material Symbols as a font.** Rejected: each style is about 1 MB and a filled icon needs a second font. The fifty or so icons the app uses are kept as outlines in `src/components/icon-paths.ts`, 23 KB in all, and drawn with react-native-svg, which the charts already needed.
- **Android's alert for the app's questions.** Rejected: Android draws it in an older style that the app can't change. The prompter seam made the app's own dialog a change to one file, and Android's alert stays as the fallback for when nothing is on screen to draw one.
- **Colours taken from the wallpaper** (Material You). Not done: it needs a native module. The palette is fixed, built on the blue the app already had.

## Consequences

- A screen uses the components and the tokens rather than styling its own, and a new control starts from Material 3's spec. `src/palette.test.ts` holds the colours to WCAG AA.
- Colour carries meaning: the accent is what to do, green is what's done (a trained day, a logged Set, a finished Workout), and red is kept for what's about to be lost or is over its target.
- The app departs from the spec where the gym asks for it: buttons are 48 high rather than 40, and 56 for what a screen is for; a number being logged is set in 20 medium; chips keep 48 between rows. The segmented button has no tick, as two long labels on a narrow phone leave no room for one.
- The fonts load at launch, behind the splash. Should they fail, the phone's own font stands in.
- Adding an icon means copying its outline from Google's set into `icon-paths.ts`.
- Dialogs wait their turn in `src/dialogs.ts` and are drawn by `DialogHost` in the root layout, so one raised before the root layout is up falls back to Android's alert.
