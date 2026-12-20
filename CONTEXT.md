# Notch

A lifter's own training and food log, kept on their phone: Workouts repeated from History, Meals counted against Macro targets, and daily Weigh-ins.

## Language

**Category**:
A kind of Workout the lifter names, such as Push. A Workout has one or none, and a Split is an ordered cycle of them. Once made, a Category keeps its name and is never deleted. It trains one or more Muscle groups, which the lifter picks when they make it and can change.
_Avoid_: Routine, template, type

**Muscle group**:
One of eleven: Chest, Back, Shoulders, Biceps, Triceps, Quads, Hamstrings, Glutes, Calves, Core, and Full body for conditioning work such as Burpees. An Exercise has one, its main one. A Category has at least one, and choosing an Exercise for it, or for a Workout in it, starts narrowed to those, with every Exercise a tap away. Pull is Back and Biceps: a curl is Biceps.
_Avoid_: Body part, target, muscle

**Next up**:
The Category the active Split suggests doing next: the one after the Category of the latest finished Workout in it. Starting it repeats that Category's latest Workout, unless the lifter has changed its Starting Exercises since. Then, or with nothing finished in it, it starts a Workout from the Category's Starting Exercises, or empty with none. Choosing instead offers each of the Category's finished Workouts to repeat, those with the same Exercises in the same order once, or a new set of Starting Exercises to start from.
_Avoid_: Next workout (it's a Category)

**Split**:
An ordered cycle of Categories, such as Push → Pull → Legs, done in turn whatever the weekday. The lifter keeps several, and the active one, theirs or a Built-in Split, decides Next up. A name is one Split, whatever its capitals, Built-in Splits included.
_Avoid_: Rotation, routine, program, schedule

**Built-in Split**:
A Split Notch comes with, switched on and off as it is and never copied: its name and its Categories in order never change. Its Categories are the lifter's of those names, which every phone has, each made with its Muscle groups and no Exercises. A Split the lifter made from one before keeps its name, and takes the Built-in Split's place.
_Avoid_: Template, preset, program

**Starting Exercises**:
The Exercises a Category's next Workout begins with when it isn't a repeat: the ones the lifter set for the Category, while no Workout in it finished since is newer. A Category has none until the lifter sets them, whether they named it or a Built-in Split brought it. Each comes with the Sets of the last Workout it was done in. Once a Workout in the Category started after the lifter's change is finished, however it was started, repeats take over again.
_Avoid_: Template, plan, default exercises

**Repeat**:
To start a Workout from a finished one. The new Workout is an editable copy that keeps the Category and its Supersets and brings that day's Sets along as planned Sets, drops planned after their Set, and for an Exercise added to it since with no Set, the Sets of the last Workout it was done in. An Exercise with no Set that day was left out, so isn't in it to bring.
_Avoid_: Copy, clone, template

**Usual length**:
About how long a Workout takes, as a range of minutes, shown wherever one is started from a finished one or from a Category's Starting Exercises (S38, S11, S43, Next up). It's centred on the median of how long the latest 5 finished Workouts of its kind took, from start to finish: 5 minutes either side, "50–60 min". Two Workouts are of a kind when they're in the same Category, or both in none, and hold the same Exercises in the same order, each counted once. With none of its kind, it goes by the latest 5 in its Category whatever their Exercises, 15 minutes either side, "40–70 min", and says so where there's room ("Push workouts take 40–70 min"). Backfilled Workouts don't count, as their times are only when they were entered, and only the latest 50 of the rest in the Category, or in none, are looked among. With nothing to go by, or no Exercises, nothing is shown.
_Avoid_: Duration, estimate, average time

**Planned set**:
A Set filled in ahead in a Workout in progress, a Drop set among them. It becomes a Set only when the lifter confirms it; there's no skipping one, as Done ends the Exercise with the rest unlogged, and they stay planned for going back to. A planned drop the lifter doesn't want is dropped for good by Cancel drop, the drops planned after it with it. The current Exercise's plan is done once none is left and one of its logged Sets came from the plan. A Superset's plan is done once each of its Exercises' is.
_Avoid_: Target, draft set

**Next set**:
The one Set the current Exercise shows to be logged: its first planned Set, or a new one when none is planned, or a new drop while a drop set is under way.
_Avoid_: Current set

**Superset**:
Two or more of a Workout's Exercises done in turn: one Set of each, then rest, round after round. Circuits are Supersets too, whatever their size. Its Exercises stand together in the Workout's order and take one page and one step on the Workout screen. A Set logged passes the turn to the next of them in order that has a planned Set left, or with none left the next of them. Rest starts only after a round, as long as the longest rest of its Exercises. A Superset left with one Exercise stops being one.
_Avoid_: Circuit, giant set, pair

**Interval block**:
Exercises done against a clock rather than as Sets: HIIT, Tabata, EMOM or AMRAP, set up with the format's numbers and its Exercises in order, each with one weight and, for EMOM and AMRAP, its target reps. A block is one page of a Workout, its Exercises together in the Workout's order as a Superset's are. Start counts down 10 seconds, then the clock runs by itself through work and rest until its time is up or End block; only Pause stops it. Its result is its own (intervals and work time, periods and reps, or rounds and reps over) and its reps never become Sets, so they stay out of Last time, "Ready to go heavier" and Progress. A block started counts as done at Finish; one never started is left out. A repeat brings it back with its settings, not its result.
_Avoid_: Circuit (that's a Superset), Timer, workout (it's part of one)

**Drop set**:
A Set marked as a drop of the Set before it, logged straight after with no rest between, at a lighter weight. It belongs to the nearest Set before it that isn't a drop, is shown under it, and goes with it when that Set is deleted or its plan skipped. Drops count as Sets everywhere but "Ready to go heavier", and number apart from the working Sets: "Set 3 · drop 1". Pressing Drop set after a Set puts a drop of it under way: the Workout keeps it as the Next set, even with Notch closed, until the drop is logged, the lifter cancels it, which starts the rest the Set held back, or another Exercise is current.
_Avoid_: Drop, strip set, descending set (in the code and docs; "drop" alone is fine once Drop set has been said)

**Rest**:
The break after a logged Set, counted down at the foot of the Workout screen, with a notification when it's over. It lasts the Exercise's own rest length, or 2 minutes, and a Set logged replaces the one running. With the rest timer switched off in Settings, no rest starts and one running ends; the rest lengths stay for when it's back on.

**Exercise note**:
The lifter's own reminder of how to do an Exercise, such as a machine setting or a form cue. An Exercise has one or none, built-in Exercises included, and it is the same in every Workout: changing it changes it everywhere. It shows under the Exercise's name while it's current.
_Avoid_: Cue, tip, instructions; notes on a Workout's Exercise (those were removed)

**Exercise entry**:
One Exercise as done in one Workout, holding the Sets logged for it. "Entry" on its own always means this.

**The Workout's order**:
The order of a Workout's Exercises, which a repeat follows. It becomes the order they were done in: an Exercise done ahead of its place, or added, moves to the place the lifter has reached. A Superset's Exercises stay together in it, in the Superset's order: one joining goes after the last of them, and one taken out goes right after the Superset, or right before it once it has Sets. So the order falls into groups, each an Exercise on its own, or a Superset's or an Interval block's Exercises together, which moves as one (a group of the order, never a Muscle group); a Category's Starting Exercises fall into groups the same way. On the Workout screen a group is a page.
_Avoid_: Routine (that's a Category)

**Current Exercise**:
The one Exercise of a Workout in progress on its screen, and the only one a Set can be logged for. In a Superset it's the one due, whose turn it is; on an Interval block's page, its first Exercise, which takes no Sets. The lifter makes any Exercise up to the Latest Exercise current by swiping to it, or to its Superset's or block's page, which brings up the one with the fewest working Sets; a chip makes another of the Superset's Exercises current. While a block's clock runs, swiping away from its page is held off. Past the last one, at the end, none is current.
_Avoid_: Active exercise, next up (that's a Category)

**Latest Exercise**:
The furthest Exercise the lifter has reached in a Workout in progress, and the only one with Done; a Superset or an Interval block is reached as one, all of its Exercises together, and its page has Done. Done, once each of its Exercises has a Set, or once the block is over, makes the next Exercise still to do both current and latest, or with none reaches the end. So does logging the last planned Set, or cancelling a planned drop that ends the plan, a moment later, once a Set from each plan is logged. Swiping forward goes no further than it, or than the end once that's reached.
_Avoid_: Last exercise (that's the last in the Workout's order), Exercise left, closed (both gone with #78)

**To do, done, skipped**:
Where the Exercises of a Workout in progress stand besides the current one: to do with no Set, done with Sets, or in an Interval block once it's started. Finishing leaves out every Exercise with no Set, so a finished Workout's Exercises are done, but for one added to it from History that has none yet, which is skipped.

**Meal**:
Something eaten at one time, made of Food items. It counts once it has a Food item: until then it's listed on its day, adds nothing to the day's totals and isn't offered to copy.
_Avoid_: Empty meal as a kind of Meal (it's one that doesn't count yet)

**Backup file**:
All of a lifter's data as one file, exported from Settings and imported to replace everything on a phone. A file from an older version of Notch is brought up to date the way the phone itself would have been.
_Avoid_: Export (for the file)
