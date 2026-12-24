# Workouts are repeated from History; Templates and Targets are removed

A lifter starts a Workout by repeating a finished one, or from empty, and Workouts of one kind share a Category the lifter names. Templates, their Targets and the "update template?" and "raise the target?" offers are removed. After two weeks of use, the only way to do a session again was to save it as one more Template, which bred near-identical Templates and a Start section that showed names with nothing behind them. One idea, History, proved easier to hold than two.

## Considered Options

- **Keep Templates and add "repeat a finished Workout" beside them.** Rejected: two ways to do the same thing, and the similar Templates would still need grouping.
- **Group Workouts by their Exercises instead of a named Category.** Rejected as the main grouping: one swapped Exercise would split a group, and a Rotation needs names. It's kept only for Workouts with no Category, and within one Category, to list its Workouts with the same Exercises once (ADR 0005's second amendment).

## Consequences

- A plan can't be written ahead for a Workout never done. A new kind of Workout is done once from empty, then repeated. ADR 0005 reopened this: a Category that came from a built-in Split started from that one's starting Exercises, and its amendment lets the lifter set the Exercises any Category's next Workout starts with. Its amendment "built-in Categories bring no Exercises" (2026-12-08) took the built-in Exercises back out, so a Category the lifter hasn't set Exercises for starts empty again, and its amendment "no Starting Exercises" (#93, 2026-12-23) took setting them away too, so this holds again as written.
- Planned Sets come from the Workout repeated, so a worse session lowers the next one's starting numbers. The old rule that a Target never drops is gone. The "ready to go heavier" hint survives on a rep range kept on each Exercise.
- Converting is one-way. Template Exercise lists and Targets are deleted on update and when an older Backup file is imported. Template names live on as Categories, with their Workouts and their places in Rotations, which ADR 0005 later drops.

## Amendment: a Workout keeps its Category (2026-12-24)

A Workout's Category is its name, and tapping its title used to change it at any time, on the Workout in progress or in History. The lifter wanted a named Workout left as it is, and only an unnamed one to be named.

- **One started in a Category stays in it**: from Next up, "Start new workout" on the Category's list, or a repeat of one in it. `started_in_category` on the Workout says so, as the Category alone can't tell it from one the lifter picked.
- **One started in none can change until it's finished**: put in a Category, moved to another, or taken out again. The lifter chose this over fixing the name as soon as it's picked, so a wrong tap can be put right.
- **A finished one keeps its Category**, every one from before this included. One finished in none can be named once, from its title in History. Picking a Category there asks first, as there's no changing it after. Making a new one doesn't: the lifter has typed its name and pressed Create.

Consequences:

- A finished Workout in the wrong Category can't be moved. It counts toward that Category's list and Next up until it's deleted.
- A Workout in progress as the app updates can change until it's finished, whichever way it started, as nothing recorded how.
