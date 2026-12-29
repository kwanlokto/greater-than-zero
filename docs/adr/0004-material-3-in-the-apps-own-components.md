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

## Amendment: one layout, and nothing moves under the thumb (2026-12-05)

Three passes over every screen, on 2026-12-05, found the screens had drifted apart and that some moved while being used. These rules came out of it:

- A screen's parts are the Screen's one gap apart; no screen sets its own.
- Text set straight on the screen, such as a section's title, a line of help (`Note`) or a form's label (`Field`), starts `textInset` in from the cards' edge. A box's help or error line starts `supportingInset` in, level with the text inside the box. Every card pads 16; a prominent card only rounds its corners more.
- The number a card is about is `headlineSmall`. A value at the end of a row is muted: the accent is kept for what can be pressed.
- A screen draws once everything on it has loaded (`useAllLoaded`), so no part pushes another down as it arrives. Should a read fail or stall, it draws the parts it has after a moment, rather than nothing. A screen named after what it opens has a blank title until then.
- Nothing above what the lifter is pressing comes or goes as they use it. A line that can come and go keeps its place instead: the logged-Sets count reads "No sets logged yet" before the first, a refused number is laid over its row's heading, and "Back to …" shares a row that's as tall without it (`buttonHeight`). A line whose length changes from Set to Set, or under a finger, is kept to one line. The calendar keeps room for six weeks.
- Why what's typed is refused is said by `ProblemLine`: in the help line of the box it's about (`Input`'s `error`, which also turns the box's outline to the warning colour) when the form has one box, and under the form's buttons when it has several.
- What the lifter asks to open, such as a fold, an editor or "Add a set", may push what's under it down. So may the end of the plan, when the next planned Set gives way to "All planned sets done" and the row for a Set more.

## Amendment: the Workout's stepper (2026-12-10)

- The Workout screen's stepper (#78) is drawn as Material's linear progress indicator, `progressThickness` thick, in one segment for each Exercise, `space.xs` apart. A segment still to do takes `outlineVariant`, not the indicator's `secondaryContainer` track: the bar shows three states, and green, the accent and a blue track would read as two.
- "Back to …" is gone with #78. The row it shared now holds the stepper's line, as tall with Do another first, once called Switch exercise, as without.
- Pages slide with Material's standard motion, `motion` in `theme.ts`. A page a swipe lets go of settles on a spring instead, critically damped and landing in the same time: the standard curve starts from rest, and would stop the page under the finger. (2026-12-13)

## Amendment: status colours, and one card for Today (2026-12-17)

