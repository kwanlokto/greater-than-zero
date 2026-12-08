# A Built-in Split gives a Category's first Workout its Exercises

Rotations are renamed Splits, and Notch comes with five built-in Splits of three or more Categories to pick from. Each Category of a built-in Split has starting Exercises, and Next up for a Category that came from one, with no Workout in it finished yet, starts a Workout with them, planned from the last Sets of any done before. The lifter swaps, removes and adds Exercises as in any Workout. Once that Workout is finished, Next up repeats it, and the starting Exercises aren't used again (#69). A lifter picking a Split for the first time got Categories with nothing behind them, and added every Exercise by hand before there was a Workout to repeat.

The catalogue lives in its own tables, filled by a migration with fixed IDs, and a Category made from it keeps a link to the built-in Category it came from. That link, not its name, is how its starting Exercises are found, so renaming the Category keeps them.

## Considered Options

- **A list the Split keeps for good, and starts every Workout of the Category from.** Rejected: that's Templates again (ADR 0001). A swap made in a Workout wouldn't stick, and Next up could disagree with "Repeat a workout".
- **A starting list the lifter edits before the first Workout.** Rejected: an editor for a list used once. The first Workout is where the lifter changes it.
- **Ready-made finished Workouts added to History.** Rejected: they would show in History, the calendar, the charts and Last time as Workouts never done.

## Consequences

- This contradicts ADR 0001's first consequence, "a plan can't be written ahead for a Workout never done", for Categories that came from a built-in Split only. A Category the lifter names still starts empty, unless a built-in Split takes it over by name before any Workout in it is finished.
- Starting Exercises carry no Sets or reps of their own. An Exercise done before comes with its last Sets planned; any other starts with none.
- Only Next up uses them. Backfilling a past day starts empty, putting a Workout in a Category from its title leaves the Workout as it is, and "Repeat a workout" lists finished Workouts only.
- A Category of the same name is reused when a built-in Split is used, with its Workouts, so a Category already done repeats its latest Workout as before.
- Existing Rotations were removed on update and from older Backup files, not carried over as Splits.
- The catalogue's IDs are permanent. A change to it is a new migration that updates rows in place, never one that deletes and adds them, or Categories would lose their link.

## Amendment: the lifter sets a Category's Exercises (2026-12-07)

A Category's Exercises can be changed before its next Workout, on a screen of their own (S43) opened from the Category on its Split. It opens on what starting the Category brings now: its latest Workout's Exercises, its starting Exercises, or nothing. The first change makes that list the lifter's own, and the Category's next Workout starts with it, each Exercise with its Sets from the last time it was done. Whichever is newer, the change or the Category's latest finished Workout, decides what it starts with. So once a Workout in it started after the change is finished, repeats take over again. A Workout repeated from History leaves the change out but replaces it once finished, deleting that Workout brings the change back, and a Workout started before the change, or backfilled onto an earlier day, doesn't replace it. The list holds Exercises and their order only, each once. It belongs to the Category, so it's the same in every Split, and every Category can have one, those the lifter named included. Every built-in Category now starts with five Exercises, not five or six (migration 0029).

This reverses the rejection above of a starting list the lifter edits: the list isn't used once. It sets what the Category's next Workout starts with, whenever the lifter wants to change their plan, which before meant starting the Workout and changing it there. It stops short of the Template rejected above, as the list gives way to the Workout started from it, so a swap made in a Workout still sticks.

- ADR 0001's "a plan can't be written ahead for a Workout never done" now holds for no Category: the lifter writes a Category's Exercises ahead, though not their Sets.
- While a change is newer, Next up starts from it, and "Repeat a workout" still repeats exactly the Workout picked, so the two can differ.
- Using a built-in Split keeps the Exercises of a Category the lifter has by that name and has changed, as it keeps one already done, and the preview says which.
- There's no reset. Taking every Exercise out is a change too, and the next Workout starts empty.
- The list is stored in rows of its own, with the moment of the last change on the Category. Both go into Backup files.
