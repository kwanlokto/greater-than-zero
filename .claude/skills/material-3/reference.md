# Material 3 spec values

Google's Material 3 values (m3.material.io), in dp, for building a component the app doesn't have yet or checking one it does. The app's tokens and ADR 0004's departures come first. Write each value through the token that matches it (16 is `space.lg`, 28 is `radius.xxl`), and add a token when none does.

## Layout

- Spacing is in multiples of 4.
- Margins are 16 on a phone (under 600 wide), and 24 from 600 up. Panes sit 24 apart.
- A touch target is at least 48 × 48, with 8 between targets.

## Buttons

- **Sizes** (Material 3 Expressive), each fully rounded, its label in sentence case:

  | Size | Height | Padding each side | Icon, and gap to label | Label |
  | --- | --- | --- | --- | --- |
  | Extra small | 32 | 12 | 20, 4 | `labelLarge` |
  | Small | 40 | 16 | 20, 8 | `labelLarge` |
  | Medium | 56 | 24 | 24, 8 | `titleMedium` |
  | Large | 96 | 48 | 32, 12 | `headlineSmall` |
  | Extra large | 136 | 64 | 40, 16 | `headlineLarge` |

- **Outline:** 1 on an outlined small or medium button, 2 on large, 3 on extra large.
- **Text button:** 12 at each side, or 16 on the side away from its icon.
- **Colours:**
  - Filled: `primary` / `onPrimary`.
  - Tonal: `secondaryContainer` / `onSecondaryContainer`.
  - Outlined: a 1 outline with a `primary` label.
  - Text: a `primary` label.
  - Elevated: `surfaceContainerLow` at level 1, rarely used.
- **In Notch** (`Button`'s `size`): small is Expressive's small and large is its medium, in height, padding and label. Medium, 48 high with 24 padding and `labelLarge`, sits between them for the gym (ADR 0004). The side with the icon is narrower than Expressive's, 12 on small and 16 on the others, and a small button's icon is 18. A large button's label takes more lines when it doesn't fit in one; the others are cut short. In a `ButtonGroup`, every size pads its sides as small does.

## Icon button

- A 40 container, a 24 icon and a 48 target. It comes standard (no container), filled, tonal or outlined.

## FAB

- **FAB:** 56 with 16 corners and a 24 icon.
- **Small:** 40 with 12 corners.
- **Large:** 96 with 28 corners and a 36 icon.
- **Extended:** 56 high with 16 corners. Padding is 16 at the icon's side and 20 at the end, with 12 between icon and label.
- **Placement:** 16 from the screen's edges.
- **Colour:** `primaryContainer` / `onPrimaryContainer`, at level 3. Notch's is `surfaceContainerHighest` / `primary` (ADR 0004).
- **In Notch** (`Fab`): the extended one alone, drawn as a large button that floats: a pill with a `titleMedium` label, 16 at the icon's side, 24 at the end and 8 between (ADR 0004).

## Top app bar

- **Small:** 64 high, with a `titleLarge` title on `surface`, which turns `surfaceContainer` once the content scrolls under it.
  - Icon buttons sit 4 from the edges, so their icons are 16 in.
  - Without a leading icon, the title starts 16 in.
  - **In Notch** (`AppBar`): a tab's title is `headlineMedium` and starts 20 in, level with the sections' titles, with any detail beside it (ADR 0004).
- **Medium and large:** 112 and 152 high, with `headlineSmall` and `headlineMedium` titles.

## Navigation bar

- 80 high on `surfaceContainer`, with 3 to 5 destinations.
- The active indicator is a 64 × 32 pill in `secondaryContainer`, around a 24 icon.
- The label is `labelMedium`, 4 below the indicator.

## Lists

- **Item height:** 56 for one line, 72 for two, 88 for three.
- **Spacing:** padding 16 at the start and end, with 16 between the leading element, the text and the trailing element.
- **Leading element:** a 24 icon, or a 40 avatar or image.
- **Text:**
  - Headline: `bodyLarge` on `onSurface`.
  - Supporting text: `bodyMedium` on `onSurfaceVariant`.
  - Trailing text: `labelSmall` on `onSurfaceVariant`.
- **Dividers** are optional: 1 high, in `outlineVariant`.

## Cards

- 12 corners and 16 padding.
- Filled cards are `surfaceContainerHighest`. Elevated cards are `surfaceContainerLow` at level 1. Outlined cards have a 1 `outlineVariant` outline on `surface`.
- Notch's `Card` is its own reading of these: see `card.tsx`.

## Text fields

- 56 high. An outlined field has 4 corners and a 1 `outline`, which becomes 2 in `primary` while focused.
- Padding is 16 at each side.
- The label is `bodyLarge`, and floats into the outline as `bodySmall`.
- Supporting text is `bodySmall`, 16 in and 4 below. An error turns it and the outline `error`.

## Chips

- 32 high with 8 corners and a 1 `outlineVariant` outline. The label is `labelLarge`.
- Padding is 16, or 8 on a side with an 18 icon. Chips sit 8 apart.
- A selected filter chip is `secondaryContainer`, with a leading check.

## Segmented button

- 40 high with fully rounded corners and a 1 `outline`, holding 2 to 5 segments.
- The selected segment is `secondaryContainer`, with an 18 check that Notch leaves out (ADR 0004).

## Switch

- The track is 52 × 32, with a 2 outline when off.
- The handle is 16 off, 24 on and 28 while pressed.
- On, the track is `primary` and the handle `onPrimary`.

## Dialog

- 28 corners and 24 padding, 280 to 560 wide, on `surfaceContainerHigh`.
- The title is `headlineSmall`, 16 above the body. The body is `bodyMedium` on `onSurfaceVariant`.
- The actions are text buttons at the end, 24 below the body and 8 apart, with the confirming one last.

## Bottom sheet

- 28 top corners on `surfaceContainerLow`, at most 640 wide, over a scrim when modal.
- The drag handle is 32 × 4 in `onSurfaceVariant`, with 22 above and below it.

## Snackbar

- 48 high for one line, or 68 for two, with 4 corners and 16 padding.
- It sits above the navigation bar and the FAB.
- It's coloured `inverseSurface`, with `inverseOnSurface` text and an `inversePrimary` action. The palette doesn't have the inverse roles yet.

## Type roles `theme.ts` doesn't have yet

- `displayLarge` 57/64, `displaySmall` 36/44 and `headlineLarge` 32/40, all regular.
- `labelSmall` 11/16, medium.

## States and elevation

- **State layers** are drawn over a control in its content colour: 8% for hover, 10% for focus and pressed, 16% while dragged. Notch's pressed state is an Android ripple at 12%.
- **Disabled:** the content is `onSurface` at 38%, and the container `onSurface` at 12%.
- **Elevation** has levels at 0, 1, 3, 6, 8 and 12. Material 3 shows most of them as a tone of surface rather than a shadow.

## Icons

- Material Symbols, outlined: 24, or 18 inside buttons and chips.
- The filled form marks a selected state, such as the open tab.
