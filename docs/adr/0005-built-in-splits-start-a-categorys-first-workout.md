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
