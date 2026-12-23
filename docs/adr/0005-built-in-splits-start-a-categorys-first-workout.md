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
- Using a built-in Split keeps the Exercises of a Category the lifter has by that name and has changed, as it keeps one already done. The preview said which until it listed Category names only (see "One Split per name" below).
- There's no reset. Taking every Exercise out is a change too, and the next Workout starts empty.
- The list is stored in rows of its own, with the moment of the last change on the Category. Both go into Backup files.

## Amendment: choosing what Next up starts (2026-12-08)

Choose on the Next up card lists the Category's finished Workouts, newest first in the order Workouts go in, to repeat one of them instead (#70). Those with the same Exercises in the same order, each counted once and going by name, are listed once: the newest of them. Above them, "New set of exercises" opens S43 with a Start button, which starts the Category as Next up's Start would, from its starting Exercises or the ones the lifter set, if they're newer than its latest Workout. A lifter who alternates between two Workouts in one Category had to find the other in "Repeat a workout", among every other kind, and one starting from a new set had to go through the Split's screen first.

- The list groups Workouts by their Exercises, which ADR 0001 kept for Workouts with no Category only. Within one Category the name can't tell them apart, and one swapped Exercise only adds a row. Order counts, so a Workout done in another order can be picked again.
- Starting Exercises, and those the lifter set, are used by S43's Start as well as Next up. Both start the Category the same way, so they can't disagree. "Repeat a workout" from Today still lists finished Workouts only.

## Amendment: one Split per name (2026-12-08)