This reverses part of the Consequences above: the accent no longer stands for "what to do" on Today. Next up and the stepper's segments had been in the accent too, so the blue of a button, of what's next and of what's under way couldn't be told apart (#85).

- What has a status (a Workout, an Exercise in a Workout, a Set, a day) is drawn in one of three status colours. It's slate while it hasn't started (`notStarted`, a role of the app's own: Material has none), blue while it's under way (`inProgress`, also the app's own: the accent's container in light, and in dark a quieter blue than it, as strong as the dark slate and green), and green once it's done (`tertiaryContainer`, `tertiary` for a tick). The colour always comes with an icon or a word, so it's never the only cue.
- Controls keep the accent whatever they're on: buttons, links, switches, what's selected, the floating button and today's ring on the calendar. The accent is blue too, but a control never stands for a status.
- Today's lead card (`LeadCard`) is one shape and one height in every state: Next up, Start a workout, In progress and Done. It has three lines, each kept to one: an icon and a word, the title, and a detail line ending in the chevron. Any button sits at the right. Only the words and the status colour change, so the screen doesn't move as a Workout starts and finishes. What wrapped inside the card before is cut short at the end of the detail line, an Interval block's result first so it isn't what's cut.
- Today fits a 412-wide phone without scrolling in every state, and a 360×730 one with no daily targets set, measured in the browser preview. For that, the Split's order line (#83) is no longer under Next up, but only on the Library's Splits (#88); the ways to start go while a Workout is in progress, rather than staying disabled (#77); and "Repeat a workout" is "Repeat", so it shares a row with "Empty workout" on a narrow phone. With daily targets set, a 360-wide phone still scrolls a little, as the food card is taller then.
- The Workout bar is in `inProgress`, as the In progress card is, and no longer solid: every status colour is now a container of the same strength. An Interval block's clock is the exception. Its work stays solid blue, because it must be told from a rest across the room, and pale blue and pale grey are too alike for that. The stepper's segments still to do take `notStarted`, in place of the `outlineVariant` of the amendment above.

## Amendment: a screen holds still (2026-12-24)

The rule of 2026-12-05 kept still only what's above the thing being pressed. The lifter asked that a screen stay as it is for as long as they're on it, changing only as they add to it. So now nothing moves, above or below, whatever changes: a Set logged, a status, a timer, a control that comes or goes.

- What the lifter adds, removes or opens (an Exercise, a Set, a drop, a fold, an editor) may make the screen longer or shorter, by that content alone.
- Otherwise a control that goes leaves its space, a label or number that changes fits the room it had, and a new state is drawn in the old one's layout.
- The Workout screen is one screen, not one for each Exercise. The next Set's boxes and Done are in the same place on every Exercise's page, whether or not it has a note or a Last time line.
- There are two exceptions, and another is the lifter's to agree and is named here:
  - The rest panel, which comes up at the foot of the Workout screen as a rest starts and goes when it's cleared.
  - A line of text too long for its room, which scrolls within it (2026-12-29, "a line too long scrolls").

This reverses two earlier allowances, which the app still has until they're redrawn:

- The end of the plan pushing down what's under it, as "All planned sets done" and the row for a Set more take the planned Set's place (2026-12-05).
- Today's Repeat and Empty workout going while a Workout is in progress (2026-12-17), so that discarding it from Today pushes the food and the weigh-in down. Today must still fit a phone without scrolling, as that amendment has it.

The Workout screen's pages don't line up yet either: a note, a Last time line, "Ready to go heavier" and a long name each push down what's under them.

## Amendment: what's in progress has a blue of its own (2026-12-24)

`inProgress` was the accent's container in light (2026-12-17): the very colour of the floating button, and all but that of the tonal buttons and the open tab. On the Library, the Workout bar looked like one more thing to press. It's now a deeper blue in light, as strong as the slate, and no control has it. The dark one stays as it was: it's told from the floating button already, though it's still close to the tonal buttons.

## Amendment: a dialog that answers itself (2026-12-24)

Material's dialogs stay until they're answered. One of the app's accepts by itself as a count in its message runs out: whether to stay on an Exercise, D28 (ADR 0003, "the plan becoming done asks before moving on"). Its count keeps the width it started with, so the dialog holds still as it counts.

## Amendment: quieter add buttons (2026-12-24)

The lifter found New split, Add meal and Add exercise harsh. The floating button was in `primaryContainer`, in dark a royal blue nothing else had, and the Workout screen's Add exercise was filled in the accent, in dark a near-white bar on a near-black screen.

They were tonal first, and that was too close to what's in progress: in dark, `secondaryContainer` and `inProgress` are all but one colour. So the button a screen adds with is grey with an accent label, `surfaceContainerHighest` and `primary`: `Button`'s `neutral` variant.

- It's the floating button's, on every screen that has one, and New exercise's where a search finds nothing.
- It's Add exercise's on the Workout screen while that's the only thing to do there, with no Exercise yet or nothing logged on the end page. Beside Finish workout it stays outlined.
- It's a Meal's Add food's, and a Split's Add category's while it has none. Once it has one, Add category stays outlined.
- Adding that's an alternative stays outlined, as on a past Workout, and the Add beside a text box stays filled.
- Another hue was tried and left. In dark, teal and violet all but merge with `inProgress` for someone colour-blind, as only lightness or greyness tells them apart. A softer solid blue brought the bright bars back.
- The fill is near a disabled button's, so none of these is ever disabled, and the accent label says it can be pressed.

## Amendment: the active Split is in progress (2026-12-24)

The active Split, at the top of the Library, is in `inProgress`, as the Workout in progress is, and no longer in `secondaryContainer`, the colour of tonal buttons and the open tab. The lifter asked for it: it's under way too, as the one that decides what's next up. The section's title, "Active split", says so in words.

## Amendment: no dialog answers itself (2026-12-25)

D28, the one dialog that accepted by itself as a count ran out, is gone (ADR 0003, "only the lifter moves on"). Every dialog stays until it's answered, as Material's do.

## Amendment: numbers and buttons aren't cut short (2026-12-25)

A review of the Workout screen on phones 320 to 412 wide, at each font size, found a planned 102.5 lb showing as "10 lb" on the narrowest. What's cut can't be told from a smaller number, and a cut button doesn't say where it goes. So these give way in other ways:

- The Set being logged has no badge at the start of its row, as a logged one has: its heading already says "Set 2 of 4", and the boxes need the room. A compact box pads 8 rather than 12.
- Log stands beside the boxes where "101.25 kg" and "reps" fit there with it, and otherwise under them, as wide as they are. That goes by the row's width and the phone's font size alone, so it never changes while the screen is open.
- A large button's label takes more lines when it doesn't fit in one, as "Next exercise: Bulgarian Split Squat" doesn't at 360. Medium and small ones stay on one line, as they sit in rows and bars.
- The rest countdown grows with the font size only as far as "00:00" fits between its buttons, which are narrower on the narrowest phones. It's one size from the start of a rest to its end.
- The time a Workout has run stands under its title in the Workout screen's bar, no longer beside it (2026-12-26). Beside it, "Workout" was cut at 360 with slightly larger text, and at 320 there was next to nothing left of it once the time reached an hour. The bar is still 64 high, but 6 to 11 higher from a font size of 1.3.
- Repeat last set goes under Warm-up where the two don't fit side by side (2026-12-26). The chip's tick has its room before it's chosen, and the button has its own before there's a Set to repeat, so neither moves anything as it comes.

## Amendment: one button beside the next Set (2026-12-27)

Warm-up went from a chip under the next Set's boxes to a button beside its heading (ADR 0003, "Warm-up works like Drop set"). The last rule above, on the chip and Repeat last set, now holds only on a finished Workout's screen, which keeps the chip.

- **One place for one button:** Warm-up, then Drop set, or while either is under way the way back from it.
- **What's started stands in the row's own place.** With nothing planned, a drop took the place of the new Set's boxes and of the buttons under them, so Next exercise moved by 56 as it came and went. Now a warm-up or a drop takes the boxes' place alone.
- **Repeat last set is greyed, not gone,** until there's a Set to repeat, and while a warm-up or a drop is under way. With the chip no longer beside it, the room it kept was a hole in the card.
- **Where there isn't the room, the button says "Cancel".** "Cancel warm-up" cut "Warm-up 1 of 2" short at 320 wide with slightly larger text, and at 393 with the largest. Which it says goes by the phone's width and font size alone, so it never changes while the screen is open, and TalkBack says the whole label.

## Amendment: the tabs match (2026-12-28)

The lifter asked for the five tabs to share one set of type, spacing, button sizes and roundness. Most of it came from the tokens already. What had drifted:

- **Every button is a pill, the floating one too.** Material gives a floating button 16 corners. Notch's is drawn as a large button that floats: the same corners, label, padding and gap.
- **A button's height goes by what it's for:** 56 for what a screen or form is for, 48 beside it, 40 in a bar or a card, 32 in a section's title. So Today's Repeat and Empty workout are 48, as Food's Copy a meal and Saved foods are. A button beside a text box is as tall as the box.
- **A `ButtonGroup`'s buttons pad their sides as small ones do.** They're widened to fill the row anyway, and at 360 wide "Empty workout" needs the room to stay beside Repeat.
- **Exercise lists are grouped rows on tonal containers,** as every other list on a tab is. The library is too long to draw whole, so `GroupedRow` draws a group a row at a time.
- **What belongs to a section sits inside it.** Food's Copy a meal and Saved foods are under "Today's meals", 8 from the Meals.
- **On a tab, the margin at the bottom is the 16 at the sides.** A pushed screen keeps 24.

## Amendment: one warm-up, on both Workout screens (2026-12-28)

An Exercise has one warm-up at most (ADR 0003, "one warm-up, ahead of the working Sets"), which changes what's said above of Warm-up and Repeat last set.

- **Beside the next Set's heading the place stays empty** once the warm-up is logged, until there's a Set to drop from. The line is as high without its button.
- **Repeat last set is greyed until there's a working Set,** no longer until there's any.
- **On a finished Workout's screen the chip is greyed, not gone,** once the Exercise has a warm-up. On a narrow phone, or with larger text, it and Repeat last set take a line each, and without it everything under the row would move up by one.
- **"Cancel" stands in for "Cancel warm-up" on the same phones as before.** The heading beside it is only "Warm-up" now, so the whole label would fit on more of them. But why a Set can't be logged yet is said in the heading's place, and that needs the room.

## Amendment: the tabs' titles line up (2026-12-29)

The lifter found the space around the titles different on every tab. "Today" stood 10 higher than the other four, pushed up by the date under it. Under the title came a small grey line, a larger black one, or a card with no title at all. Now every tab starts the same way, so going from one to another moves neither line:

- **The tab's title starts 20 in,** where the sections' titles do. Material has it 16 in. Today's date is beside the title rather than under it, its weekday cut to "Tue 29 Dec" so that it's whole at 320 wide with the largest text.
- **The first line under it is a section's title,** or the Library's tabs, whose labels are the same size and at the same height. So the calendar's month is a section's title, with its arrows as that title's icon buttons, and the days trained are a `Note` under it.
- **Food is one section, "Today's meals":** the totals, the ways to add a Meal, then the Meals. The totals had no title, and one of their own would have made the tab scroll on a small phone.
- **A list under a row of chips is 16 from them,** as one section is from the next. The room each chip has around it counts toward the 16.

## Amendment: a line too long scrolls (2026-12-29)

The lifter asked to be able to read the whole of any line that's cut short. Such a line now scrolls by itself, over and over while its screen is open. It's the second exception to "a screen holds still", and the lifter agreed to it: the words move within the line's own room, and nothing around them does.

- **The timing:** 1 second at the start, 30 a second along to the end, 1 second there (half a second at first, too short for the lifter), then straight back to the start. A line that's barely too long goes 16 all the same, as wide as its fade: any less looks like a twitch. At first a line less than 8 over stayed still, and on the lifter's own phone Next up's Exercises were 1.7 over, their end faded out for good.
- **A fade shows there's more,** at whichever edge has words past it, in place of the "…". It's 16 wide and in the colour the line stands on. The line itself is drawn under the moving one, for its size and for TalkBack, in a colour too faint to see (`unseen`): Android draws "transparent" text in black.
- **It moves only while it's in view.** One further down a list waits until it's scrolled to, and then starts at its beginning. A screen of past Meals can have dozens, which would otherwise all move at once out of sight. One just behind the bar at the top, or the rest panel, counts as in view.
- **It starts over** when it's come back to, on its screen or its Exercise's page, and when its words change. A clock ticking in the line isn't a change of words, or the line would never get to its end. When the clock gains a digit, at 10:00, the line goes on from where it is.
- **What scrolls is what's read on one line:** the lead card, the Workout bar, screen titles, a Workout's time, a Meal's food, a Set's heading, the assist chip, the stepper's line, the chart's reading and what's after next in an Interval block. New text of the kind is a `ScrollingText` too.
- **What doesn't:** buttons, tabs, keypad keys and text boxes, as what's about to be pressed or typed in keeps still. Text that wraps or shrinks to fit is never cut. Add category's line is cut at its start, where the names already there matter least.
- **With the phone's animations off** a line stays still and is cut with "…", a Workout's name in its middle so that the day at its end shows. TalkBack reads the whole line either way.
