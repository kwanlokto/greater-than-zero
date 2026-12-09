# Notch

A lifter's own training and food log, kept on their phone: Workouts repeated from History, Meals counted against Macro targets, and daily Weigh-ins.

## Language

**Category**:
A kind of Workout the lifter names, such as Push. A Workout has one or none, and a Split is an ordered cycle of them. Once made, a Category keeps its name and is never deleted. It trains one or more Muscle groups, which the lifter picks when they make it and can change.
_Avoid_: Routine, template, type

**Muscle group**:
One of ten: Chest, Back, Shoulders, Biceps, Triceps, Quads, Hamstrings, Glutes, Calves, Core. An Exercise has one, its main one. A Category has at least one, and choosing an Exercise for it, or for a Workout in it, starts narrowed to those, with every Exercise a tap away. Pull is Back and Biceps: a curl is Biceps.
_Avoid_: Body part, target, muscle

**Next up**:
The Category the active Split suggests doing next: the one after the Category of the latest finished Workout in it. Starting it repeats that Category's latest Workout, unless the lifter has changed its Starting Exercises since. Then, or with nothing finished in it, it starts a Workout from the Category's Starting Exercises, or empty with none. Choosing instead offers each of the Category's finished Workouts to repeat, those with the same Exercises in the same order once, or a new set of Starting Exercises to start from.
_Avoid_: Next workout (it's a Category)

**Split**:
An ordered cycle of Categories, such as Push → Pull → Legs, done in turn whatever the weekday. The lifter keeps several, and the active one decides Next up. A name is one Split, whatever its capitals.
_Avoid_: Rotation, routine, program, schedule

**Built-in Split**:
A Split Notch comes with, to pick from: its Categories by name, in order, each with its Muscle groups and no Exercises. Using one makes the lifter's own Split, which is theirs to change, or switches on the one they already have by its name, as they left it.
_Avoid_: Template, preset, program

**Starting Exercises**:
The Exercises a Category's next Workout begins with when it isn't a repeat: the ones the lifter set for the Category, while no Workout in it finished since is newer. A Category has none until the lifter sets them, whether they named it or a Built-in Split brought it. Each comes with the Sets of the last Workout it was done in. Once a Workout in the Category started after the lifter's change is finished, however it was started, repeats take over again.
_Avoid_: Template, plan, default exercises

**Repeat**:
To start a Workout from a finished one. The new Workout is an editable copy that keeps the Category and brings that day's Sets along as planned Sets, and for an Exercise skipped that day, the Sets of the last Workout it was done in.
_Avoid_: Copy, clone, template

**Planned set**:
A Set filled in ahead in a Workout in progress. It becomes a Set only when the lifter confirms it, and is dropped for good when they skip it. The current Exercise's plan is done once none is left and one of its logged Sets came from the plan: skipping them all isn't doing the plan.
_Avoid_: Target, draft set

**Next set**:
The one Set the current Exercise shows to be logged: its first planned Set, or a new one when none is planned.
_Avoid_: Current set

**Exercise note**:
The lifter's own reminder of how to do an Exercise, such as a machine setting or a form cue. An Exercise has one or none, built-in Exercises included, and it is the same in every Workout: changing it changes it everywhere. It shows under the Exercise's name while it's current.
_Avoid_: Cue, tip, instructions; notes on a Workout's Exercise (those were removed)

**Exercise entry**:
One Exercise as done in one Workout, holding the Sets logged for it. "Entry" on its own always means this.

**The Workout's order**:
The order of a Workout's Exercises, which a repeat follows. Doing them in another order on the day leaves it as it was.
_Avoid_: Routine (that's a Category)

**Current Exercise**:
The one Exercise of a Workout in progress on its screen, and the only one a Set can be logged for. Ending it for today, Skip before a Set or Done after, makes the next one still to do current. Logging or skipping its last planned Set leaves it current, for a Set more.
_Avoid_: Active exercise, next up (that's a Category)

**To do, done, skipped**:
Where the other Exercises of a Workout in progress stand: to do with no Set yet, done once it has Sets and the lifter has moved on, skipped when ended for today with none, though it stays in the Workout. A finished Workout's Exercises are done or skipped.

**Closed**:
A done Exercise that takes no more Sets in its Workout, once a Set is logged for one after it. Until then the lifter can go back to it.
_Avoid_: Locked, finished (that's a Workout)

**Exercise left**:
The Exercise the lifter can go back to from the current one: the one they just left, or a done one left before it while those left since have no Set. A Workout in progress has at most one, and none once a Set is logged for the current Exercise, which is what closes a done one.
_Avoid_: Previous exercise, came from; "left" for Exercises still to do (they're to do)

**Meal**:
Something eaten at one time, made of Food items. It counts once it has a Food item: until then it's listed on its day, adds nothing to the day's totals and isn't offered to copy.
_Avoid_: Empty meal as a kind of Meal (it's one that doesn't count yet)

**Backup file**:
All of a lifter's data as one file, exported from Settings and imported to replace everything on a phone. A file from an older version of Notch is brought up to date the way the phone itself would have been.
_Avoid_: Export (for the file)
