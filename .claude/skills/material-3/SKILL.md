---
name: material-3
description: Material 3, Google's design system, as Notch draws it. Use when redesigning or restyling a screen, building a new control or component, or checking buttons, spacing, padding, margins, type or colour against Google's spec.
---

# Material 3 in Notch

Notch should look like one of Google's own apps: Material 3, drawn by the app's own components in `src/components/` from the tokens in `src/theme.ts` and the colour roles in `src/palette.ts` (ADR 0004). Work in three layers. A screen composes components. A component reads tokens. A value the spec calls for that the app lacks becomes a new token or component, written once and commented with what it's for, as `theme.ts`'s tokens are.

Where the app and the spec differ, the app wins when ADR 0004 records the choice: its Consequences list the deliberate departures (48 and 56 high buttons for the gym, chips 48 apart, no tick in the segmented button), and its amendment holds the layout rules (insets, the one gap, loading, nothing moving under the thumb, `ProblemLine`). Any other difference is drift: bring it to the spec.

## Steps

1. **Scope.** Name the screens by their IDs in `docs/user-flows.md`, and read ADR 0004 in full. Done when each screen in scope is listed with its file.
2. **Map.** Name the Material component each element on the screen is, from the table below. An element with no Notch component, or a plain `View`, `Text` or `Pressable` doing a component's job, is a finding. Done when every element on every screen in scope is named.
3. **Audit.** Hold every element to every rule below, to ADR 0004's amendment, and to its component's values in [reference.md](reference.md). Done when each screen has its list of findings, with every rule applied to every element. Say so when a screen's list is empty.
4. **Change.** Fix each finding in the lowest layer it belongs to:
   - A screen gets a component or a token in place of its own style.
   - A component gets the spec's values, through tokens.
   - A missing piece becomes a new component or token, built from reference.md.

   A departure from the spec made on purpose gets a dated line in ADR 0004, with its reason. A change to navigation goes into `docs/user-flows.md`.
5. **Verify.** Run `npx tsc --noEmit` and `npx jest`: `palette.test.ts` holds the colours to WCAG AA and `user-flows.test.ts` holds the map. Look at each changed screen 360 dp wide, in light and dark, and at `maxFontScale`. With no way to draw it, list those checks for a phone instead. Done when every finding is fixed, or listed as left with the reason.

## Which component

| Material 3 | Notch |
| --- | --- |
| Filled, tonal, neutral, outlined or text button | `Button`, by `variant` |
| Buttons sharing a row's width | `ButtonGroup` |
| Icon button | `IconButton` |
| FAB, extended FAB | `Fab`, through `Screen`'s `fab` |
| Top app bar | `AppBar` |
| Navigation bar | `NavBar` |
| List and list items | `ListGroup`, `ListRow` (with `selected`, a radio list), `GroupedRow` for a group too long to draw whole |
| Card | `Card` |
| Outlined text field | `Input` |
| Filter chip | `Chip` |
| Assist chip | `AssistChip` |
| Segmented button | `OptionPicker` |
| Switch | `Toggle` |
| Bottom sheet | `ActionSheet` |
| Dialog | `DialogHost`, opened through the prompter (`src/alert-prompter.ts`) |
| Section heading, help text, form label | `Section`, `Note`, `Field` |
| Empty state | `EmptyState` |
| Icon | `Icon`, outlines in `icon-paths.ts` copied from Material Symbols |
| Text in a type role | `AppText`, by `variant` and `tone` |
| Text kept to one line | `ScrollingText`, which scrolls when it's cut |
| Screen frame, margins, scroll | `Screen` |

## Rules

### Buttons

- **Emphasis follows importance.** One filled button per screen, or per card: the action it's for. Tonal is for an important action that shouldn't outshine it. Neutral, grey with an accent label, is the one a screen adds with, as the FAB is. Outlined is an alternative beside it. Text is the least: dialogs, actions inside a card, a section heading's action, "Cancel".
- **The FAB** is a screen's one constructive action, such as "add", at the bottom end. A screen with a FAB has no button doing the same thing.
- **Size** goes by role, as `Button`'s `size` comment says: large for what a screen or form is for, medium beside it or with a text box, small in a bar, a card or a section heading.
- **Destructive** (the error colour) is for what loses the lifter's data, and the question that follows carries the warning.
- **Labels** are sentence case, start with a verb ("Use this split", "Log set") and fit one line 360 dp wide. An icon leads its label only when it adds meaning.
- **In a row of buttons** the main one comes last, at the end, 8 apart, as in a dialog.

### Spacing, padding and margins

- **The 4 dp grid.** Every distance is a `space` token (4, 8, 12, 16, 24, 32), mostly 8 and 16. A bare number in a style is a finding, outside a component setting the spec's own value.
- **Margins** are `Screen`'s 16 at each side. A screen adds no margin or gap of its own.
- **Padding** inside a container is 16 for cards and list rows, and 24 for sheets and dialogs.
- **Inside** a container, 8 separates lines that belong together, and 16 separates an icon from its text and one group from the next.
- **Touch.** Every control is `minTouch` (48) to the touch both ways, made up with `hitSlop` when it's drawn smaller, with 8 between neighbours.
- **Alignment.** What starts a line starts on a shared edge, and numbers that are compared line up.

### Type

- A role from `type`, through `AppText`'s `variant`. Fonts, sizes and weights live in `theme.ts`, and each role's comment says its job.
- Medium is for what's pressed or labels something; regular is for what's read.
- Sentence case throughout.
- Hierarchy comes from role and tone (`tone="muted"` is `onSurfaceVariant`), one headline to a card or region.

### Colour

- Roles from `useAppTheme()`; text and icons on a container take its "on" role.
- The accent (`primary`) marks what can be pressed or is selected. Green (`tertiary`) is what's done, and red (`error`) is what's lost or over its target.
- Surfaces part by tone, using the `surfaceContainer` roles. The FAB is the only thing with a shadow, and a divider, when one is needed, is `outlineVariant`.

### Shape and states

- Corners come from `radius`, by component, as its comment in `theme.ts` lists.
- Pressed is an `android_ripple` in the content colour at 0.12, as the components draw it. Disabled is the content at 38% and the container at 12% of `onSurface` (`Button`'s `disabledTint`).

### Accessibility

- Every pressable has a role, and a label when its text doesn't say what it does. Icons are decoration.
- Text grows up to `maxFontScale`, so rows still fit 360 dp wide at that size.
