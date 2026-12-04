# A Workout in progress goes one Exercise at a time, and moving on closes the one left

A Workout in progress shows only its current Exercise, and only that one takes a Set. Ending it, Skip before a Set or Done after, brings up the next Exercise still to do in the Workout's order, or the lifter does another first. Once a Set is logged for the Exercise after it, the one left is closed: its Sets can still be corrected, but none added. The Workout keeps its order, whatever order the Exercises were done in. A lifter repeating a Workout was shown every Exercise at once when only one mattered, and could add Sets to an Exercise long after moving on from it (#56).

## Considered Options

- **Show one Exercise, but let any of them take a Set at any time.** Rejected: the lifter asked that starting the next Exercise ends the last one, and the core holds that wherever a Set is logged from.
- **Close the Exercise left as soon as the lifter taps across.** Rejected: a tap is easy to make by mistake, and it's the first Set on the next one that shows the lifter has moved on. A done Exercise stays open through any left since with no Set.
- **Keep the order the Exercises were done in, so the next repeat follows the day.** Rejected: one taken bench would reorder next week's Workout. Changing the order on purpose is #50.

## Consequences

- Supersets and circuits, alternating two Exercises Set by Set, don't fit: each switch closes the Exercise left, so it's chosen again every round and joins as another entry.
- A skipped Exercise stays in the Workout, so the next repeat brings it, planned from the last Workout it was done in. That changes ADR 0001's rule that planned Sets come from the Workout repeated, for skipped Exercises only.
- A finished Workout takes Sets for any Exercise, as before: History is for putting things right.
- The Workout stores which Exercise is current and which was left. Data a phone opens with this version stops an older version at launch, as the check from #54 intends.

## Amendment: the plan running out moves on (#63)

Logging or skipping the current Exercise's last planned Set now ends it, as Done would (or Skip, with no Set logged), and the next Exercise still to do comes up by itself. Until then the app never moved on without a tap. But the lifter asked to be shown only what's next: the next Set, or the next Exercise once one is complete. With the card showing one Set at a time, a finished plan would leave nothing on it to do but tap Done. An Exercise with nothing planned still ends only when the lifter says so, since nothing says when it's complete.

- **Keep the tap, with a card saying every planned Set is done.** Rejected: a tap between every two Exercises that decides nothing.
- **Ask before moving on.** Rejected: a dialog between every two Exercises.

Consequences:

- An extra Set after the plan, such as a drop set, is reached through "Back to …", which reopens the Exercise until a Set is logged on the next one.
- The last Set of the last Exercise leaves none current. Finishing still waits for the lifter's tap.
