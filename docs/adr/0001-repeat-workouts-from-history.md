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

## Amendment: a repeat starts at the best Set (2026-12-27)

A repeat planned every Set as it was done that day, so a worse session lowered the next one's starting numbers, as the second consequence above accepted. The lifter asked that repeating always start from the most they've lifted for 6 reps or more. So every working Set a repeat plans is now at the Exercise's Best set: the heaviest weight it's been done at for 6 reps or more, with the most reps done at it.

- **As many working Sets as that day, all at the one weight.** 60 × 10, 80 × 8 and 85 × 4 come back as 80 × 8 three times.
- **The best ever, in any finished Workout,** warm-ups and drops left out. Looking only at the Workout repeated, so that a weight from months ago doesn't come back, was rejected by the lifter.
- **Even where that day was heavier for fewer reps.** 100 × 5 comes back as 80 × 8 when that's the best. It's one rule with no exception to remember, and whoever trains an Exercise at 5 reps or fewer types its weight again.
- **Never done for 6 reps, it comes back as it was done.** There's nothing else to go by.
- **Warm-ups and drops come back as they were done,** the warm-ups first, even as the working weight goes up. From a day that was heavier for fewer reps, one can be too heavy to go with the Best set: a warm-up heavier than it, or a drop no lighter, is left out.
- **Every way of repeating, and nothing else.** Next up, its Category's list and History plan alike. An Exercise added by hand still starts blank, and an Interval block comes back with its own weights.

Consequences:

- The starting numbers never come down by themselves. After a long break the lifter lowers them on the day, a Set at a time.
- The Best set is looked up as the Workout starts and stored nowhere, so correcting or deleting a Set in History changes what the next repeat plans. A mistyped one keeps coming back until it's put right there.
- The 6 reps are the same for every Exercise and have nothing to do with its own rep range, which "Ready to go heavier" still goes by.

## Amendment: a repeat's warm-up starts at the max one (2026-12-28)

A repeat brought the warm-ups of a day back as they were done, and left out one heavier than the Best set. The lifter asked for one warm-up at most for each Exercise, ahead of its working Sets (ADR 0003, "one warm-up, ahead of the working Sets"), starting at the max they've warmed up with. So a repeat plans one for each Exercise warmed up for that day, at its Max warm-up: the heaviest in any finished Workout, with the most reps done at it.

- **Only where that day had one.** A warm-up stays the lifter's choice, and any other Exercise has the Warm-up button.
- **Any number of reps counts.** The 6 a Best set takes are for working Sets.
- **Even when it's heavier than the working Sets.** This reverses leaving one out, above: once warmed up with 85 × 3 for heavy fives, a day at 80 × 8 starts with 85 × 3 too. Taking the heaviest that's no heavier than the day's working weight was rejected by the lifter.
- **Drops still come back as they were done,** with one no lighter than the Best set left out.

Consequences:

- Like the Best set, it never comes down by itself. It's looked up as it's needed and stored nowhere, so correcting or deleting a warm-up in History changes what the next one starts at.
