# Notch draws its own number keypad

Every box that takes a number, from a Set's weight and reps to a weigh-in, a food amount, a macro target, a rep range and an Interval block's numbers, types with a keypad Notch draws itself. The phone's keyboard no longer opens for numbers. The keypad is a phone-style grid docked at the bottom of the screen, four rows of 48 dp keys and about 220 dp tall, where the phone's keyboard took about half the screen. Mid-Workout, that left little of the Set being logged in view. Text boxes (names, search, notes) keep the phone's keyboard.

The keypad has 1–9, then ".", 0 and delete, and a column with Next and Done. "." shows only on a box that takes decimals. "−" shows only on a bodyweight Exercise's added-weight box, for an assisted Set, and flips the number's sign. Keys type at the end of the box, and the first key replaces what was in it. Delete removes the last character, and a long press on it empties the box. Next goes to the form's next number box in reading order, and Done only closes the keypad. The screen above it shrinks so the box stays in view. Done, Back, a tap outside a number box, or a swipe to another Exercise closes it.

## Considered Options

- **Make the phone's keyboard smaller.** Not possible: an app can only ask for a keyboard type, and the keyboard app sets its own height. Gboard has a Keyboard height setting, but it changes every app on the phone.
- **Notch's own keyboard for text too.** Rejected: it would lose autocorrect, voice typing, swipe typing and other languages. Months of work for something worse than the phone's.
- **The keypad on the Workout screen only.** Rejected: one screen typing one way and the next another would feel broken.
- **Keys that step the weight**, such as "+2.5 kg". Not done: the plain grid first.
- **A switch in Settings back to the phone's keyboard.** Not done: one way to type numbers. A switch can come if the phone's keyboard is missed.

## Consequences

- A number box takes focus without opening the phone's keyboard (`showSoftInputOnFocus` off). A hardware keyboard still types straight into it.
- There's no cursor in the middle of a number: a digit is fixed by deleting back or typing it again.
- Done never logs a Set or saves a form. Log and Save stay the screen's own buttons.
- On the Workout screen, the keypad covers the rest panel and shows a slim "Rest 1:23" line along its top edge while a rest runs. On Today, it covers the Workout bar and the tab bar until it closes.
- Each key ticks through expo-haptics, so the tick follows the phone's touch-feedback setting. That's a native module, so the app needs a new build to have it.
- TalkBack reads every key as a button by name ("7", "Decimal point", "Minus", "Delete", "Next", "Done").
- The keypad follows ADR 0004: Material 3's colour roles in light and dark, with Done filled in the accent.
- A comma typed with a hardware keyboard still reads as a decimal point (`src/form-values.ts`), and the keypad types ".".

## Amendment: delete at the top right (2026-12-14)

Delete moved from the end of the bottom row to the top of the side column, above Next and Done. "−" took its place at the end of the bottom row, after "." and 0, and stays an empty place on a box that doesn't take it. Done, two rows tall, has rounded corners rather than the round ends of the other keys, which on a key that tall made a long pill.