A name is one Split, whatever its capitals, as a name is one Category (#71). "Use this split" on a built-in Split whose name the lifter already has switches their Split on, as they left it, instead of making another, and naming or renaming a Split to a name in use is refused. Copies made before were merged once, on update and in older Backup files: of each name the active Split is kept, else the one made last, and the rest are deleted with their places (migration 0031). Using a built-in Split twice left two rows of one name in Settings → Splits, with the very same Categories behind them, as a Category belongs to the lifter and not to a Split.

The preview of a built-in Split now lists its Categories by name, in order, without their starting Exercises or whether the lifter's Category of that name keeps its own. What a Category starts with changes from one Workout to the next, and with Choose and S43 the lifter changes it at will, so the lists described something that soon stopped being true. The starting Exercises are still what a Category's first Workout starts with, and S33 still shows how many each Category starts with.

- #69 accepted that one built-in Split could be used twice, making two Splits. That's reversed: the lifter's Split of that name, even an empty one they named themselves, is switched on as it is, not filled from the built-in one.
- A deleted Split frees its name, so using the built-in Split again makes a fresh one. So does renaming theirs.
- The core enforces the rule, as for Category names. There's no database constraint, as a deleted Split keeps its row and name.

## Amendment: New split offers only the built-in Splits the lifter doesn't have (2026-12-08)

New split lists only the built-in Splits the lifter has no Split of the name of, by the same match "Use this split" makes, and has no list once they have them all (#72). Picking one they had only switched theirs on, so the list offered again what the lifter already had, mixed in with what they could start. A Split they have is switched on from Settings → Splits. The preview no longer says when the lifter has the Split, as the app no longer opens it for one; reached anyway, from a link, "Use this split" still switches theirs on.

- It goes by name, so a renamed Split doesn't hide its built-in Split, and using that makes a fresh one, as before. Remembering which built-in Split a Split was made from was left out: it would be a second rule beside a name being one Split.

## Amendment: built-in Categories bring no Exercises (2026-12-08)

This reverses the decision above (#73). A built-in Category brings no Exercises. Whether the lifter named a Category or a built-in Split brought it, its next Workout starts with the Exercises the lifter set for it, while they're newer than its latest finished Workout; otherwise it repeats that Workout, or starts empty. Categories already made lose theirs too. Migration 0032 drops the starting Exercises and each Category's link to its built-in Category, on update and in older Backup files.

The five Exercises were Notch's choice, not the lifter's, and they were what a Split showed of its Categories: "5 exercises" under each on S33, and the list S43 opened on. In the lifter's words, "There are no exercises for the default categories." A Split is its Categories in order. A Category's Exercises come from the lifter's own Workouts, or from what they set.

- S33 lists each Category by name, and the row opens nothing. S43 is reached only through Choose → "New set of exercises", for the Category that's next up, and always has Start. The version that only changed the Exercises went with S33's tap. This narrows the 2026-12-07 amendment, which opened S43 from the Category on its Split, and ends "One Split per name"'s "S33 still shows how many each Category starts with".
- The lifter still writes a Category's Exercises ahead, but only for the one that's next up. Any other gets its Exercises from its first Workout. Letting Settings → Categories open S43 was considered and turned down.
- The catalogue keeps its Splits and their Categories, by name, for New split and S42, and their IDs stay permanent. No Category points at them now: using a built-in Split finds or makes the lifter's Categories by name alone.
- The starting Exercises table goes whole, against the rule above that a change to the catalogue updates rows in place. That rule kept Categories' links working, and there are none left to keep.

## Amendment: built-in Categories carry Muscle groups (2026-12-08)

A Category trains one or more Muscle groups, and choosing an Exercise for it, or for a Workout in it, starts narrowed to them (#74). The catalogue gives each built-in Category its groups, in a table of its own with fixed IDs like the rest, and using a built-in Split makes each Category it doesn't find by name with them. A Category the lifter has by that name keeps its own groups, and its name as they wrote it, and S42's preview shows it so: one rule decides each Category for both the preview and "Use this split", so the preview can't show "Pull" for a Category that stays "PULL".

- S33's row opens again, on the Category's Muscle groups (S45), not its Exercises. This reverses "the row opens nothing" above. S43 is still reached only through Choose.
- Migration 0033 gives the Categories already made their groups: a built-in name, whatever its capitals, gets the catalogue's; any other gets those of the Exercises in its finished Workouts and the ones the lifter set; one with neither gets all ten. Older Backup files get them the same way.
- A name the lifter types on S34 or S40 still takes their Category of that name. A new one opens New category (S44) to pick its groups first, and making a Category refuses a name in use. Only using a built-in Split finds a Category by the name it's given.

## Amendment: every common split, from one Category up (2026-12-09)

The catalogue grows from five Splits of three or more Categories to 26 of one to six (migration 0035), from the research in `docs/research/training-splits.md`. The lifter asked for every split, including those of fewer than three Categories. This reverses #69's cut of Full Body, Full Body A/B, Upper / Lower and Torso / Limbs. New split lists them fewest Categories first, then the most used first, so the five already there move down the list.

- A Split is a cycle of Categories, with no weekdays or rest days, so programs with the same cycle are one built-in Split: Starting Strength and StrongLifts are Full Body A / B. Push / Pull / Legs is the same at three days a week or six, and Push / Pull / Legs + Upper / Lower also stands for Upper / Lower + Push / Pull / Legs.
- A Category comes once in a Split, and Next up repeats a Category's latest Workout. So a program that alternates two different sessions of one kind gets a Category for each: Full Body A to D, and PHUL's Upper Power and Upper Hypertrophy.
- A name is one built-in Category in every Split, so a day that trains other groups gets a name of its own. The two-day Push / Pull's days are Push & Quads and Pull & Hamstrings, not Push / Pull / Legs' Push and Pull. A full-body day trains all ten groups. A day named for a lift ends in "Day", such as Squat Day, so it doesn't read as an Exercise.
- Left out: nSuns, whose five days are pairs of lifts; splits of movement patterns rather than muscles; and variants that need a Category twice in one cycle.
- A program's name is the Split's name only where lifters know the split by it, as with Arnold: PHUL, PHAT and 5/3/1. The others are named by their Categories.

## Amendment: the Next up card is the way to choose (2026-12-10)

Tapping the Next up card anywhere but Start does what Choose did: it lists the Category's finished Workouts, with "New set of exercises" above them. The Choose button is gone. Start still starts the Category as before. Everything above that says "Choose" now means tapping the card.

## Amendment: the five most common splits (2026-12-10)

New split offers five built-in Splits again: Full Body, Upper / Lower, Push / Pull / Legs, Arnold and Body Part, in that order, fewest Categories first. The 26 of the amendment of 2026-12-09 were too many to choose from. The lifter picked these five as the most common. Migration 0038 deletes the other 21 with their places, so they're neither listed nor shown by ID, on update and in older Backup files.

- This narrows "every common split": Full Body and Upper / Lower, which that amendment brought back, stay. Push / Pull / Legs + Upper / Lower and Chest & Triceps / Back & Biceps / Legs & Shoulders, two of the five from #69, go.
- The retired Splits' rows stay, deleted, so their IDs are never used for another. Their Categories stay as they are: a Category the lifter names like one of them, such as Torso, still starts with its muscle groups.
- A Split the lifter made from a retired one is their own and stays as it is, as does every Category it brought.

## Amendment: the built-in Splits are listed in the Library (2026-12-17)

The Library tab (S47) lists the lifter's Splits and, under "Built-in splits", the built-in Splits they have no Split of the name of, by #72's match, each opening its preview (S42) (#88). New split (S32) asks only for a name: everything above that says New split lists or offers the built-in Splits now means the Library. Picking a built-in Split was mixed up with naming one, and the lifter looked for what Notch offers beside their own Splits rather than inside a form for making one.

- Built-in means the five to pick from, read-only. Every Split the lifter has is their own, to change and delete, whether they named it or it came from a built-in Split, as before. Notch still doesn't remember which built-in Split a Split came from.
- "Use this split" puts the lifter's Split in the preview's place, so going back from it returns to the Library.
- The Splits screen (S31) is gone with Today's Splits link: the Library's Splits tab is the one list of Splits.

## Amendment: built-in Splits are used as they are (2026-12-17)

A built-in Split is switched on and off as it is, never copied (#89). S42 has an Active switch, saved by Save, and "Use this split" is gone. This reverses "using one makes the lifter's own Split" above, and #88's "every Split you have is theirs; built-in ones are only to pick from". The lifter wanted to follow Push / Pull / Legs, and got a Split that only looked like it, could drift from what Notch ships, and took the built-in Split's place in the Library.

- A built-in Split's name, Categories and their order are Notch's and never change, and it can't be deleted. To change one, the lifter makes their own Split.
- At most one Split is active, the lifter's or built-in. The active built-in Split is kept on the settings row, so the catalogue stays written only by migrations, and switching any Split on switches the other kind off in the same transaction.
- Every phone has a Category of each name the built-in Splits use, the 12 of the five, made by migration 0044 with the built-in Category's IDs, Muscle groups and a fixed time, unless the lifter has one of that name, whatever its capitals, which is kept as it is. So a built-in Split always runs the lifter's Categories by name, and Workouts started from it count toward History and Next up like any others. A migration that adds a built-in Split makes its Categories the same way.
- A Split "Use this split" made before stays the lifter's own, keeps its name and still hides the built-in Split of that name; reached anyway, S42's switch switches theirs. A new Split, or one renamed, can't take a built-in Split's name, whatever its capitals.
- A Split the lifter makes is active at once only when no Split of either kind is.

## Amendment: no Starting Exercises (#93, 2026-12-23)

"New set of exercises" on a Category's list (S38, opened from Next up) is now **Start new workout**, which starts an empty Workout in the Category at once. With that, S43 has no way in, so it goes, and with it the lifter's Starting Exercises and D24. The lifter wanted a new kind of Workout in a Category to be started the way an empty Workout is, by doing it, not by writing a list first. This reverses "a Category's Exercises can be changed before its next Workout" above, and leaves ADR 0001's "a new kind of Workout is done once from empty, then repeated" as it was before this ADR reopened it.

- A Category's next Workout is a repeat of its latest finished one, or empty with none.
- The Workout Start new workout makes is in the Category, unlike S05's Empty workout, so it counts toward the active Split and joins the Category's list once finished.
- Migration 0045 drops the lists the lifter set, the column saying when, and the Interval blocks only those lists held. A Category whose list was newer than its latest Workout starts as a repeat of that Workout, or empty.
- The row says how long the Category's Workouts take, from its latest 5 whatever their Exercises: #91's Category range, which an empty Workout in a Category now goes by.
